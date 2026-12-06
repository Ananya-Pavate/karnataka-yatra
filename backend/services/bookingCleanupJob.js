// ==============================================================================
// Pending Booking Auto-Cancel Cleanup Job
// Automatically cancels unpaid "pending" bookings older than 15 minutes and
// releases their reserved room nights back into RoomNightLedger.
// ==============================================================================
const Booking = require('../models/Booking');
const Payment = require('../models/Payment');
const { BOOKING_STATUS, PAYMENT_STATUS } = require('../config/constants');
const { getStayNightKeys } = require('../utils/priceCalculator');
const { releaseRoomNights } = require('./availabilityService');

const releaseExpiredPendingBookings = async () => {
  const now = new Date();
  const expiredBookings = await Booking.find({
    status: BOOKING_STATUS.PENDING,
    paymentExpiresAt: { $lte: now },
  });

  if (expiredBookings.length === 0) return 0;

  let cancelledCount = 0;

  for (const booking of expiredBookings) {
    // Atomically transition from pending -> cancelled so concurrent sweeps never double-release
    const updated = await Booking.findOneAndUpdate(
      { _id: booking._id, status: BOOKING_STATUS.PENDING },
      {
        $set: {
          status: BOOKING_STATUS.CANCELLED,
          cancellation: {
            cancelledAt: now,
            reason: 'Auto-cancelled: payment was not completed within 15 minutes.',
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
      await releaseRoomNights(updated.room, nightKeys, updated.roomsBooked);

      await Payment.updateMany(
        { booking: updated._id, status: PAYMENT_STATUS.CREATED },
        {
          $set: {
            status: PAYMENT_STATUS.FAILED,
            failureReason: 'Payment session expired after 15 minutes.',
          },
        }
      );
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
