// ==============================================================================
// Booking Controller
// Handles room reservation, server-side price/commission math, pay-at-property,
// customer/owner booking lists, status transitions, and 48h cancellation policy.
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
  toUtcMidnight,
  getStayNightKeys,
  calculateBookingPrice,
  calculateCancellationRefund,
} = require('../utils/priceCalculator');
const { reserveRoomNights, releaseRoomNights } = require('../services/availabilityService');
const { createRazorpayOrder, initiateRazorpayRefund } = require('../services/razorpayService');
const { releaseExpiredPendingBookings } = require('../services/bookingCleanupJob');
const notificationService = require('../services/notificationService');
const { generateBookingInvoicePdf } = require('../utils/pdfInvoice');

/**
 * POST /api/bookings
 * Create a booking with atomic inventory reservation and server-side pricing.
 * Supports online Razorpay methods (pending for 15 mins) and pay_at_property.
 */
const createBooking = async (req, res, next) => {
  try {
    // Sweep expired pending bookings before checking inventory
    await releaseExpiredPendingBookings();

    const {
      resortId,
      roomId,
      checkInDate,
      checkOutDate,
      roomsBooked = 1,
      guestsCount = 2,
      paymentMethod = 'upi',
      guestDetails,
    } = req.body;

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
    if (checkInMidnight < todayMidnight) {
      return next(new AppError('Check-in date cannot be in the past.', 400));
    }

    let nightKeys;
    try {
      nightKeys = getStayNightKeys(checkInDate, checkOutDate);
    } catch (err) {
      return next(new AppError(err.message, 400));
    }

    if (paymentMethod === 'pay_at_property' && !resort.supportsPayAtProperty) {
      return next(new AppError('This resort does not support Pay at Property.', 400));
    }

    const resortOwnerId = resort.owner?._id || resort.owner;
    if (!resortOwnerId) {
      console.error(
        `[Booking] Resort owner is missing or deleted for resort "${resort.name}" (id: ${resort._id}, slug: ${resort.slug}).`
      );
      return next(
        new AppError(
          `Resort owner is not configured for "${resort.name}" (${resort._id}).`,
          400
        )
      );
    }

    // Atomically lock inventory across all nights (throws on race conflict / sold out)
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
    const isPayAtProperty = paymentMethod === 'pay_at_property';
    const timeoutMs = (settings.pendingBookingTimeoutMinutes || 15) * 60 * 1000;

    let booking;
    let payment;
    let razorpayOrder = null;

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
        checkOutDate: toUtcMidnight(checkOutDate),
        nights: nightKeys.length,
        roomsBooked: numRooms,
        guestsCount: numGuests,
        priceBreakdown,
        paymentMethod,
        isDemoBooking: false,
        status: isPayAtProperty
          ? BOOKING_STATUS.CONFIRMED_PAY_AT_PROPERTY
          : BOOKING_STATUS.PENDING,
        paymentExpiresAt: isPayAtProperty ? undefined : new Date(Date.now() + timeoutMs),
        confirmedAt: isPayAtProperty ? new Date() : undefined,
      });

      if (isPayAtProperty) {
        payment = await Payment.create({
          booking: booking._id,
          customer: req.user._id,
          resort: resort._id,
          amount: priceBreakdown.totalAmount,
          amountCharged: 0,
          bookingAmount: priceBreakdown.totalAmount,
          isDemo: false,
          currency: 'INR',
          method: 'pay_at_property',
          status: PAYMENT_STATUS.PAY_AT_PROPERTY,
        });

        await notificationService.notifyPayAtPropertyBooking(booking, resort, room);
      } else {
        razorpayOrder = await createRazorpayOrder({
          amountInr: priceBreakdown.totalAmount,
          receipt: bookingCode,
          notes: {
            bookingId: String(booking._id),
            bookingCode,
            resortName: resort.name,
          },
        });

        payment = await Payment.create({
          booking: booking._id,
          customer: req.user._id,
          resort: resort._id,
          amount: priceBreakdown.totalAmount,
          amountCharged: 0,
          bookingAmount: priceBreakdown.totalAmount,
          isDemo: false,
          currency: 'INR',
          method: paymentMethod,
          status: PAYMENT_STATUS.CREATED,
          razorpayOrderId: razorpayOrder.orderId,
        });
      }
    } catch (err) {
      // Roll back room inventory if booking/order creation fails
      await releaseRoomNights(room._id, nightKeys, numRooms);
      if (booking?._id) {
        await Booking.findByIdAndDelete(booking._id);
      }
      return next(err);
    }

    res.status(201).json({
      success: true,
      message: isPayAtProperty
        ? 'Booking confirmed! Please pay at the property upon check-in.'
        : 'Booking initiated. Complete payment within 15 minutes to confirm.',
      booking,
      payment,
      razorpayOrder,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/bookings/my
 * Customer's booking history (including payment details).
 */
const getMyBookings = async (req, res, next) => {
  try {
    await releaseExpiredPendingBookings();

    const bookings = await Booking.find({ customer: req.user._id })
      .populate('resort', 'name slug district region images address contactPhone')
      .populate('room', 'name roomType pricePerNight')
      .sort({ createdAt: -1 })
      .lean();

    const bookingIds = bookings.map((b) => b._id);
    const payments = bookingIds.length
      ? await Payment.find({ booking: { $in: bookingIds } })
          .select('booking method status bookingAmount amount paidAt')
          .lean()
      : [];
    const paymentByBooking = new Map(payments.map((p) => [String(p.booking), p]));

    const enrichedBookings = bookings.map((b) => {
      const payment = paymentByBooking.get(String(b._id)) || null;
      return {
        ...b,
        payment,
        paymentStatus: payment?.status || null,
      };
    });

    res.status(200).json({
      success: true,
      count: enrichedBookings.length,
      bookings: enrichedBookings,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/bookings/owner
 * Resort owner's incoming bookings across their properties + earnings summary.
 */
const getOwnerBookings = async (req, res, next) => {
  try {
    await releaseExpiredPendingBookings();

    const filter = req.user.role === ROLES.ADMIN ? {} : { owner: req.user._id };
    if (req.query.status) filter.status = req.query.status;
    if (req.query.resortId) {
      if (req.user.role !== ROLES.ADMIN) {
        const owned = await Resort.findOne({ _id: req.query.resortId, owner: req.user._id }).select('_id');
        if (!owned) {
          return next(new AppError('Not authorized to view bookings for this resort.', 403));
        }
      }
      filter.resort = req.query.resortId;
    }

    const bookings = await Booking.find(filter)
      .populate('resort', 'name district region')
      .populate('room', 'name roomType')
      .populate('customer', 'name email phone')
      .sort({ createdAt: -1 })
      .lean();

    const bookingIds = bookings.map((b) => b._id);
    const payments = bookingIds.length
      ? await Payment.find({ booking: { $in: bookingIds } })
          .select('booking method status bookingAmount amount paidAt')
          .lean()
      : [];
    const paymentByBooking = new Map(payments.map((p) => [String(p.booking), p]));

    const enrichedBookings = bookings.map((b) => {
      const payment = paymentByBooking.get(String(b._id)) || null;
      return {
        ...b,
        payment,
        paymentStatus: payment?.status || null,
      };
    });

    // Count owner revenue & commission ONLY for bookings with approved/paid payments
    const earnings = enrichedBookings.reduce(
      (acc, b) => {
        const payApproved = [PAYMENT_STATUS.SUCCESS, PAYMENT_STATUS.CAPTURED].includes(
          b.paymentStatus
        );
        if (
          [BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.COMPLETED].includes(b.status) &&
          payApproved
        ) {
          acc.grossAmount += b.priceBreakdown.totalAmount;
          acc.platformCommission += b.priceBreakdown.platformCommission;
          acc.netOwnerPayout += b.priceBreakdown.ownerPayout;
          acc.activeBookings += 1;
        }
        return acc;
      },
      { grossAmount: 0, platformCommission: 0, netOwnerPayout: 0, activeBookings: 0 }
    );

    res.status(200).json({
      success: true,
      count: enrichedBookings.length,
      earnings,
      bookings: enrichedBookings,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/bookings/:id
 * Get single booking detail (customer, owning resort_owner, or admin only).
 */
const getBookingById = async (req, res, next) => {
  try {
    const booking = await Booking.findById(req.params.id)
      .populate('resort', 'name slug district region address contactPhone images')
      .populate('room', 'name roomType pricePerNight')
      .populate('customer', 'name email phone')
      .lean();

    if (!booking) {
      return next(new AppError('Booking not found.', 404));
    }

    const isAllowed =
      req.user.role === ROLES.ADMIN ||
      String(booking.customer?._id) === String(req.user._id) ||
      String(booking.owner) === String(req.user._id);

    if (!isAllowed) {
      return next(new AppError('Not authorized to view this booking.', 403));
    }

    const payment = await Payment.findOne({ booking: booking._id }).lean();

    res.status(200).json({
      success: true,
      booking,
      payment,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/bookings/:id/cancel
 * Cancels a booking, releases room inventory, applies 48h cancellation policy,
 * and triggers Razorpay refund if online payment was captured.
 */
const cancelBooking = async (req, res, next) => {
  try {
    const booking = await Booking.findById(req.params.id)
      .populate('resort', 'name district region owner')
      .populate('room', 'name');

    if (!booking) {
      return next(new AppError('Booking not found.', 404));
    }

    const isAllowed =
      req.user.role === ROLES.ADMIN ||
      String(booking.customer) === String(req.user._id) ||
      String(booking.owner) === String(req.user._id);

    if (!isAllowed) {
      return next(new AppError('Not authorized to cancel this booking.', 403));
    }

    if (
      [BOOKING_STATUS.CANCELLED, BOOKING_STATUS.REFUNDED, BOOKING_STATUS.COMPLETED].includes(
        booking.status
      )
    ) {
      return next(new AppError(`Booking cannot be cancelled in "${booking.status}" status.`, 400));
    }

    const settings = await PlatformSettings.getSettings();
    const payment = await Payment.findOne({ booking: booking._id });

    let refundInfo = {
      refundEligiblePercent: 0,
      refundAmount: 0,
      policyApplied: 'No payment captured',
    };

    if (payment && payment.status === PAYMENT_STATUS.CAPTURED) {
      refundInfo = calculateCancellationRefund({
        totalAmount: booking.priceBreakdown.totalAmount,
        checkInDate: booking.checkInDate,
        freeCancellationHours: settings.freeCancellationHours,
        partialRefundPercent: settings.partialRefundPercent,
      });

      if (refundInfo.refundAmount > 0) {
        const refundRes = await initiateRazorpayRefund({
          razorpayPaymentId: payment.razorpayPaymentId,
          amountInr: refundInfo.refundAmount,
          notes: { bookingCode: booking.bookingCode, reason: req.body.reason || 'Customer cancellation' },
        });

        payment.refundId = refundRes.refundId;
        payment.refundAmount = refundInfo.refundAmount;
        payment.refundedAt = new Date();
        payment.status =
          refundInfo.refundEligiblePercent === 100
            ? PAYMENT_STATUS.REFUNDED
            : PAYMENT_STATUS.PARTIALLY_REFUNDED;
        await payment.save();
      }
    } else if (
      payment &&
      [PAYMENT_STATUS.CREATED, PAYMENT_STATUS.AWAITING_VERIFICATION].includes(payment.status)
    ) {
      payment.status = PAYMENT_STATUS.FAILED;
      payment.failureReason = 'Booking cancelled before approval/payment.';
      await payment.save();
    }

    // Release reserved room nights
    const nightKeys = getStayNightKeys(booking.checkInDate, booking.checkOutDate);
    await releaseRoomNights(booking.room._id, nightKeys, booking.roomsBooked);

    const hasRefund = refundInfo.refundAmount > 0;
    booking.status = hasRefund ? BOOKING_STATUS.REFUNDED : BOOKING_STATUS.CANCELLED;
    booking.paymentExpiresAt = undefined;
    booking.cancellation = {
      cancelledAt: new Date(),
      cancelledBy: req.user._id,
      reason: req.body.reason || 'Cancelled by user',
      refundEligiblePercent: refundInfo.refundEligiblePercent,
      refundAmount: refundInfo.refundAmount,
      refundProcessed: hasRefund,
    };
    await booking.save();

    await notificationService.notifyBookingCancelled(booking, refundInfo);

    res.status(200).json({
      success: true,
      message: hasRefund
        ? `Booking cancelled. Refund of ₹${refundInfo.refundAmount} initiated (${refundInfo.policyApplied}).`
        : `Booking cancelled (${refundInfo.policyApplied}).`,
      booking,
      refundInfo,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/bookings/:id/status
 * Owner or Admin updates booking status (e.g., confirm pay-at-property payment or mark completed).
 */
const updateBookingStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    const booking = await Booking.findById(req.params.id).populate('resort', 'name owner');

    if (!booking) {
      return next(new AppError('Booking not found.', 404));
    }

    if (req.user.role !== ROLES.ADMIN && String(booking.owner) !== String(req.user._id)) {
      return next(new AppError('Not authorized to update booking status.', 403));
    }

    if (![BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.COMPLETED].includes(status)) {
      return next(new AppError('Allowed owner/admin transitions: confirmed or completed.', 400));
    }

    if (booking.status === BOOKING_STATUS.PENDING) {
      if (req.user.role !== ROLES.ADMIN) {
        return next(new AppError('Only an admin can approve or reject pending bookings.', 403));
      }
      return next(
        new AppError('Use /api/admin/bookings/:id/approve or /reject for pending bookings.', 400)
      );
    }

    booking.status = status;
    if (status === BOOKING_STATUS.CONFIRMED && !booking.confirmedAt) {
      booking.confirmedAt = new Date();
      await Payment.updateOne(
        { booking: booking._id, status: PAYMENT_STATUS.PAY_AT_PROPERTY },
        { $set: { status: PAYMENT_STATUS.CAPTURED, verified: true, paidAt: new Date() } }
      );
    }
    if (status === BOOKING_STATUS.COMPLETED) {
      booking.completedAt = new Date();
      // Mark pay-at-property payment captured upon completion
      await Payment.updateOne(
        { booking: booking._id, status: PAYMENT_STATUS.PAY_AT_PROPERTY },
        { $set: { status: PAYMENT_STATUS.CAPTURED, verified: true, paidAt: new Date() } }
      );
    }

    await booking.save();

    res.status(200).json({
      success: true,
      message: `Booking marked as ${status}.`,
      booking,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/bookings/:id/invoice
 * Download PDF confirmation & tax invoice for a booking.
 */
const downloadBookingInvoice = async (req, res, next) => {
  try {
    const booking = await Booking.findById(req.params.id)
      .populate('resort', 'name district region address')
      .populate('room', 'name roomType')
      .lean();

    if (!booking) {
      return next(new AppError('Booking not found.', 404));
    }

    const isAllowed =
      req.user.role === ROLES.ADMIN ||
      String(booking.customer) === String(req.user._id) ||
      String(booking.owner) === String(req.user._id);

    if (!isAllowed) {
      return next(new AppError('Not authorized to download this invoice.', 403));
    }

    const payment = await Payment.findOne({ booking: booking._id }).lean();
    const pdfBuffer = await generateBookingInvoicePdf({
      booking,
      resort: booking.resort,
      room: booking.room,
      payment,
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="One-State-Many-Worlds-Invoice-${booking.bookingCode}.pdf"`
    );
    res.send(pdfBuffer);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createBooking,
  getMyBookings,
  getOwnerBookings,
  getBookingById,
  cancelBooking,
  updateBookingStatus,
  downloadBookingInvoice,
};
