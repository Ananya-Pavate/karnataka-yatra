// ==============================================================================
// Festival Calendar Model
// ==============================================================================
const mongoose = require('mongoose');
const { KARNATAKA_REGIONS } = require('../config/constants');

const festivalSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    name_kn: { type: String, trim: true, default: '' },
    slug: { type: String, required: true, unique: true, lowercase: true },
    cityOrDistrict: { type: String, required: true },
    region: { type: String, enum: KARNATAKA_REGIONS, required: true },
    month: { type: String, required: true },
    monthOrder: { type: Number, min: 1, max: 12, default: 10 },
    typicalDates: { type: String, required: true },
    description: { type: String, required: true },
    highlights: { type: [String], default: [] },
    image: { type: String, required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Festival', festivalSchema);
