// ==============================================================================
// Tour Package & Itinerary Model
// ==============================================================================
const mongoose = require('mongoose');
const { KARNATAKA_REGIONS, BUDGET_LEVELS } = require('../config/constants');

const packageSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true },
    region: { type: String, enum: KARNATAKA_REGIONS, required: true },
    durationDays: { type: Number, required: true, min: 1 },
    durationNights: { type: Number, required: true, min: 0 },
    budgetLevel: { type: String, enum: BUDGET_LEVELS, default: 'mid-range' },
    pricePerPersonInr: { type: Number, required: true, min: 500 },
    highlights: { type: [String], default: [] },
    inclusions: { type: [String], default: [] },
    image: { type: String, required: true },
    summary: { type: String, required: true },
    itinerary: [
      {
        day: { type: Number, required: true },
        title: { type: String, required: true },
        activities: { type: [String], default: [] },
      },
    ],
    isFeatured: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Package', packageSchema);
