// ==============================================================================
// Destination Model
// Represents a Karnataka tourism destination with English + Kannada names,
// alternate spellings, region/district mapping, geo-coordinates, and travel info.
// ==============================================================================
const mongoose = require('mongoose');
const {
  KARNATAKA_REGIONS,
  ALL_DESTINATION_CATEGORIES,
  BUDGET_LEVELS,
  SEASONS,
  KARNATAKA_DISTRICTS,
} = require('../config/constants');

const nearbyPlaceSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    distanceKm: { type: Number, default: 0 },
    category: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const destinationSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'English destination name is required'],
      trim: true,
    },
    name_kn: {
      type: String,
      required: [true, 'Kannada destination name is required'],
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    alternateNames: {
      type: [String],
      default: [],
    },
    district: {
      type: String,
      required: [true, 'District is required'],
      enum: KARNATAKA_DISTRICTS,
    },
    taluk: {
      type: String,
      trim: true,
      default: '',
    },
    region: {
      type: String,
      required: [true, 'Karnataka region is required'],
      enum: KARNATAKA_REGIONS,
    },
    subRegion: {
      type: String,
      trim: true,
      default: '',
    },
    latitude: {
      type: Number,
      required: [true, 'Latitude is required'],
    },
    longitude: {
      type: Number,
      required: [true, 'Longitude is required'],
    },
    // GeoJSON Point for optional MongoDB spatial queries alongside Haversine
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
      },
      coordinates: {
        type: [Number], // [longitude, latitude]
        default: [0, 0],
      },
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      enum: ALL_DESTINATION_CATEGORIES,
    },
    secondaryCategories: {
      type: [String],
      default: [],
    },
    best_season: {
      type: String,
      required: true,
      enum: SEASONS,
    },
    budget_level: {
      type: String,
      required: true,
      enum: BUDGET_LEVELS,
    },
    estimatedDailyCostInr: {
      type: Number,
      default: 2500,
    },
    short_description: {
      type: String,
      required: [true, 'Short description is required'],
      trim: true,
    },
    detailed_description: {
      type: String,
      trim: true,
      default: '',
    },
    details: {
      overview: { type: String, trim: true, default: '' },
      historyAndOrigin: { type: String, trim: true, default: '' },
      culturalSignificance: { type: String, trim: true, default: '' },
      architectureAndLandmarks: { type: String, trim: true, default: '' },
      naturalFeatures: { type: String, trim: true, default: '' },
      thingsToDo: { type: [String], default: [] },
      recommendedDuration: { type: String, trim: true, default: '' },
      visitorTips: { type: [String], default: [] },
      sourceUrl: { type: String, trim: true, default: '' },
      sourceName: { type: String, trim: true, default: '' },
    },
    // Replace Unsplash placeholder URLs with your own curated/CDN photography
    image: {
      type: String,
      required: [true, 'Primary image URL is required'],
    },
    imageAlt: {
      type: String,
      default: '',
    },
    gallery: {
      type: [String],
      default: [],
    },
    photoCredits: [
      {
        url: { type: String, trim: true, default: '' },
        photographer: { type: String, trim: true, default: '' },
        sourceUrl: { type: String, trim: true, default: '' },
        license: { type: String, trim: true, default: '' },
      },
    ],
    videos: [
      {
        title: { type: String, trim: true, default: '' },
        embedUrl: { type: String, trim: true, default: '' },
        youtubeId: { type: String, trim: true, default: '' },
        source: { type: String, trim: true, default: 'YouTube' },
      },
    ],
    how_to_reach: {
      air: { type: String, default: '' },
      rail: { type: String, default: '' },
      road: { type: String, default: '' },
    },
    local_food: {
      type: [String],
      default: [],
    },
    nearby_places: {
      type: [nearbyPlaceSchema],
      default: [],
    },
    best_time_notes: {
      type: String,
      default: '',
    },
    isFeatured: {
      type: Boolean,
      default: false,
    },
    isOffbeat: {
      type: Boolean,
      default: false,
    },
    averageRating: {
      type: Number,
      default: 4.5,
      min: 0,
      max: 5,
    },
    reviewCount: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

// Keep GeoJSON coordinates synced with latitude/longitude
destinationSchema.pre('save', function (next) {
  if (typeof this.longitude === 'number' && typeof this.latitude === 'number') {
    this.location = {
      type: 'Point',
      coordinates: [this.longitude, this.latitude],
    };
  }
  if (!this.imageAlt) {
    this.imageAlt = `${this.name} (${this.name_kn}) in ${this.district}, Karnataka`;
  }
  next();
});

destinationSchema.index({ region: 1, category: 1, budget_level: 1, best_season: 1, isOffbeat: 1 });
destinationSchema.index({ district: 1 });
destinationSchema.index({ location: '2dsphere' });
destinationSchema.index({ name: 'text', name_kn: 'text', alternateNames: 'text', district: 'text' });

module.exports = mongoose.model('Destination', destinationSchema);
