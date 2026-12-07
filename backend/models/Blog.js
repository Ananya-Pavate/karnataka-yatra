// ==============================================================================
// Blog / Travel Story Model
// ==============================================================================
const mongoose = require('mongoose');
const { KARNATAKA_REGIONS } = require('../config/constants');

const blogSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true },
    authorName: { type: String, default: 'One State Many Worlds Editorial' },
    region: { type: String, enum: KARNATAKA_REGIONS, required: true },
    tags: { type: [String], default: [] },
    excerpt: { type: String, required: true },
    content: { type: String, required: true },
    coverImage: { type: String, required: true },
    readTimeMinutes: { type: Number, default: 5 },
    isPublished: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Blog', blogSchema);
