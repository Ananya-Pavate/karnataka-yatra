// ==============================================================================
// Rate Limiting Middleware
// Protects authentication endpoints against brute-force attacks and
// limits general API abuse.
// ==============================================================================
const rateLimit = require('express-rate-limit');
const env = require('../config/env');

// Strict rate limit for login & registration endpoints by IP
const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: env.nodeEnv === 'test' ? 1000 : 30, // Limit each IP to 30 auth requests per 15 minutes
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many authentication attempts from this IP. Please try again in 15 minutes.',
  },
});

// General API rate limiter
const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 400,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many requests. Please slow down and try again shortly.',
  },
});

module.exports = {
  authRateLimiter,
  apiRateLimiter,
};
