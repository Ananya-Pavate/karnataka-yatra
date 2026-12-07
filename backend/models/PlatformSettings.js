// ==============================================================================
// PlatformSettings Model
// Singleton settings document managed by Admin (commission percentage,
// cancellation windows, auto-expiry minutes).
// ==============================================================================
const mongoose = require('mongoose');
const env = require('../config/env');

const platformSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'global',
      unique: true,
    },
    platformName: {
      type: String,
      default: 'One State Many Worlds',
      trim: true,
    },
    commissionPercent: {
      type: Number,
      default: env.defaultCommissionPercent,
      min: 0,
      max: 50,
    },
    freeCancellationHours: {
      type: Number,
      default: 48,
      min: 0,
    },
    partialRefundPercent: {
      type: Number,
      default: 50,
      min: 0,
      max: 100,
    },
    pendingBookingTimeoutMinutes: {
      type: Number,
      default: env.pendingBookingTimeoutMinutes,
      min: 5,
      max: 60,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
  }
);

// Helper to always fetch or initialize the global settings record
platformSettingsSchema.statics.getSettings = async function () {
  let settings = await this.findOne({ key: 'global' });
  if (!settings) {
    settings = await this.create({ key: 'global' });
  }
  return settings;
};

module.exports = mongoose.model('PlatformSettings', platformSettingsSchema);
