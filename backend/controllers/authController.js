// ==============================================================================
// Authentication & Security Controller
// Implements strict password policy, Terms acceptance, admin-signup blocking,
// generic login errors, 5-attempt 15-min account lockout, short-lived access
// JWT + httpOnly refresh cookie, single-use 15-min hashed password reset
// tokens, session revocation, & SecurityLog.
// ==============================================================================
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { ROLES, OWNER_APPROVAL_STATUS, RESORT_APPROVAL_STATUS } = require('../config/constants');
const User = require('../models/User');
const Resort = require('../models/Resort');
const SecurityLog = require('../models/SecurityLog');
const { AppError } = require('../middleware/errorHandler');
const { evaluatePasswordPolicy } = require('../utils/passwordPolicy');
const { sendEmail } = require('../services/emailService');
const notificationService = require('../services/notificationService');

const REFRESH_COOKIE_NAME = 'ky_refresh_token';
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;

const sha256 = (value) => crypto.createHash('sha256').update(String(value)).digest('hex');

const signAccessToken = (user) =>
  jwt.sign(
    { id: user._id, role: user.role, tokenVersion: user.tokenVersion || 0 },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );

const signRefreshToken = (user) =>
  jwt.sign(
    { id: user._id, tokenVersion: user.tokenVersion || 0, type: 'refresh' },
    env.jwtRefreshSecret,
    { expiresIn: env.jwtRefreshExpiresIn }
  );

const setRefreshCookie = (res, refreshToken) => {
  const isProd = env.nodeEnv === 'production';
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
};

const clearRefreshCookie = (res) => {
  const isProd = env.nodeEnv === 'production';
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/',
  });
};

const logSecurityEvent = async (req, { user, email, eventType, details = '' }) => {
  try {
    await SecurityLog.create({
      user: user?._id || user,
      email: email || user?.email || '',
      eventType,
      ipAddress: req.ip || req.headers['x-forwarded-for'] || '',
      userAgent: req.headers['user-agent'] || '',
      details,
    });
  } catch (err) {
    console.error('[SecurityLog] Failed to persist event:', err.message);
  }
};

const sanitizeUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  phone: user.phone,
  role: user.role,
  avatar: user.avatar,
  isActive: user.isActive,
  ownerProfile: user.role === ROLES.RESORT_OWNER ? user.ownerProfile : undefined,
  wishlistDestinations: user.wishlistDestinations || [],
  wishlistResorts: user.wishlistResorts || [],
  notificationPreferences: user.notificationPreferences,
  createdAt: user.createdAt,
});

/**
 * Shared signup logic for Customer and Resort Owner (blocks Admin signup unconditionally).
 */
const handleSignup = async (req, res, next, forcedRole = null) => {
  try {
    const requestedRole = forcedRole || req.body.role || ROLES.CUSTOMER;

    // Never allow admin account creation via public signup
    if (requestedRole === ROLES.ADMIN) {
      await logSecurityEvent(req, {
        email: req.body.email,
        eventType: 'ADMIN_SIGNUP_BLOCKED',
        details: 'Attempted admin signup via public registration endpoint',
      });
      return next(new AppError('Admin accounts cannot be created via signup.', 403));
    }

    if (![ROLES.CUSTOMER, ROLES.RESORT_OWNER].includes(requestedRole)) {
      return next(new AppError('Role must be Customer or Resort Owner.', 400));
    }

    if (req.body.acceptTerms !== true && req.body.acceptTerms !== 'true') {
      return next(new AppError('You must accept the Terms and Privacy Policy to sign up.', 400));
    }

    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const phone = String(req.body.phone || '').trim();
    const password = String(req.body.password || '');
    const confirmPassword = String(req.body.confirmPassword || '');

    if (name.length < 2 || !/[A-Za-z\u0C80-\u0CFF]{2,}/.test(name)) {
      return next(new AppError('Please enter a valid full name (at least 2 letters).', 400));
    }

    if (password !== confirmPassword) {
      return next(new AppError('Password and confirm password do not match.', 400));
    }

    const policy = evaluatePasswordPolicy(password, { name, email });
    if (!policy.valid) {
      return next(new AppError(policy.errors[0], 400));
    }

    const existing = await User.findOne({ email });
    if (existing) {
      return next(new AppError('You are already registered. Please log in.', 409));
    }

    const userPayload = {
      name,
      email,
      phone,
      password,
      role: requestedRole,
      acceptedTermsAt: new Date(),
    };

    if (requestedRole === ROLES.RESORT_OWNER) {
      userPayload.ownerProfile = {
        businessName: String(req.body.businessName || `${name} Hospitality`).trim(),
        gstNumber: String(req.body.gstNumber || '').trim().toUpperCase(),
        district: String(req.body.district || '').trim(),
        address: String(req.body.address || '').trim(),
        approvalStatus: OWNER_APPROVAL_STATUS.PENDING,
      };
    }

    const user = await User.create(userPayload);

    if (requestedRole === ROLES.RESORT_OWNER) {
      await notificationService.notifyOwnerRegistered(user);
    }

    const accessToken = signAccessToken(user);
    const refreshToken = signRefreshToken(user);
    user.refreshTokenHash = sha256(refreshToken);
    await user.save({ validateBeforeSave: false });
    setRefreshCookie(res, refreshToken);

    await logSecurityEvent(req, {
      user,
      email,
      eventType: 'SIGNUP_SUCCESS',
      details: `Role: ${requestedRole}`,
    });

    res.status(201).json({
      success: true,
      message:
        requestedRole === ROLES.RESORT_OWNER
          ? 'Resort owner account created! Your registration is waiting for admin approval.'
          : 'Account created! Welcome to One State Many Worlds.',
      token: accessToken,
      user: sanitizeUser(user),
    });
  } catch (error) {
    next(error);
  }
};

const registerCustomer = (req, res, next) => handleSignup(req, res, next);
const registerResortOwner = (req, res, next) => handleSignup(req, res, next, ROLES.RESORT_OWNER);

/**
 * POST /api/auth/login
 * Generic error "Invalid email or password", 5 failed attempts -> 15 min lockout,
 * short-lived access token + httpOnly refresh cookie, and pending owner status notice.
 */
const login = async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    const user = await User.findOne({ email }).select('+password +refreshTokenHash');
    if (!user) {
      await logSecurityEvent(req, { email, eventType: 'LOGIN_FAILED', details: 'Unknown email' });
      return next(new AppError('Invalid email or password', 401));
    }

    // Check active 15-minute lockout
    if (user.lockUntil && user.lockUntil > new Date()) {
      const minsLeft = Math.ceil((user.lockUntil.getTime() - Date.now()) / 60000);
      await logSecurityEvent(req, {
        user,
        email,
        eventType: 'LOGIN_LOCKOUT',
        details: `Attempt during lockout (${minsLeft}m left)`,
      });
      return next(
        new AppError(
          `Account temporarily locked due to too many failed login attempts. Try again in ${minsLeft} minute(s).`,
          423
        )
      );
    }

    if (!user.isActive) {
      return next(new AppError('Your account has been deactivated. Contact support.', 403));
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;

      if (user.failedLoginAttempts >= MAX_FAILED_ATTEMPTS) {
        user.lockUntil = new Date(Date.now() + LOCK_DURATION_MS);
        await user.save({ validateBeforeSave: false });
        await logSecurityEvent(req, {
          user,
          email,
          eventType: 'LOGIN_LOCKOUT',
          details: '5 consecutive failed login attempts; locked for 15 minutes',
        });
        return next(
          new AppError(
            'Account temporarily locked for 15 minutes after 5 failed login attempts.',
            423
          )
        );
      }

      await user.save({ validateBeforeSave: false });
      await logSecurityEvent(req, {
        user,
        email,
        eventType: 'LOGIN_FAILED',
        details: `Attempt ${user.failedLoginAttempts} of ${MAX_FAILED_ATTEMPTS}`,
      });
      return next(new AppError('Invalid email or password', 401));
    }

    // Reset lockout counters on successful login
    user.failedLoginAttempts = 0;
    user.lockUntil = undefined;
    user.lastLoginAt = new Date();

    const accessToken = signAccessToken(user);
    const refreshToken = signRefreshToken(user);
    user.refreshTokenHash = sha256(refreshToken);
    await user.save({ validateBeforeSave: false });

    setRefreshCookie(res, refreshToken);
    await logSecurityEvent(req, { user, email, eventType: 'LOGIN_SUCCESS' });

    // Check if resort owner account or any owned resort is pending admin approval
    let pendingApprovalNotice = '';
    if (user.role === ROLES.RESORT_OWNER) {
      if (user.ownerProfile?.approvalStatus !== OWNER_APPROVAL_STATUS.APPROVED) {
        pendingApprovalNotice = 'Your resort owner account is pending approval by an admin.';
      } else {
        const pendingResortsCount = await Resort.countDocuments({
          owner: user._id,
          approvalStatus: RESORT_APPROVAL_STATUS.PENDING,
        });
        if (pendingResortsCount > 0) {
          pendingApprovalNotice = `You have ${pendingResortsCount} resort(s) pending admin approval.`;
        }
      }
    }

    res.status(200).json({
      success: true,
      message: pendingApprovalNotice || 'Logged in successfully.',
      pendingApprovalNotice,
      token: accessToken,
      user: sanitizeUser(user),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/refresh
 * Rotates refresh token cookie and returns a fresh short-lived access JWT.
 */
const refreshSession = async (req, res, next) => {
  try {
    const incomingToken = req.cookies?.[REFRESH_COOKIE_NAME];
    if (!incomingToken) {
      return next(new AppError('No refresh token provided.', 401));
    }

    let decoded;
    try {
      decoded = jwt.verify(incomingToken, env.jwtRefreshSecret);
    } catch {
      clearRefreshCookie(res);
      return next(new AppError('Invalid or expired refresh token.', 401));
    }

    const user = await User.findById(decoded.id).select('+refreshTokenHash');
    if (
      !user ||
      !user.isActive ||
      user.refreshTokenHash !== sha256(incomingToken) ||
      (user.tokenVersion || 0) !== (decoded.tokenVersion || 0)
    ) {
      clearRefreshCookie(res);
      return next(new AppError('Session is no longer valid. Please sign in again.', 401));
    }

    const newAccessToken = signAccessToken(user);
    const newRefreshToken = signRefreshToken(user);
    user.refreshTokenHash = sha256(newRefreshToken);
    await user.save({ validateBeforeSave: false });
    setRefreshCookie(res, newRefreshToken);

    res.status(200).json({
      success: true,
      token: newAccessToken,
      user: sanitizeUser(user),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/logout
 * Ends the session on both client cookie and server tokenVersion/refreshTokenHash.
 */
const logout = async (req, res, next) => {
  try {
    if (req.user?._id) {
      await User.findByIdAndUpdate(req.user._id, {
        $inc: { tokenVersion: 1 },
        $unset: { refreshTokenHash: 1 },
      });
      await logSecurityEvent(req, {
        user: req.user._id,
        email: req.user.email,
        eventType: 'LOGOUT',
      });
    } else if (req.cookies?.[REFRESH_COOKIE_NAME]) {
      try {
        const decoded = jwt.verify(req.cookies[REFRESH_COOKIE_NAME], env.jwtRefreshSecret);
        await User.findByIdAndUpdate(decoded.id, {
          $inc: { tokenVersion: 1 },
          $unset: { refreshTokenHash: 1 },
        });
      } catch {
        // Ignore expired cookie
      }
    }

    clearRefreshCookie(res);
    res.status(200).json({ success: true, message: 'Logged out successfully.' });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/forgot-password
 * Always responds with the identical generic message. Stores sha256-hashed single-use
 * 15-minute reset token.
 */
const forgotPassword = async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const user = await User.findOne({ email });

    if (user && user.isActive) {
      const rawResetToken = crypto.randomBytes(32).toString('hex');
      user.passwordResetTokenHash = sha256(rawResetToken);
      user.passwordResetExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
      await user.save({ validateBeforeSave: false });

      const resetUrl = `${env.clientUrl}/reset-password?token=${rawResetToken}`;
      if (env.nodeEnv !== 'test') {
        console.log(`[PasswordReset:Dev] ${email} | Link: ${resetUrl}`);
      }

      await sendEmail({
        to: email,
        subject: 'One State Many Worlds — Password Reset (expires in 15 minutes)',
        html: `<p>Click below to reset your password (single-use, valid for 15 minutes):</p><p><a href="${resetUrl}">${resetUrl}</a></p>`,
        text: `Reset your password within 15 minutes: ${resetUrl}`,
      });

      await logSecurityEvent(req, { user, email, eventType: 'PASSWORD_RESET_REQUESTED' });
    }

    res.status(200).json({
      success: true,
      message: 'If this email exists, a reset link has been sent',
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/reset-password
 * Validates hashed single-use token + 15-min expiry, enforces full password policy,
 * revokes all active sessions (increments tokenVersion), and clears refresh cookie.
 */
const resetPassword = async (req, res, next) => {
  try {
    const token = String(req.body.token || '').trim();
    const newPassword = String(req.body.newPassword || '');
    const confirmPassword = String(req.body.confirmPassword || '');

    if (!token) {
      return next(new AppError('Invalid or expired password reset token.', 400));
    }

    if (newPassword !== confirmPassword) {
      return next(new AppError('Passwords do not match.', 400));
    }

    const user = await User.findOne({
      passwordResetTokenHash: sha256(token),
      passwordResetExpiresAt: { $gt: new Date() },
    }).select('+passwordResetTokenHash');

    if (!user) {
      return next(new AppError('Invalid or expired password reset token.', 400));
    }

    const policy = evaluatePasswordPolicy(newPassword, { name: user.name, email: user.email });
    if (!policy.valid) {
      return next(new AppError(policy.errors[0], 400));
    }

    user.password = newPassword;
    user.passwordResetTokenHash = undefined;
    user.passwordResetExpiresAt = undefined;
    user.failedLoginAttempts = 0;
    user.lockUntil = undefined;
    // Log out all other sessions
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    user.refreshTokenHash = undefined;
    await user.save();

    clearRefreshCookie(res);
    await logSecurityEvent(req, { user, email: user.email, eventType: 'PASSWORD_RESET_COMPLETED' });

    res.status(200).json({
      success: true,
      message: 'Password reset successful. All other sessions have been logged out. Please sign in.',
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/auth/change-password
 * Requires current password, enforces full password policy, revokes prior sessions,
 * and issues a fresh session for the current user.
 */
const changePassword = async (req, res, next) => {
  try {
    const currentPassword = String(req.body.currentPassword || '');
    const newPassword = String(req.body.newPassword || '');
    const confirmPassword = String(req.body.confirmPassword || '');

    if (newPassword !== confirmPassword) {
      return next(new AppError('New password and confirm password do not match.', 400));
    }

    const user = await User.findById(req.user._id).select('+password');
    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return next(new AppError('Current password is incorrect.', 400));
    }

    const policy = evaluatePasswordPolicy(newPassword, { name: user.name, email: user.email });
    if (!policy.valid) {
      return next(new AppError(policy.errors[0], 400));
    }

    user.password = newPassword;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    const accessToken = signAccessToken(user);
    const refreshToken = signRefreshToken(user);
    user.refreshTokenHash = sha256(refreshToken);
    await user.save();

    setRefreshCookie(res, refreshToken);
    await logSecurityEvent(req, { user, email: user.email, eventType: 'PASSWORD_CHANGED' });

    res.status(200).json({
      success: true,
      message: 'Password updated successfully.',
      token: accessToken,
    });
  } catch (error) {
    next(error);
  }
};

const getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id)
      .populate('wishlistDestinations', 'name name_kn slug district region image category')
      .populate('wishlistResorts', 'name slug district region startingPricePerNight images averageRating');

    res.status(200).json({
      success: true,
      user: sanitizeUser(user),
    });
  } catch (error) {
    next(error);
  }
};

const updateProfile = async (req, res, next) => {
  try {
    const allowedUpdates = {};
    if (req.body.name) allowedUpdates.name = String(req.body.name).trim();
    if (req.body.phone) allowedUpdates.phone = String(req.body.phone).trim();
    if (typeof req.body.avatar === 'string') allowedUpdates.avatar = req.body.avatar.trim();
    if (req.body.notificationPreferences) {
      allowedUpdates.notificationPreferences = req.body.notificationPreferences;
    }

    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { $set: allowedUpdates },
      { new: true, runValidators: true }
    );

    res.status(200).json({
      success: true,
      message: 'Profile updated successfully.',
      user: sanitizeUser(updatedUser),
    });
  } catch (error) {
    next(error);
  }
};

const toggleWishlist = async (req, res, next) => {
  try {
    const { type, itemId } = req.body;
    const field = type === 'resort' ? 'wishlistResorts' : 'wishlistDestinations';

    const user = await User.findById(req.user._id);
    const exists = user[field].some((id) => id.toString() === itemId);

    if (exists) {
      user[field] = user[field].filter((id) => id.toString() !== itemId);
    } else {
      user[field].push(itemId);
    }

    await user.save({ validateBeforeSave: false });

    res.status(200).json({
      success: true,
      added: !exists,
      wishlistDestinations: user.wishlistDestinations,
      wishlistResorts: user.wishlistResorts,
    });
  } catch (error) {
    next(error);
  }
};

const reviewOwnerRegistration = async (req, res, next) => {
  try {
    const { status, rejectionReason } = req.body;
    const owner = await User.findOne({ _id: req.params.id, role: ROLES.RESORT_OWNER });

    if (!owner) {
      return next(new AppError('Resort owner account not found.', 404));
    }

    owner.ownerProfile.approvalStatus = status;
    owner.ownerProfile.rejectionReason =
      status === OWNER_APPROVAL_STATUS.REJECTED ? rejectionReason || 'Does not meet verification criteria' : '';
    owner.ownerProfile.reviewedBy = req.user._id;
    owner.ownerProfile.reviewedAt = new Date();

    await owner.save({ validateBeforeSave: false });

    await notificationService.notifyOwnerReviewed(owner, status);

    res.status(200).json({
      success: true,
      message: `Resort owner ${status} successfully.`,
      user: sanitizeUser(owner),
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  registerCustomer,
  registerResortOwner,
  login,
  refreshSession,
  logout,
  forgotPassword,
  resetPassword,
  getMe,
  updateProfile,
  changePassword,
  toggleWishlist,
  reviewOwnerRegistration,
};
