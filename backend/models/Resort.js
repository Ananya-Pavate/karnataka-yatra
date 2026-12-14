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
  inferStayGroup,
} = require('../config/constants');

const resortSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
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
    subRegion: {
      type: String,
      trim: true,
      default: '',
    },
    address: {
      type: String,
      trim: true,
      default: '',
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
      trim: true,
      default: '',
    },
    description: {
      type: String,
      trim: true,
      default: '',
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
        'Guest House',
        'Luxury Palace',
        'Forest Camp',
        'Hotel',
        'Boutique Hotel',
        'Motel',
        'Hostel',
        'Chalet',
        'Apartment',
        'Camp Site',
        'Lodge',
        'Budget Stay',
        'Government Bungalow',
      ],
      default: 'Hotel',
    },
    stayGroup: {
      type: String,
      enum: ['Resorts', 'Hotels', 'Homestays', 'Budget stays'],
      default: function () {
        return inferStayGroup(this.propertyType);
      },
    },
    listingStatus: {
      type: String,
      enum: ['listed', 'partnered'],
      default: function () {
        return this.owner ? 'partnered' : 'listed';
      },
    },
    bookable: {
      type: Boolean,
      default: function () {
        return Boolean(this.owner);
      },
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
      enum: [...BUDGET_LEVELS, null, ''],
      default: null,
    },
    // Starting nightly rate across active rooms (ONLY verified/official/owner prices; NEVER estimates)
    startingPricePerNight: {
      type: Number,
      default: null,
    },
    priceSource: {
      type: String,
      enum: ['verified', 'estimate', 'none'],
      default: function () {
        return Number(this.startingPricePerNight) > 0 ? 'verified' : 'none';
      },
    },
    estimated: {
      type: Boolean,
      default: false,
    },
    priceMin: {
      type: Number,
      default: null,
    },
    priceMax: {
      type: Number,
      default: null,
    },
    priceBasis: {
      type: String,
      trim: true,
      default: '',
    },
    priceCheckedAt: {
      type: Date,
      default: null,
    },
    priceSourceUrl: {
      type: String,
      trim: true,
      default: '',
    },
    priceSourceNote: {
      type: String,
      trim: true,
      default: '',
    },
    amenities: {
      type: [String],
      default: [],
    },
    images: [
      {
        url: { type: String, required: true },
        alt: { type: String, default: 'Karnataka stay view' },
        credit: { type: String, default: '' },
        license: { type: String, default: '' },
        sourceUrl: { type: String, default: '' },
      },
    ],
    // Four-tier stay imagery: owner > real (Wikimedia Commons) > stock (representative) > none
    imageTier: {
      type: String,
      enum: ['owner', 'real', 'stock', 'none'],
      default: 'none',
    },
    imageUrl: {
      type: String,
      trim: true,
      default: '',
    },
    imageCredit: {
      type: String,
      trim: true,
      default: '',
    },
    imageLicense: {
      type: String,
      trim: true,
      default: '',
    },
    imageSourceUrl: {
      type: String,
      trim: true,
      default: '',
    },
    ownerPhotosRightsConfirmed: {
      type: Boolean,
      default: false,
    },
    hiddenByAdmin: {
      type: Boolean,
      default: false,
    },
    hiddenReason: {
      type: String,
      trim: true,
      default: '',
    },
    contactPhone: {
      type: String,
      trim: true,
      default: '',
    },
    contactEmail: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
    },
    website: {
      type: String,
      trim: true,
      default: '',
    },
    verifiedUrl: {
      type: String,
      trim: true,
      default: '',
    },
    source: {
      type: String,
      trim: true,
      default: '',
    },
    sourceId: {
      type: String,
      trim: true,
    },
    osmId: {
      type: String,
      trim: true,
      default: '',
    },
    osmType: {
      type: String,
      trim: true,
      default: '',
    },
    lastVerified: {
      type: Date,
    },
    verifiedByAdmin: {
      type: Boolean,
      default: false,
    },
    verifiedAt: {
      type: Date,
    },
    claimRequest: {
      claimedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      status: {
        type: String,
        enum: ['none', 'pending', 'approved', 'rejected'],
        default: 'none',
      },
      businessName: { type: String, trim: true, default: '' },
      notes: { type: String, trim: true, default: '' },
      requestedAt: { type: Date },
      reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      reviewedAt: { type: Date },
      rejectionReason: { type: String, trim: true, default: '' },
    },
    checkInTime: {
      type: String,
      default: '',
    },
    checkOutTime: {
      type: String,
      default: '',
    },
    supportsPayAtProperty: {
      type: Boolean,
      default: function () {
        return Boolean(this.owner);
      },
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
      default: null,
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
resortSchema.index({ listingStatus: 1, bookable: 1, isActive: 1 });
resortSchema.index({ owner: 1 });
resortSchema.index({ sourceId: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('Resort', resortSchema);
