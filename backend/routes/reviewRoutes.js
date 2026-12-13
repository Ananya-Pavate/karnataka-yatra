// ==============================================================================
// Reviews & Ratings Routes
// ==============================================================================
const express = require('express');
const { body, param } = require('express-validator');
const validateRequest = require('../middleware/validate');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roles');
const { ROLES } = require('../config/constants');
const reviewController = require('../controllers/reviewController');

const router = express.Router();

router.get('/', reviewController.listReviews);
router.get('/my-bookings', protect, reviewController.listMyReviewedBookings);
router.get(
  '/owner/my-resort-reviews',
  protect,
  authorize(ROLES.RESORT_OWNER),
  reviewController.listOwnerReviews
);

router.post(
  '/',
  protect,
  authorize(ROLES.CUSTOMER),
  [
    body('targetType').isIn(['resort', 'destination']).withMessage('targetType must be resort or destination'),
    body('bookingId').isMongoId().withMessage('A valid completed bookingId is required'),
    body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be between 1 and 5'),
    body('comment').trim().isLength({ min: 5, max: 1500 }).withMessage('Comment must be 5–1500 characters'),
  ],
  validateRequest,
  reviewController.createReview
);

router.post(
  '/:id/reply',
  protect,
  authorize(ROLES.RESORT_OWNER),
  [param('id').isMongoId()],
  validateRequest,
  reviewController.replyToReview
);

router.post(
  '/:id/report',
  protect,
  authorize(ROLES.CUSTOMER, ROLES.RESORT_OWNER),
  [param('id').isMongoId()],
  validateRequest,
  reviewController.reportReview
);

module.exports = router;
