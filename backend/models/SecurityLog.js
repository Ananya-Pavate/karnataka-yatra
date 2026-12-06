// ==============================================================================
// Security Event Log Model
// Persists authentication security telemetry: failed logins, 15-min lockouts,
// password reset requests/completions, blocked admin signups, and logouts.
// ==============================================================================
const mongoose = require('mongoose');

const securityLogSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    email: {
      type: String,
      lowercase: true,
      trim: true,
    },
    eventType: {
      type: String,
      enum: [
        'LOGIN_SUCCESS',
        'LOGIN_FAILED',
        'LOGIN_LOCKOUT',
        'LOGOUT',
        'SIGNUP_SUCCESS',
        'ADMIN_SIGNUP_BLOCKED',
        'EMAIL_VERIFIED',
        'PASSWORD_RESET_REQUESTED',
        'PASSWORD_RESET_COMPLETED',
        'PASSWORD_CHANGED',
      ],
      required: true,
    },
    ipAddress: {
      type: String,
      default: '',
    },
    userAgent: {
      type: String,
      default: '',
    },
    details: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

securityLogSchema.index({ email: 1, eventType: 1, createdAt: -1 });

module.exports = mongoose.model('SecurityLog', securityLogSchema);
