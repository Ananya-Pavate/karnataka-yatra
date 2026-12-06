// ==============================================================================
// Room Model
// Represents room inventory types belonging to a Resort, with per-night pricing
// and owner-managed blocked dates for availability calendar control.
// ==============================================================================
const mongoose = require('mongoose');

const blockedDateSchema = new mongoose.Schema(
  {
    // Normalized UTC midnight date (YYYY-MM-DDT00:00:00.000Z)
    date: {
      type: Date,
      required: true,
    },
    blockedUnits: {
      type: Number,
      required: true,
      min: 1,
    },
    reason: {
      type: String,
      trim: true,
      default: 'Blocked by owner',
    },
  },
  { _id: true }
);

const roomSchema = new mongoose.Schema(
  {
    resort: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Resort',
      required: true,
    },
    name: {
      type: String,
      required: [true, 'Room name is required'],
      trim: true,
    },
    roomType: {
      type: String,
      enum: ['Standard', 'Deluxe', 'Suite', 'Cottage', 'Villa', 'Tent'],
      default: 'Deluxe',
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    maxGuests: {
      type: Number,
      required: true,
      min: 1,
      max: 12,
      default: 2,
    },
    totalUnits: {
      type: Number,
      required: true,
      min: 1,
      default: 4,
    },
    pricePerNight: {
      type: Number,
      required: true,
      min: 500,
    },
    taxPercent: {
      type: Number,
      default: 12,
      min: 0,
      max: 28,
    },
    bedType: {
      type: String,
      default: 'King Bed',
    },
    sizeSqFt: {
      type: Number,
      default: 320,
    },
    amenities: {
      type: [String],
      default: [],
    },
    images: {
      type: [String],
      default: [],
    },
    blockedDates: {
      type: [blockedDateSchema],
      default: [],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

roomSchema.index({ resort: 1, isActive: 1 });

module.exports = mongoose.model('Room', roomSchema);
