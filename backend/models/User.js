// ==============================================================================
// User Model
// Supports three roles: customer, resort_owner (requires admin approval), admin.
// Includes password hashing via bcryptjs and wishlist references.
// ==============================================================================
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { ROLES, OWNER_APPROVAL_STATUS, KARNATAKA_DISTRICTS } = require('../config/constants');
const { validateEmailAddress } = require('../utils/emailValidator');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [80, 'Name cannot exceed 80 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email address is required'],
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: [254, 'Enter a valid email address'],
      validate: {
        validator: (v) => validateEmailAddress(v).valid,
        message: 'Enter a valid email address',
      },
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
      match: [/^[6-9]\d{9}$/, 'Please provide a valid 10-digit Indian mobile number'],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [8, 'Password must be at least 8 characters'],
      select: false, // Never return hashed passwords in queries by default
    },
    role: {
      type: String,
      enum: Object.values(ROLES),
      default: ROLES.CUSTOMER,
    },
    acceptedTermsAt: {
      type: Date,
    },

    // Brute-force account lockout (5 failed attempts -> 15 min lock)
    failedLoginAttempts: { type: Number, default: 0 },
    lockUntil: { type: Date },

    // Single-use password reset token (stored hashed, 15-min expiry)
    passwordResetTokenHash: { type: String, select: false },
    passwordResetExpiresAt: { type: Date },

    // Session invalidation counter & active refresh token hash
    tokenVersion: { type: Number, default: 0 },
    refreshTokenHash: { type: String, select: false },
    avatar: {
      type: String,
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
    },

    // Resort-owner specific onboarding & admin verification fields
    ownerProfile: {
      businessName: { type: String, trim: true, default: '' },
      gstNumber: { type: String, trim: true, uppercase: true, default: '' },
      district: {
        type: String,
        enum: ['', ...KARNATAKA_DISTRICTS],
        default: '',
      },
      address: { type: String, trim: true, default: '' },
      approvalStatus: {
        type: String,
        enum: Object.values(OWNER_APPROVAL_STATUS),
        default: OWNER_APPROVAL_STATUS.PENDING,
      },
      rejectionReason: { type: String, trim: true, default: '' },
      reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      reviewedAt: { type: Date },
    },

    // Customer Wishlist / Save for Later
    wishlistDestinations: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Destination',
      },
    ],
    wishlistResorts: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Resort',
      },
    ],

    // Future-ready communication preferences
    notificationPreferences: {
      email: { type: Boolean, default: true },
      sms: { type: Boolean, default: false },
      whatsapp: { type: Boolean, default: false },
    },

    lastLoginAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

// Indexes for fast lookups
userSchema.index({ role: 1, 'ownerProfile.approvalStatus': 1 });

// Hash password before saving if modified
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

// Compare candidate password against stored bcrypt hash
userSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model('User', userSchema);
