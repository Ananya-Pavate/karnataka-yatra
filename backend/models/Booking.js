// ==============================================================================
// Booking Model
// Tracks resort bookings, server-calculated pricing, platform commission,
// owner payout, 15-minute payment expiry, and cancellation/refund state.
// ==============================================================================
const mongoose = require('mongoose');
const {
  BOOKING_STATUS,
  PENDING_BOOKING_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_STATUS,
} = require('../config/constants');

const bookingSchema = new mongoose.Schema(
  {
    bookingCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    resort: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Resort',
      required: true,
    },
    room: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Room',
      default: null,
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    guestDetails: {
      name: { type: String, required: true, trim: true },
      email: { type: String, required: true, trim: true, lowercase: true },
      phone: { type: String, required: true, trim: true },
      specialRequests: { type: String, trim: true, default: '' },
    },
    checkInDate: {
      type: Date,
      required: true,
    },
    checkOutDate: {
      type: Date,
      required: true,
    },
    nights: {
      type: Number,
      required: true,
      min: 1,
    },
    roomsBooked: {
      type: Number,
      required: true,
      min: 1,
      default: 1,
    },
    guestsCount: {
      type: Number,
      required: true,
      min: 1,
      default: 2,
    },
    // Null until admin confirms rate for stays without pre-listed pricing;
    // otherwise strictly calculated on the server
    amount: {
      type: Number,
      default: null,
    },
    isBookingRequest: {
      type: Boolean,
      default: false,
    },
    paymentStatus: {
      type: String,
      enum: [...Object.values(PAYMENT_STATUS), null],
      default: null,
    },
    priceSourceNote: {
      type: String,
      trim: true,
      default: '',
    },
    priceBreakdown: {
      pricePerNight: { type: Number, default: null },
      roomSubtotal: { type: Number, default: null },
      taxPercent: { type: Number, default: null },
      taxes: { type: Number, default: null },
      totalAmount: { type: Number, default: null },
      commissionPercent: { type: Number, default: null },
      platformCommission: { type: Number, default: null },
      ownerPayout: { type: Number, default: null },
    },
    paymentMethod: {
      type: String,
      enum: PAYMENT_METHODS,
      default: 'upi',
    },
    isDemoBooking: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: Object.values(BOOKING_STATUS),
      default: BOOKING_STATUS.PENDING,
    },
    // Pending bookings expire after PENDING_APPROVAL_HOURS (or 15m for unpaid Razorpay orders)
    paymentExpiresAt: {
      type: Date,
    },
    confirmedAt: {
      type: Date,
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    rejectedAt: {
      type: Date,
    },
    rejectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: '',
    },
    completedAt: {
      type: Date,
    },
    cancellation: {
      cancelledAt: { type: Date },
      cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      reason: { type: String, trim: true, default: '' },
      refundEligiblePercent: { type: Number, default: 0 },
      refundAmount: { type: Number, default: 0 },
      refundProcessed: { type: Boolean, default: false },
    },
  },
  {
    timestamps: true,
  }
);

// Compound indexes for availability overlap queries, auto-expiry cleanup, and dashboards
bookingSchema.index({ room: 1, status: 1, checkInDate: 1, checkOutDate: 1 });
bookingSchema.index({ status: 1, paymentExpiresAt: 1 });
bookingSchema.index({ customer: 1, createdAt: -1 });
bookingSchema.index({ owner: 1, createdAt: -1 });
bookingSchema.index({ resort: 1, status: 1 });
bookingSchema.index(
  { customer: 1, resort: 1, room: 1, checkInDate: 1, checkOutDate: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: {
        $in: [
          ...PENDING_BOOKING_STATUSES,
          BOOKING_STATUS.CONFIRMED,
          BOOKING_STATUS.CONFIRMED_PAY_AT_PROPERTY,
        ],
      },
    },
  }
);

bookingSchema.pre('validate', function syncTopLevelAmount(next) {
  if (!this.isBookingRequest && (this.amount === undefined || this.amount === null)) {
    if (this.priceBreakdown && typeof this.priceBreakdown.totalAmount === 'number') {
      this.amount = this.priceBreakdown.totalAmount;
    }
  }
  next();
});

module.exports = mongoose.model('Booking', bookingSchema);
