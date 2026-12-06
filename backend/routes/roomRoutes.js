// ==============================================================================
// Room & Availability Calendar Routes
// ==============================================================================
const express = require('express');
const { body, param } = require('express-validator');
const validateRequest = require('../middleware/validate');
const { protect } = require('../middleware/auth');
const { authorize, requireApprovedOwner } = require('../middleware/roles');
const { ROLES } = require('../config/constants');
const roomController = require('../controllers/roomController');

const router = express.Router();

// Public availability & calendar inspection
router.get('/:id/availability', [param('id').isMongoId()], validateRequest, roomController.checkAvailability);
router.get('/:id/calendar', [param('id').isMongoId()], validateRequest, roomController.getCalendar);

// Owner & Admin inventory management
router.post(
  '/',
  protect,
  authorize(ROLES.RESORT_OWNER, ROLES.ADMIN),
  requireApprovedOwner,
  [
    body('resort').isMongoId().withMessage('Valid resort ID is required'),
    body('name').trim().notEmpty().withMessage('Room name is required'),
    body('pricePerNight').isFloat({ min: 500 }).withMessage('Price per night must be >= ₹500'),
    body('totalUnits').isInt({ min: 1 }).withMessage('Total units must be >= 1'),
    body('maxGuests').isInt({ min: 1, max: 12 }).withMessage('Max guests must be 1–12'),
  ],
  validateRequest,
  roomController.createRoom
);

router.patch(
  '/:id',
  protect,
  authorize(ROLES.RESORT_OWNER, ROLES.ADMIN),
  requireApprovedOwner,
  [param('id').isMongoId().withMessage('Invalid room ID')],
  validateRequest,
  roomController.updateRoom
);

router.post(
  '/:id/block-dates',
  protect,
  authorize(ROLES.RESORT_OWNER, ROLES.ADMIN),
  requireApprovedOwner,
  [
    param('id').isMongoId().withMessage('Invalid room ID'),
    body('dates').isArray({ min: 1 }).withMessage('dates array is required'),
  ],
  validateRequest,
  roomController.blockDates
);

router.delete(
  '/:id/block-dates/:blockId',
  protect,
  authorize(ROLES.RESORT_OWNER, ROLES.ADMIN),
  requireApprovedOwner,
  [param('id').isMongoId(), param('blockId').isMongoId()],
  validateRequest,
  roomController.unblockDate
);

module.exports = router;
