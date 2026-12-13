// ==============================================================================
// Environment Configuration Loader
// Centralizes all environment variables and validates required startup settings.
// ==============================================================================
const path = require('path');
const dotenv = require('dotenv');

// Load .env from backend/.env first, falling back to project root .env if present
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const PLACEHOLDER_PATTERNS = [
  /replace_with/i,
  /^your_/i,
  /your_key_id/i,
  /your_razorpay/i,
  /changeme/i,
  /change-this/i,
  /^dev-only-change-this/i,
  /<password>/i,
  /<username>/i,
  /<cluster>/i,
];

const isPlaceholderValue = (val) => {
  const s = String(val || '').trim();
  if (!s) return true;
  return PLACEHOLDER_PATTERNS.some((re) => re.test(s));
};

const validateStartupEnv = () => {
  const requiredKeys = [
    'JWT_SECRET',
    'MONGODB_URI',
    'ADMIN_EMAIL',
    'ADMIN_PASSWORD',
    'CLIENT_URL',
  ];

  const problems = [];
  for (const key of requiredKeys) {
    const raw = process.env[key];
    if (!raw || !String(raw).trim()) {
      problems.push(`${key} is missing`);
    } else if (isPlaceholderValue(raw)) {
      problems.push(`${key} is still set to a placeholder value`);
    }
  }

  if (
    (process.env.NODE_ENV || 'development') === 'production' &&
    process.env.JWT_SECRET &&
    !isPlaceholderValue(process.env.JWT_SECRET) &&
    String(process.env.JWT_SECRET).trim().length < 32
  ) {
    problems.push('JWT_SECRET must be at least 32 characters in production');
  }

  if (problems.length > 0) {
    throw new Error(
      `Startup configuration error — fix environment variables before starting server: ${problems.join('; ')}.`
    );
  }
};

const env = {
  get nodeEnv() {
    return process.env.NODE_ENV || 'development';
  },
  get port() {
    return parseInt(process.env.PORT, 10) || 5001;
  },
  get clientUrl() {
    return (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/+$/, '');
  },

  // Database
  get mongoUri() {
    return process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/karnataka_yatra';
  },

  // JWT (Short-lived access token + httpOnly refresh token cookie)
  get jwtSecret() {
    return process.env.JWT_SECRET || 'dev-only-change-this-in-production-karnataka-yatra';
  },
  jwtExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
  get jwtRefreshSecret() {
    return (
      process.env.JWT_REFRESH_SECRET ||
      `${process.env.JWT_SECRET || 'dev-only-change-this-in-production'}_refresh`
    );
  },
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',

  // Razorpay
  get razorpayKeyId() {
    return process.env.RAZORPAY_KEY_ID || '';
  },
  get razorpayKeySecret() {
    return process.env.RAZORPAY_KEY_SECRET || '';
  },
  get razorpayWebhookSecret() {
    return process.env.RAZORPAY_WEBHOOK_SECRET || '';
  },

  // Manual QR UPI payments (defaults true outside production; in production requires MANUAL_PAYMENTS=true)
  get manualPayments() {
    const nodeEnv = process.env.NODE_ENV || 'development';
    if (nodeEnv === 'production') {
      return process.env.MANUAL_PAYMENTS === 'true';
    }
    return process.env.MANUAL_PAYMENTS !== 'false';
  },
  get paymentDisplayAmount() {
    const parsed = Number(process.env.PAYMENT_DISPLAY_AMOUNT);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  },

  // Demo sample data toggle for production seed
  get allowSampleData() {
    return process.env.ALLOW_SAMPLE_DATA === 'true';
  },

  // Email / Notification settings
  emailProvider: process.env.EMAIL_PROVIDER || 'nodemailer',
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: parseInt(process.env.SMTP_PORT, 10) || 587,
  smtpSecure: process.env.SMTP_SECURE === 'true',
  smtpUser: process.env.SMTP_USER || '',
  smtpPass: process.env.SMTP_PASS || '',
  emailFrom: process.env.EMAIL_FROM || 'One State Many Worlds <noreply@karnatakayatra.in>',
  adminNotificationEmail: process.env.ADMIN_NOTIFICATION_EMAIL || 'admin@karnatakayatra.in',
  resendApiKey: process.env.RESEND_API_KEY || '',

  // Future SMS / WhatsApp providers (MSG91 / Twilio)
  smsProvider: process.env.SMS_PROVIDER || 'none',
  msg91AuthKey: process.env.MSG91_AUTH_KEY || '',
  msg91TemplateId: process.env.MSG91_TEMPLATE_ID || '',
  twilioAccountSid: process.env.TWILIO_ACCOUNT_SID || '',
  twilioAuthToken: process.env.TWILIO_AUTH_TOKEN || '',
  twilioWhatsappFrom: process.env.TWILIO_WHATSAPP_FROM || '',

  // Seed Credentials
  get adminEmail() {
    return process.env.ADMIN_EMAIL || '';
  },
  get adminPassword() {
    return process.env.ADMIN_PASSWORD || '';
  },
  get ownerEmail() {
    return process.env.OWNER_EMAIL || '';
  },
  get ownerPassword() {
    return process.env.OWNER_PASSWORD || '';
  },
  get customerEmail() {
    return process.env.CUSTOMER_EMAIL || '';
  },
  get customerPassword() {
    return process.env.CUSTOMER_PASSWORD || '';
  },

  // Platform defaults
  defaultCommissionPercent: parseFloat(process.env.DEFAULT_COMMISSION_PERCENT) || 12,
  pendingBookingTimeoutMinutes: parseInt(process.env.PENDING_BOOKING_TIMEOUT_MINUTES, 10) || 15,
  get pendingApprovalHours() {
    const parsed = parseFloat(process.env.PENDING_APPROVAL_HOURS);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 48;
  },

  isPlaceholderValue,
  validateStartupEnv,
};

module.exports = env;
