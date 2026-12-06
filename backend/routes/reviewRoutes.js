// ==============================================================================
// Reviews & Ratings Routes
// ==============================================================================
const express = require('express');
const { body } = require('express-validator');
const validateRequest = require('../middleware/validate');
const { protect } = require('../middleware/auth');
const reviewController = require('../controllers/reviewController');

const router = express.Router();

router.get('/', reviewController.listReviews);

router.post(
  '/',
  protect,
  [
    body('targetType').isIn(['resort', 'destination']).withMessage('targetType must be resort or destination'),
    body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be between 1 and 5'),
    body('comment').trim().isLength({ min: 5, max: 1500 }).withMessage('Comment must be 5–1500 characters'),
  ],
  validateRequest,
  reviewController.createReview
);

module.exports = router;
