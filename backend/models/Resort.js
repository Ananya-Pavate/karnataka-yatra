// ==============================================================================
// Resort Model
// Represents a homestay, heritage palace stay, eco-lodge, or luxury resort in Karnataka.
// Requires admin approval before appearing in public search and accepting bookings.
// ==============================================================================
const mongoose = require('mongoose');
const {
  KARNATAKA_REGIONS,
  KARNATAKA_DISTRICTS,
  RESORT_APPROVAL_STATUS,
  BUDGET_LEVELS,
} = require('../config/constants');

const resortSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Resort owner is required'],
    },
    name: {
      type: String,
      required: [true, 'Resort name is required'],
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    destination: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Destination',
    },
    district: {
      type: String,
      required: [true, 'District is required'],
      enum: KARNATAKA_DISTRICTS,
    },
    region: {
      type: String,
      required: [true, 'Region is required'],
      enum: KARNATAKA_REGIONS,
    },
    address: {
      type: String,
      required: [true, 'Address is required'],
      trim: true,
    },
    latitude: {
      type: Number,
      required: true,
    },
    longitude: {
      type: Number,
      required: true,
    },
    shortDescription: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    propertyType: {
      type: String,
      enum: [
        'Resort',
        'Heritage Resort',
        'Eco Lodge',
        'Coffee Estate Stay',
        'Beach Resort',
        'Boutique Homestay',
        'Homestay',
        'Luxury Palace',
        'Forest Camp',
        'Hotel',
        'Boutique Hotel',
        'Hostel',
        'Lodge',
        'Budget Stay',
      ],
      default: 'Heritage Resort',
    },
    stayGroup: {
      type: String,
      enum: ['Resorts', 'Hotels', 'Homestays', 'Budget stays'],
      default: 'Resorts',
    },
    isSampleListing: {
      type: Boolean,
      default: false,
    },
    sampleLabel: {
      type: String,
      default: '',
    },
    budgetLevel: {
      type: String,
      enum: BUDGET_LEVELS,
      default: 'mid-range',
    },
    // Starting nightly rate across active rooms (computed/updated on room changes)
    startingPricePerNight: {
      type: Number,
      default: 3500,
    },
    amenities: {
      type: [String],
      default: [],
    },
    images: [
      {
        url: { type: String, required: true },
        alt: { type: String, default: 'Karnataka resort view' },
      },
    ],
    contactPhone: {
      type: String,
      required: true,
      trim: true,
    },
    contactEmail: {
      type: String,
      trim: true,
      lowercase: true,
    },
    checkInTime: {
      type: String,
      default: '13:00',
    },
    checkOutTime: {
      type: String,
      default: '11:00',
    },
    supportsPayAtProperty: {
      type: Boolean,
      default: true,
    },
    approvalStatus: {
      type: String,
      enum: Object.values(RESORT_APPROVAL_STATUS),
      default: RESORT_APPROVAL_STATUS.PENDING,
    },
    rejectionReason: {
      type: String,
      default: '',
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    approvedAt: {
      type: Date,
    },
    isFeatured: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    averageRating: {
      type: Number,
      default: 0,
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

resortSchema.index({ region: 1, district: 1, approvalStatus: 1, isActive: 1 });
resortSchema.index({ owner: 1 });

module.exports = mongoose.model('Resort', resortSchema);
