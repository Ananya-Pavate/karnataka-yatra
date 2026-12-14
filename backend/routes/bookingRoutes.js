// ==============================================================================
// Booking Routes
// ==============================================================================
const express = require('express');
const { body, param } = require('express-validator');
const validateRequest = require('../middleware/validate');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roles');
const { ROLES, PAYMENT_METHODS, BOOKING_STATUS } = require('../config/constants');
const bookingController = require('../controllers/bookingController');

const router = express.Router();

router.post(
  '/',
  protect,
  [
    body('resortId').isMongoId().withMessage('Valid resortId is required'),
    body('roomId').isMongoId().withMessage('Valid roomId is required'),
    body('checkInDate').isISO8601().withMessage('Valid checkInDate is required'),
    body('checkOutDate').isISO8601().withMessage('Valid checkOutDate is required'),
    body('roomsBooked').optional().isInt({ min: 1, max: 10 }),
    body('guestsCount').optional().isInt({ min: 1, max: 40 }),
    body('paymentMethod')
      .optional()
      .isIn(PAYMENT_METHODS)
      .withMessage('Invalid paymentMethod'),
  ],
  validateRequest,
  bookingController.createBooking
);

router.post(
  '/request',
  protect,
  [
    body('resortId').isMongoId().withMessage('Valid resortId is required'),
    body('checkInDate').isISO8601().withMessage('Valid checkInDate is required'),
    body('checkOutDate').isISO8601().withMessage('Valid checkOutDate is required'),
    body('roomsBooked').optional().isInt({ min: 1, max: 10 }),
    body('guestsCount').optional().isInt({ min: 1, max: 40 }),
  ],
  validateRequest,
  bookingController.createBookingRequest
);

router.get('/my', protect, bookingController.getMyBookings);

router.get(
  '/owner',
  protect,
  authorize(ROLES.RESORT_OWNER, ROLES.ADMIN),
  bookingController.getOwnerBookings
);

router.get(
  '/:id/invoice',
  protect,
  [param('id').isMongoId().withMessage('Invalid booking ID')],
  validateRequest,
  bookingController.downloadBookingInvoice
);

router.get(
  '/:id',
  protect,
  [param('id').isMongoId().withMessage('Invalid booking ID')],
  validateRequest,
  bookingController.getBookingById
);

router.post(
  '/:id/cancel',
  protect,
  [param('id').isMongoId().withMessage('Invalid booking ID')],
  validateRequest,
  bookingController.cancelBooking
);

router.patch(
  '/:id/status',
  protect,
  authorize(ROLES.RESORT_OWNER, ROLES.ADMIN),
  [
    param('id').isMongoId().withMessage('Invalid booking ID'),
    body('status')
      .isIn([BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.COMPLETED])
      .withMessage('Status must be confirmed or completed'),
  ],
  validateRequest,
  bookingController.updateBookingStatus
);

module.exports = router;
