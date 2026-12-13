// ==============================================================================
// Razorpay Payment Verification, Webhook & Admin Refund Routes
// ==============================================================================
const express = require('express');
const { body, param } = require('express-validator');
const validateRequest = require('../middleware/validate');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roles');
const { ROLES } = require('../config/constants');
const paymentController = require('../controllers/paymentController');

const router = express.Router();

// Public payment capabilities
router.get('/config', paymentController.getPaymentConfig);

const manualBookingValidators = [
  body('resortId').isMongoId().withMessage('Valid resortId is required'),
  body('roomId').isMongoId().withMessage('Valid roomId is required'),
  body('checkInDate').isISO8601().withMessage('Valid checkInDate is required'),
  body('checkOutDate').isISO8601().withMessage('Valid checkOutDate is required'),
  body('roomsBooked').optional().isInt({ min: 1, max: 10 }),
  body('guestsCount').optional().isInt({ min: 1, max: 40 }),
];

// Submit manual QR UPI booking for admin approval (when MANUAL_PAYMENTS is enabled)
router.post(
  '/manual/submit',
  protect,
  manualBookingValidators,
  validateRequest,
  paymentController.manualConfirmPayment
);

// Alias kept for existing clients
router.post(
  '/manual/confirm',
  protect,
  manualBookingValidators,
  validateRequest,
  paymentController.manualConfirmPayment
);

// Server-side signature verification after Razorpay Checkout
router.post(
  '/verify',
  protect,
  [
    body('bookingId').isMongoId().withMessage('Valid bookingId is required'),
    body('razorpay_order_id').notEmpty().withMessage('razorpay_order_id is required'),
    body('razorpay_payment_id').notEmpty().withMessage('razorpay_payment_id is required'),
    body('razorpay_signature').notEmpty().withMessage('razorpay_signature is required'),
  ],
  validateRequest,
  paymentController.verifyPayment
);

// Public Razorpay Webhook endpoint (verified via X-Razorpay-Signature)
router.post('/webhook', paymentController.handleRazorpayWebhook);

// Admin refund trigger
router.post(
  '/:id/refund',
  protect,
  authorize(ROLES.ADMIN),
  [param('id').isMongoId().withMessage('Invalid payment ID')],
  validateRequest,
  paymentController.processAdminRefund
);

module.exports = router;
