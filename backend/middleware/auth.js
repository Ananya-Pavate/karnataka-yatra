// ==============================================================================
// JWT Authentication Middleware
// Verifies Bearer token and attaches the authenticated user to req.user.
// ==============================================================================
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');

/**
 * Protect private routes — requires a valid JWT token in Authorization header.
 */
const protect = async (req, res, next) => {
  try {
    let token = '';
    const authHeader = req.headers.authorization;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1];
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Please log in.',
      });
    }

    const decoded = jwt.verify(token, env.jwtSecret);
    const user = await User.findById(decoded.id).select('-password');

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'User account associated with this token no longer exists.',
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message: 'Your account has been deactivated. Contact support.',
      });
    }

    // Invalidate tokens issued prior to logout or password reset
    if (
      typeof decoded.tokenVersion === 'number' &&
      decoded.tokenVersion !== (user.tokenVersion || 0)
    ) {
      return res.status(401).json({
        success: false,
        message: 'Session has been revoked. Please log in again.',
      });
    }

    req.user = user;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Session expired. Please log in again.',
      });
    }
    return res.status(401).json({
      success: false,
      message: 'Invalid authentication token.',
    });
  }
};

/**
 * Optional authentication — attaches req.user if a valid token is supplied,
 * otherwise proceeds anonymously without failing.
 */
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      const decoded = jwt.verify(token, env.jwtSecret);
      const user = await User.findById(decoded.id).select('-password');
      if (
        user &&
        user.isActive &&
        (typeof decoded.tokenVersion !== 'number' || decoded.tokenVersion === (user.tokenVersion || 0))
      ) {
        req.user = user;
      }
    }
  } catch (_err) {
    // Ignore invalid optional tokens and continue as guest
  }
  next();
};

module.exports = {
  protect,
  optionalAuth,
};
