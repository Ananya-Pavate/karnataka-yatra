// ==============================================================================
// StayNightHold Model
// Holds requested check-in nights atomically for stays without pre-configured
// rooms/prices until admin approval, rejection, cancellation, or timeout expiry.
// ==============================================================================
const mongoose = require('mongoose');

const stayNightHoldSchema = new mongoose.Schema(
  {
    resort: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Resort',
      required: true,
    },
    dateKey: {
      type: String,
      required: true,
    },
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

stayNightHoldSchema.index({ resort: 1, dateKey: 1 }, { unique: true });

module.exports = mongoose.model('StayNightHold', stayNightHoldSchema);
