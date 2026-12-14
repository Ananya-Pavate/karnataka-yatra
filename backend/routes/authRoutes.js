// ==============================================================================
// Authentication & Account Routes
// Input sanitization, express-validator rules, IP rate limiting, JWT + httpOnly
// refresh cookies, forgot/reset password, and RBAC.
// ==============================================================================
const express = require('express');
const { body, param } = require('express-validator');
const validateRequest = require('../middleware/validate');
const { protect, optionalAuth } = require('../middleware/auth');
const { authorize } = require('../middleware/roles');
const { authRateLimiter } = require('../middleware/rateLimiter');
const { ROLES, OWNER_APPROVAL_STATUS, KARNATAKA_DISTRICTS } = require('../config/constants');
const { validateEmailAddress } = require('../utils/emailValidator');
const authController = require('../controllers/authController');

const router = express.Router();

const emailChain = (rejectDisposable = false) =>
  body('email')
    .trim()
    .toLowerCase()
    .custom((val) => {
      const check = validateEmailAddress(val, { rejectDisposable });
      if (!check.valid) throw new Error(check.message);
      return true;
    });

const signupValidation = [
  body('name')
    .trim()
    .escape()
    .isLength({ min: 2, max: 80 })
    .withMessage('Full name must be 2–80 characters')
    .matches(/[A-Za-z\u0C80-\u0CFF]/)
    .withMessage('Full name must contain letters'),
  emailChain(true),
  body('phone')
    .trim()
    .matches(/^[6-9]\d{9}$/)
    .withMessage('Enter a valid 10-digit Indian mobile number starting with 6–9'),
  body('password')
    .isLength({ min: 8, max: 64 })
    .withMessage('Password must be 8–64 characters'),
  body('confirmPassword').notEmpty().withMessage('Please confirm your password'),
  body('acceptTerms')
    .custom((v) => v === true || v === 'true')
    .withMessage('You must accept the Terms and Privacy Policy'),
];

const ownerSignupValidation = [
  ...signupValidation,
  body('businessName')
    .optional({ checkFalsy: true })
    .trim()
    .escape()
    .isLength({ min: 2, max: 120 }),
  body('district')
    .optional({ checkFalsy: true })
    .isIn(KARNATAKA_DISTRICTS)
    .withMessage('District must be a valid Karnataka district'),
];

// Public Auth Endpoints (IP Rate-Limited)
router.post('/register', authRateLimiter, signupValidation, validateRequest, authController.registerCustomer);
router.post('/signup', authRateLimiter, signupValidation, validateRequest, authController.registerCustomer);
router.post('/register-owner', authRateLimiter, ownerSignupValidation, validateRequest, authController.registerResortOwner);

router.post(
  '/login',
  authRateLimiter,
  [
    emailChain(false),
    body('password').notEmpty().withMessage('Password is required'),
  ],
  validateRequest,
  authController.login
);

router.post('/refresh', authController.refreshSession);
router.post('/logout', optionalAuth, authController.logout);

router.post(
  '/forgot-password',
  authRateLimiter,
  [emailChain(false)],
  validateRequest,
  authController.forgotPassword
);

router.post(
  '/reset-password',
  authRateLimiter,
  [
    body('token').trim().notEmpty().withMessage('Reset token is required'),
    body('newPassword').isLength({ min: 8, max: 64 }).withMessage('Password must be 8–64 characters'),
    body('confirmPassword').notEmpty().withMessage('Confirm password is required'),
  ],
  validateRequest,
  authController.resetPassword
);

// Authenticated User Endpoints
router.get('/me', protect, authController.getMe);

router.patch(
  '/me',
  protect,
  [
    body('name').optional().trim().escape().isLength({ min: 2, max: 80 }),
    body('phone').optional().trim().matches(/^[6-9]\d{9}$/),
  ],
  validateRequest,
  authController.updateProfile
);

router.patch(
  '/change-password',
  protect,
  [
    body('currentPassword').notEmpty().withMessage('Current password is required'),
    body('newPassword').isLength({ min: 8, max: 64 }).withMessage('New password must be 8–64 characters'),
    body('confirmPassword').notEmpty().withMessage('Confirm password is required'),
  ],
  validateRequest,
  authController.changePassword
);

router.post(
  '/wishlist/toggle',
  protect,
  [
    body('type').isIn(['destination', 'resort']).withMessage('Type must be destination or resort'),
    body('itemId').isMongoId().withMessage('Valid item ID is required'),
  ],
  validateRequest,
  authController.toggleWishlist
);

// Admin-only owner verification endpoint
router.patch(
  '/owners/:id/approval',
  protect,
  authorize(ROLES.ADMIN),
  [
    param('id').isMongoId().withMessage('Invalid owner ID'),
    body('status')
      .isIn([OWNER_APPROVAL_STATUS.APPROVED, OWNER_APPROVAL_STATUS.REJECTED])
      .withMessage('Status must be approved or rejected'),
  ],
  validateRequest,
  authController.reviewOwnerRegistration
);

module.exports = router;
