// ==============================================================================
// Notification Model
// Stores all in-app alerts and delivery telemetry for email & future SMS/WhatsApp
// (MSG91 / Twilio) across Customer, Resort Owner, and Admin dashboards.
// ==============================================================================
const mongoose = require('mongoose');
const { ROLES } = require('../config/constants');

const notificationSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    recipientRole: {
      type: String,
      enum: Object.values(ROLES),
      required: true,
    },
    type: {
      type: String,
      enum: [
        'BOOKING_REQUEST_SUBMITTED',
        'BOOKING_PENDING_APPROVAL',
        'BOOKING_CONFIRMED',
        'BOOKING_REJECTED',
        'BOOKING_EXPIRED',
        'BOOKING_PAY_AT_PROPERTY',
        'BOOKING_CANCELLED',
        'BOOKING_REFUNDED',
        'RESORT_REGISTERED',
        'OWNER_REGISTERED',
        'RESORT_APPROVED',
        'RESORT_REJECTED',
        'OWNER_APPROVED',
        'OWNER_REJECTED',
        'CLAIM_REQUESTED',
        'CLAIM_REVIEWED',
        'STAY_ENQUIRY',
        'NEW_ENQUIRY',
        'ENQUIRY_RECEIVED',
        'REVIEW_FLAGGED',
        'REVIEW_REPORTED',
        'REVIEW_REMOVED',
        'GENERAL',
      ],
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
    },
    relatedBooking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
    },
    relatedResort: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Resort',
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    // Multi-channel delivery tracking (structured so SMS/WhatsApp plug in cleanly)
    channels: {
      inApp: {
        sent: { type: Boolean, default: true },
        sentAt: { type: Date, default: Date.now },
      },
      email: {
        sent: { type: Boolean, default: false },
        sentAt: { type: Date },
        error: { type: String, default: '' },
      },
      sms: {
        sent: { type: Boolean, default: false },
        provider: { type: String, default: '' },
        sentAt: { type: Date },
      },
      whatsapp: {
        sent: { type: Boolean, default: false },
        provider: { type: String, default: '' },
        sentAt: { type: Date },
      },
    },
    isRead: {
      type: Boolean,
      default: false,
    },
    readAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

notificationSchema.index({ recipient: 1, isRead: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);
