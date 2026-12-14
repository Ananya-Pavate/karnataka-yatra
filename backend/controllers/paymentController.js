// ==============================================================================
// Razorpay Payment Verification, Webhook & Refund Controller
// ==============================================================================
const Booking = require('../models/Booking');
const Payment = require('../models/Payment');
const Resort = require('../models/Resort');
const Room = require('../models/Room');
const PlatformSettings = require('../models/PlatformSettings');
const env = require('../config/env');
const {
  BOOKING_STATUS,
  PAYMENT_STATUS,
  ROLES,
  RESORT_APPROVAL_STATUS,
} = require('../config/constants');
const { AppError } = require('../middleware/errorHandler');
const { generateBookingCode } = require('../utils/bookingCode');
const {
  isRazorpayConfigured,
  verifyPaymentSignature,
  verifyWebhookSignature,
  initiateRazorpayRefund,
} = require('../services/razorpayService');
const {
  toUtcMidnight,
  getStayNightKeys,
  calculateBookingPrice,
} = require('../utils/priceCalculator');
const { reserveRoomNights, releaseRoomNights } = require('../services/availabilityService');
const { releaseExpiredPendingBookings } = require('../services/bookingCleanupJob');
const notificationService = require('../services/notificationService');

const inFlightManualPayLocks = new Set();

/**
 * Helper to confirm a booking & payment idempotently and fire notifications.
 */
const finalizeCapturedPayment = async ({ payment, razorpayPaymentId, razorpaySignature, method }) => {
  const booking = await Booking.findById(payment.booking);
  if (!booking) return null;

  const alreadyConfirmed = booking.status === BOOKING_STATUS.CONFIRMED;

  payment.razorpayPaymentId = razorpayPaymentId || payment.razorpayPaymentId;
  if (razorpaySignature) payment.razorpaySignature = razorpaySignature;
  if (method) payment.method = method;
  payment.signatureVerified = true;
  payment.verified = true;
  payment.status = PAYMENT_STATUS.CAPTURED;
  payment.amountCharged = payment.amount;
  payment.bookingAmount = payment.bookingAmount || booking.priceBreakdown?.totalAmount || payment.amount;
  payment.paidAt = payment.paidAt || new Date();
  await payment.save();

  if (!alreadyConfirmed) {
    booking.status = BOOKING_STATUS.CONFIRMED;
    booking.confirmedAt = new Date();
    booking.paymentExpiresAt = undefined;
    if (method) booking.paymentMethod = method;
    await booking.save();

    const [resort, room] = await Promise.all([
      Resort.findById(booking.resort).populate('owner', 'name email phone'),
      Room.findById(booking.room),
    ]);
    await notificationService.notifyBookingConfirmed(booking, payment, resort, room);
  }

  return booking;
};

/**
 * POST /api/payments/verify
 * Verifies Razorpay checkout signature server-side after frontend payment succeeds.
 */
const verifyPayment = async (req, res, next) => {
  try {
    const { bookingId, razorpay_order_id, razorpay_payment_id, razorpay_signature, method } =
      req.body;

    const payment = await Payment.findOne({
      booking: bookingId,
      razorpayOrderId: razorpay_order_id,
    });

    if (!payment) {
      return next(new AppError('Payment record not found for this order.', 404));
    }

    if (
      req.user.role !== ROLES.ADMIN &&
      String(payment.customer) !== String(req.user._id)
    ) {
      return next(new AppError('Not authorized to verify this payment.', 403));
    }

    const isValid = verifyPaymentSignature({
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      signature: razorpay_signature,
    });

    if (!isValid) {
      return next(new AppError('Invalid Razorpay payment signature.', 400));
    }

    const booking = await finalizeCapturedPayment({
      payment,
      razorpayPaymentId: razorpay_payment_id,
      razorpaySignature: razorpay_signature,
      method,
    });

    res.status(200).json({
      success: true,
      message: 'Payment verified and booking confirmed!',
      booking,
      payment,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/payments/webhook
 * Handles Razorpay asynchronous webhook events (for dropped client connections).
 */
const handleRazorpayWebhook = async (req, res, next) => {
  try {
    const signature = req.headers['x-razorpay-signature'];
    const rawBody = req.rawBody || JSON.stringify(req.body);

    const isAuthentic = verifyWebhookSignature(rawBody, signature);
    if (!isAuthentic) {
      return res.status(400).json({ success: false, message: 'Invalid webhook signature.' });
    }

    const event = req.body.event;
    const entity = req.body.payload?.payment?.entity;

    if (entity?.order_id) {
      const payment = await Payment.findOne({ razorpayOrderId: entity.order_id });
      if (payment) {
        payment.webhookEvents.push({
          event,
          receivedAt: new Date(),
          payloadSummary: { id: entity.id, status: entity.status, method: entity.method },
        });

        if (event === 'payment.captured' || event === 'order.paid') {
          await finalizeCapturedPayment({
            payment,
            razorpayPaymentId: entity.id,
            method: entity.method,
          });
        } else if (event === 'payment.failed') {
          payment.status = PAYMENT_STATUS.FAILED;
          payment.failureReason = entity.error_description || 'Payment failed at gateway';
          await payment.save();

          const booking = await Booking.findById(payment.booking);
          if (booking && booking.status === BOOKING_STATUS.PENDING) {
            const nightKeys = getStayNightKeys(booking.checkInDate, booking.checkOutDate);
            await releaseRoomNights(booking.room, nightKeys, booking.roomsBooked);
            booking.status = BOOKING_STATUS.CANCELLED;
            booking.cancellation = {
              cancelledAt: new Date(),
              reason: 'Payment failed via gateway webhook.',
              refundEligiblePercent: 0,
              refundAmount: 0,
              refundProcessed: false,
            };
            await booking.save();
          }
        } else {
          await payment.save();
        }
      }
    }

    res.status(200).json({ status: 'ok' });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/payments/:id/refund
 * Admin-only endpoint to process a refund for a captured payment.
 */
const processAdminRefund = async (req, res, next) => {
  try {
    const payment = await Payment.findById(req.params.id);
    if (!payment) {
      return next(new AppError('Payment record not found.', 404));
    }

    if (payment.status !== PAYMENT_STATUS.CAPTURED && payment.status !== PAYMENT_STATUS.PARTIALLY_REFUNDED) {
      return next(new AppError('Only captured payments can be refunded.', 400));
    }

    const refundAmount = Math.min(
      Number(req.body.amount) || payment.amount,
      payment.amount - (payment.refundAmount || 0)
    );

    if (refundAmount <= 0) {
      return next(new AppError('No refundable balance remaining on this payment.', 400));
    }

    const refundRes = await initiateRazorpayRefund({
      razorpayPaymentId: payment.razorpayPaymentId,
      amountInr: refundAmount,
      notes: { reason: req.body.reason || 'Admin refund' },
    });

    payment.refundId = refundRes.refundId;
    payment.refundAmount = (payment.refundAmount || 0) + refundAmount;
    payment.refundedAt = new Date();
    payment.status =
      payment.refundAmount >= payment.amount
        ? PAYMENT_STATUS.REFUNDED
        : PAYMENT_STATUS.PARTIALLY_REFUNDED;
    await payment.save();

    const booking = await Booking.findById(payment.booking);
    if (booking) {
      if (![BOOKING_STATUS.CANCELLED, BOOKING_STATUS.REFUNDED].includes(booking.status)) {
        const nightKeys = getStayNightKeys(booking.checkInDate, booking.checkOutDate);
        await releaseRoomNights(booking.room, nightKeys, booking.roomsBooked);
      }
      booking.status = BOOKING_STATUS.REFUNDED;
      booking.cancellation = {
        cancelledAt: booking.cancellation?.cancelledAt || new Date(),
        cancelledBy: req.user._id,
        reason: req.body.reason || 'Refund processed by Admin',
        refundEligiblePercent: Math.round((payment.refundAmount / payment.amount) * 100),
        refundAmount: payment.refundAmount,
        refundProcessed: true,
      };
      await booking.save();

      await notificationService.notifyBookingRefunded(booking, payment);
    }

    res.status(200).json({
      success: true,
      message: `Refund of ₹${refundAmount} processed successfully.`,
      payment,
      booking,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/payments/config
 * Public endpoint returning enabled payment modes and configured display payable amount.
 */
const getPaymentConfig = (_req, res) => {
  res.status(200).json({
    success: true,
    manualPayments: env.manualPayments,
    paymentDisplayAmount: env.paymentDisplayAmount,
    razorpayEnabled: isRazorpayConfigured(),
  });
};

/**
 * POST /api/payments/manual/submit (and alias /api/payments/manual/confirm)
 * Submits a manual QR UPI booking when MANUAL_PAYMENTS=true.
 * Atomically checks availability, prevents double-clicks and duplicate same-date
 * bookings, calculates total price server-side, creates a PENDING Booking (with
 * paymentExpiresAt = now + PENDING_APPROVAL_HOURS) + AWAITING_VERIFICATION Payment
 * (method: 'UPI', verified: false, amountCharged: PAYMENT_DISPLAY_AMOUNT, bookingAmount: total),
 * and notifies admins (needs approval), customer (pending), and owner (awaiting approval).
 */
const manualConfirmPayment = async (req, res, next) => {
  if (!env.manualPayments) {
    return next(new AppError('Manual UPI payments are currently disabled.', 403));
  }

  const {
    resortId,
    roomId,
    checkInDate,
    checkOutDate,
    roomsBooked = 1,
    guestsCount = 2,
    guestDetails,
  } = req.body;

  const lockKey = `${req.user._id}:${roomId}`;
  if (inFlightManualPayLocks.has(lockKey)) {
    return next(
      new AppError('A booking request is already in progress for this room.', 409)
    );
  }

  inFlightManualPayLocks.add(lockKey);

  try {
    await releaseExpiredPendingBookings();

    const [resort, room, settings] = await Promise.all([
      Resort.findById(resortId).populate('owner', 'name email phone'),
      Room.findById(roomId),
      PlatformSettings.getSettings(),
    ]);

    if (!resort || !resort.isActive || resort.approvalStatus !== RESORT_APPROVAL_STATUS.APPROVED) {
      return next(new AppError('Selected resort is unavailable for booking.', 404));
    }

    if (resort.listingStatus === 'listed' || resort.bookable === false) {
      return next(
        new AppError(
          'This property is listed from public sources and is not bookable online yet. Please use Enquire.',
          400
        )
      );
    }

    if (!room || !room.isActive || String(room.resort) !== String(resort._id)) {
      return next(new AppError('Selected room type is unavailable at this resort.', 404));
    }

    const resortOwnerId = resort.owner?._id || resort.owner;
    if (!resortOwnerId) {
      console.error(
        `[ManualPay] Resort owner is missing or deleted for resort "${resort.name}" (id: ${resort._id}, slug: ${resort.slug}).`
      );
      return next(
        new AppError(
          `Resort owner is not configured for "${resort.name}" (${resort._id}).`,
          400
        )
      );
    }

    const numRooms = Math.max(parseInt(roomsBooked, 10) || 1, 1);
    const numGuests = Math.max(parseInt(guestsCount, 10) || 1, 1);

    if (numGuests > room.maxGuests * numRooms) {
      return next(
        new AppError(
          `Selected rooms accommodate up to ${room.maxGuests * numRooms} guests. Please add another room.`,
          400
        )
      );
    }

    const todayMidnight = toUtcMidnight(new Date());
    const checkInMidnight = toUtcMidnight(checkInDate);
    const checkOutMidnight = toUtcMidnight(checkOutDate);

    if (checkInMidnight < todayMidnight) {
      return next(new AppError('Check-in date cannot be in the past.', 400));
    }

    let nightKeys;
    try {
      nightKeys = getStayNightKeys(checkInDate, checkOutDate);
    } catch (err) {
      return next(new AppError(err.message, 400));
    }

    // Prevent double-clicks / duplicate bookings by the same customer for overlapping dates
    const existingBooking = await Booking.findOne({
      customer: req.user._id,
      room: room._id,
      status: {
        $in: [
          BOOKING_STATUS.PENDING,
          BOOKING_STATUS.CONFIRMED,
          BOOKING_STATUS.CONFIRMED_PAY_AT_PROPERTY,
        ],
      },
      checkInDate: { $lt: checkOutMidnight },
      checkOutDate: { $gt: checkInMidnight },
    }).select('_id bookingCode');

    if (existingBooking) {
      return next(
        new AppError('A booking already exists for these dates and room.', 409)
      );
    }

    try {
      await reserveRoomNights(room, nightKeys, numRooms);
    } catch (err) {
      return next(new AppError(err.message, 409));
    }

    const priceBreakdown = calculateBookingPrice({
      pricePerNight: room.pricePerNight,
      taxPercent: room.taxPercent,
      nights: nightKeys.length,
      roomsBooked: numRooms,
      commissionPercent: settings.commissionPercent,
    });

    const bookingCode = generateBookingCode();
    const now = new Date();
    const approvalTimeoutMs = env.pendingApprovalHours * 60 * 60 * 1000;
    const displayCharge = env.paymentDisplayAmount;
    let booking;
    let payment;

    try {
      booking = await Booking.create({
        bookingCode,
        customer: req.user._id,
        resort: resort._id,
        room: room._id,
        owner: resortOwnerId,
        guestDetails: {
          name: guestDetails?.name || req.user.name,
          email: guestDetails?.email || req.user.email,
          phone: guestDetails?.phone || req.user.phone,
          specialRequests: guestDetails?.specialRequests || '',
        },
        checkInDate: checkInMidnight,
        checkOutDate: checkOutMidnight,
        nights: nightKeys.length,
        roomsBooked: numRooms,
        guestsCount: numGuests,
        amount: priceBreakdown.totalAmount,
        priceBreakdown,
        paymentMethod: 'UPI',
        paymentStatus: PAYMENT_STATUS.AWAITING_VERIFICATION,
        isDemoBooking: false,
        status: BOOKING_STATUS.PENDING,
        paymentExpiresAt: new Date(now.getTime() + approvalTimeoutMs),
      });

      payment = await Payment.create({
        booking: booking._id,
        customer: req.user._id,
        resort: resort._id,
        amount: priceBreakdown.totalAmount,
        amountCharged: displayCharge,
        bookingAmount: priceBreakdown.totalAmount,
        isDemo: false,
        verified: false,
        currency: 'INR',
        method: 'UPI',
        status: PAYMENT_STATUS.AWAITING_VERIFICATION,
        razorpayPaymentId: `UPI-${booking.bookingCode}`,
      });
    } catch (err) {
      await releaseRoomNights(room._id, nightKeys, numRooms);
      if (payment?._id) await Payment.findByIdAndDelete(payment._id);
      if (booking?._id) await Booking.findByIdAndDelete(booking._id);
      if (err.code === 11000) {
        return next(new AppError('A booking already exists for these dates and room.', 409));
      }
      return next(err);
    }

    await notificationService.notifyBookingSubmittedForApproval(booking, payment, resort, room);

    res.status(201).json({
      success: true,
      message: 'Booking submitted. Your booking is pending admin approval.',
      booking,
      payment,
    });
  } catch (error) {
    next(error);
  } finally {
    inFlightManualPayLocks.delete(lockKey);
  }
};

module.exports = {
  getPaymentConfig,
  manualConfirmPayment,
  verifyPayment,
  handleRazorpayWebhook,
  processAdminRefund,
};
