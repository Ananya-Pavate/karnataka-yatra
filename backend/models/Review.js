// ==============================================================================
// Review Model
// Supports verified-stay resort reviews (requiring a completed booking)
// and destination reviews.
// ==============================================================================
const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    targetType: {
      type: String,
      enum: ['resort', 'destination'],
      required: true,
    },
    resort: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Resort',
    },
    destination: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Destination',
    },
    // Linked booking ensures only verified completed stays can review a resort
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
    },
    rating: {
      type: Number,
      required: [true, 'Rating between 1 and 5 is required'],
      min: 1,
      max: 5,
    },
    title: {
      type: String,
      trim: true,
      maxlength: 120,
      default: '',
    },
    comment: {
      type: String,
      required: [true, 'Review comment is required'],
      trim: true,
      maxlength: 1500,
    },
    isVerifiedStay: {
      type: Boolean,
      default: false,
    },
    isApproved: {
      type: Boolean,
      default: true,
    },
    moderationStatus: {
      type: String,
      enum: ['published', 'flagged', 'hidden'],
      default: 'published',
    },
    flaggedByFilter: {
      type: Boolean,
      default: false,
    },
    flaggedWords: {
      type: [String],
      default: [],
    },
    hiddenReason: {
      type: String,
      trim: true,
      default: '',
    },
    moderatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    moderatedAt: {
      type: Date,
    },
    reports: [
      {
        reportedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        reporterRole: { type: String, trim: true, default: '' },
        reason: { type: String, trim: true, maxlength: 500, default: 'Inappropriate content' },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    ownerReply: {
      text: { type: String, trim: true, maxlength: 1000 },
      repliedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      repliedAt: { type: Date },
    },
  },
  {
    timestamps: true,
  }
);

reviewSchema.index({ resort: 1, isApproved: 1, createdAt: -1 });
reviewSchema.index({ destination: 1, isApproved: 1, createdAt: -1 });
// Prevent duplicate reviews for the same booking
reviewSchema.index({ booking: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('Review', reviewSchema);
