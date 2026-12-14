// ==============================================================================
// Pending Booking Auto-Cancel Cleanup Job
// Automatically cancels expired "pending" bookings (after PENDING_APPROVAL_HOURS
// for admin-approval UPI bookings, or payment window for unpaid gateway orders),
// releases reserved room nights back into RoomNightLedger, and notifies customer & owner.
// ==============================================================================
const Booking = require('../models/Booking');
const Payment = require('../models/Payment');
const Resort = require('../models/Resort');
const Room = require('../models/Room');
const env = require('../config/env');
const { BOOKING_STATUS, PENDING_BOOKING_STATUSES, PAYMENT_STATUS } = require('../config/constants');
const { getStayNightKeys } = require('../utils/priceCalculator');
const { releaseRoomNights, releaseStayRequestNights } = require('./availabilityService');
const notificationService = require('./notificationService');

const releaseExpiredPendingBookings = async () => {
  const now = new Date();
  const expiredBookings = await Booking.find({
    status: { $in: PENDING_BOOKING_STATUSES },
    paymentExpiresAt: { $lte: now },
  });

  if (expiredBookings.length === 0) return 0;

  let cancelledCount = 0;
  const approvalHours = env.pendingApprovalHours;

  for (const booking of expiredBookings) {
    const awaitingPayment = await Payment.findOne({
      booking: booking._id,
      status: PAYMENT_STATUS.AWAITING_VERIFICATION,
    }).lean();

    const isApprovalFlow = Boolean(awaitingPayment || booking.isBookingRequest);
    const cancelReason = isApprovalFlow
      ? `Auto-cancelled: admin approval was not completed within ${approvalHours} hours.`
      : 'Auto-cancelled: payment was not completed within the session window.';

    // Atomically transition from pending -> cancelled so concurrent sweeps never double-release
    const updated = await Booking.findOneAndUpdate(
      { _id: booking._id, status: { $in: PENDING_BOOKING_STATUSES } },
      {
        $set: {
          status: BOOKING_STATUS.CANCELLED,
          ...(booking.isBookingRequest ? { paymentStatus: PAYMENT_STATUS.REJECTED } : {}),
          cancellation: {
            cancelledAt: now,
            reason: cancelReason,
            refundEligiblePercent: 0,
            refundAmount: 0,
            refundProcessed: false,
          },
        },
      },
      { new: true }
    );

    if (updated) {
      const nightKeys = getStayNightKeys(updated.checkInDate, updated.checkOutDate);
      if (updated.room) {
        await releaseRoomNights(updated.room, nightKeys, updated.roomsBooked);
      } else {
        await releaseStayRequestNights(updated.resort, nightKeys);
      }

      if (isApprovalFlow) {
        if (awaitingPayment) {
          await Payment.updateMany(
            { booking: updated._id, status: PAYMENT_STATUS.AWAITING_VERIFICATION },
            {
              $set: {
                status: PAYMENT_STATUS.REJECTED,
                rejectedAt: now,
                rejectionReason: cancelReason,
                failureReason: cancelReason,
              },
            }
          );
        }

        const [resort, room] = await Promise.all([
          Resort.findById(updated.resort).lean(),
          updated.room ? Room.findById(updated.room).lean() : Promise.resolve(null),
        ]);
        await notificationService.notifyPendingBookingExpired(updated, resort, room, approvalHours);
      } else {
        await Payment.updateMany(
          { booking: updated._id, status: PAYMENT_STATUS.CREATED },
          {
            $set: {
              status: PAYMENT_STATUS.FAILED,
              failureReason: 'Payment session expired.',
            },
          }
        );
      }
      cancelledCount += 1;
    }
  }

  if (cancelledCount > 0) {
    console.log(`[CleanupJob] Auto-cancelled ${cancelledCount} expired pending booking(s).`);
  }
  return cancelledCount;
};

let intervalHandle = null;

const startBookingCleanupJob = (intervalMs = 60 * 1000) => {
  if (intervalHandle) return intervalHandle;
  intervalHandle = setInterval(() => {
    releaseExpiredPendingBookings().catch((err) => {
      console.error('[CleanupJob] Error:', err.message);
    });
  }, intervalMs);
  return intervalHandle;
};

module.exports = {
  releaseExpiredPendingBookings,
  startBookingCleanupJob,
};
