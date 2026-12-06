// ==============================================================================
// Server-Side Price, Tax, Commission, and Cancellation Refund Calculator
// Never trusts frontend pricing; computes all INR totals strictly on the server.
// ==============================================================================

/**
 * Normalize a date input to UTC midnight Date and YYYY-MM-DD key.
 */
const toUtcDateKey = (dateInput) => {
  const d = new Date(dateInput);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const toUtcMidnight = (dateInput) => {
  return new Date(`${toUtcDateKey(dateInput)}T00:00:00.000Z`);
};

/**
 * Enumerate every night's YYYY-MM-DD key in [checkInDate, checkOutDate).
 */
const getStayNightKeys = (checkInDate, checkOutDate) => {
  const start = toUtcMidnight(checkInDate);
  const end = toUtcMidnight(checkOutDate);
  const nights = Math.round((end - start) / (1000 * 60 * 60 * 24));

  if (nights < 1) {
    throw new Error('Check-out date must be at least 1 night after check-in date.');
  }
  if (nights > 30) {
    throw new Error('Maximum stay duration per booking is 30 nights.');
  }

  const keys = [];
  for (let i = 0; i < nights; i += 1) {
    const d = new Date(start.getTime() + i * 24 * 60 * 60 * 1000);
    keys.push(toUtcDateKey(d));
  }
  return keys;
};

/**
 * Calculate full booking price breakdown, platform commission, and owner payout.
 */
const calculateBookingPrice = ({ pricePerNight, taxPercent, nights, roomsBooked, commissionPercent }) => {
  const roomSubtotal = Math.round(pricePerNight * nights * roomsBooked);
  const taxes = Math.round((roomSubtotal * taxPercent) / 100);
  const totalAmount = roomSubtotal + taxes;
  const platformCommission = Math.round((roomSubtotal * commissionPercent) / 100);
  const ownerPayout = totalAmount - platformCommission;

  return {
    pricePerNight,
    roomSubtotal,
    taxPercent,
    taxes,
    totalAmount,
    commissionPercent,
    platformCommission,
    ownerPayout,
  };
};

/**
 * Calculate refund eligibility based on hours remaining before check-in:
 * - >= freeCancellationHours (48h default): 100% refund
 * - > 0 and < 48h: partialRefundPercent (50% default)
 * - <= 0 (already checked in / past check-in): 0% refund
 */
const calculateCancellationRefund = ({ totalAmount, checkInDate, freeCancellationHours = 48, partialRefundPercent = 50 }) => {
  const now = new Date();
  const checkIn = toUtcMidnight(checkInDate);
  const hoursUntilCheckIn = (checkIn.getTime() - now.getTime()) / (1000 * 60 * 60);

  if (hoursUntilCheckIn >= freeCancellationHours) {
    return {
      refundEligiblePercent: 100,
      refundAmount: totalAmount,
      policyApplied: `Free cancellation (${freeCancellationHours}+ hours before check-in)`,
    };
  }

  if (hoursUntilCheckIn > 0) {
    return {
      refundEligiblePercent: partialRefundPercent,
      refundAmount: Math.round((totalAmount * partialRefundPercent) / 100),
      policyApplied: `Partial refund (${partialRefundPercent}% within ${freeCancellationHours} hours of check-in)`,
    };
  }

  return {
    refundEligiblePercent: 0,
    refundAmount: 0,
    policyApplied: 'No refund on or after check-in date',
  };
};

module.exports = {
  toUtcDateKey,
  toUtcMidnight,
  getStayNightKeys,
  calculateBookingPrice,
  calculateCancellationRefund,
};
