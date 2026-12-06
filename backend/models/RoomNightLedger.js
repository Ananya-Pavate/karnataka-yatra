// ==============================================================================
// RoomNightLedger Model
// Enforces atomic per-room, per-night inventory accounting so simultaneous
// booking requests can never overbook or double-book rooms.
// ==============================================================================
const mongoose = require('mongoose');

const roomNightLedgerSchema = new mongoose.Schema(
  {
    room: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Room',
      required: true,
    },
    // Normalized UTC midnight date string (YYYY-MM-DD)
    dateKey: {
      type: String,
      required: true,
    },
    bookedUnits: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

// Unique lock document per room per night
roomNightLedgerSchema.index({ room: 1, dateKey: 1 }, { unique: true });

module.exports = mongoose.model('RoomNightLedger', roomNightLedgerSchema);
