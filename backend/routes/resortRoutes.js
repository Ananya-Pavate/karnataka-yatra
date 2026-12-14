// ==============================================================================
// Resort Routes
// ==============================================================================
const express = require('express');
const { body, param } = require('express-validator');
const validateRequest = require('../middleware/validate');
const { protect, optionalAuth } = require('../middleware/auth');
const { authorize, requireApprovedOwner } = require('../middleware/roles');
const { ROLES, RESORT_APPROVAL_STATUS, KARNATAKA_DISTRICTS, KARNATAKA_REGIONS } = require('../config/constants');
const resortController = require('../controllers/resortController');
const { uploadMiddleware } = require('../services/cloudinaryUploadService');

const router = express.Router();

// Public routes
router.get('/', resortController.listResorts);

// Owner routes (must come before /:slugOrId)
router.get('/owner/my-resorts',
  protect,
  authorize(ROLES.RESORT_OWNER, ROLES.ADMIN),
  resortController.getMyResorts
);

router.get(
  '/availability/request',
  resortController.getStayRequestAvailability
);

router.get(
  /^\/(.+)\/request-availability$/,
  resortController.getStayRequestAvailability
);

router.get(/^\/(osm:.+)$/, optionalAuth, resortController.getResortDetail);

router.get('/:slugOrId', optionalAuth, resortController.getResortDetail);

router.post(
  '/',
  protect,
  authorize(ROLES.RESORT_OWNER, ROLES.ADMIN),
  requireApprovedOwner,
  [
    body('name').trim().isLength({ min: 3, max: 120 }).withMessage('Resort name is required'),
    body('district').isIn(KARNATAKA_DISTRICTS).withMessage('Valid Karnataka district is required'),
    body('region').isIn(KARNATAKA_REGIONS).withMessage('Valid Karnataka region is required'),
    body('address').trim().notEmpty().withMessage('Address is required'),
    body('latitude').isFloat({ min: 11, max: 19 }).withMessage('Valid Karnataka latitude required'),
    body('longitude').isFloat({ min: 73, max: 79 }).withMessage('Valid Karnataka longitude required'),
    body('shortDescription').trim().notEmpty().withMessage('Short description is required'),
    body('description').trim().notEmpty().withMessage('Description is required'),
    body('contactPhone').trim().notEmpty().withMessage('Contact phone is required'),
  ],
  validateRequest,
  resortController.createResort
);

router.patch(
  '/:id',
  protect,
  authorize(ROLES.RESORT_OWNER, ROLES.ADMIN),
  requireApprovedOwner,
  [param('id').isMongoId().withMessage('Invalid resort ID')],
  validateRequest,
  resortController.updateResort
);

router.delete(
  '/:id',
  protect,
  authorize(ROLES.RESORT_OWNER, ROLES.ADMIN),
  requireApprovedOwner,
  [param('id').isMongoId().withMessage('Invalid resort ID')],
  validateRequest,
  resortController.deleteResort
);

router.patch(
  '/:id/approval',
  protect,
  authorize(ROLES.ADMIN),
  [
    param('id').isMongoId().withMessage('Invalid resort ID'),
    body('status')
      .isIn([RESORT_APPROVAL_STATUS.APPROVED, RESORT_APPROVAL_STATUS.REJECTED])
      .withMessage('Status must be approved or rejected'),
  ],
  validateRequest,
  resortController.reviewResortApproval
);

router.post(
  '/:id/claim',
  protect,
  authorize(ROLES.RESORT_OWNER),
  requireApprovedOwner,
  [param('id').isMongoId().withMessage('Invalid resort ID')],
  validateRequest,
  resortController.claimResort
);

router.patch(
  '/:id/claim-approval',
  protect,
  authorize(ROLES.ADMIN),
  [
    param('id').isMongoId().withMessage('Invalid resort ID'),
    body('status')
      .isIn([RESORT_APPROVAL_STATUS.APPROVED, RESORT_APPROVAL_STATUS.REJECTED])
      .withMessage('Status must be approved or rejected'),
  ],
  validateRequest,
  resortController.reviewClaimApproval
);

router.post(
  '/:id/photos',
  protect,
  authorize(ROLES.RESORT_OWNER, ROLES.ADMIN),
  [param('id').isMongoId().withMessage('Invalid resort ID')],
  validateRequest,
  uploadMiddleware.array('photos', 10),
  resortController.uploadResortPhotos
);

router.post(
  '/:id/verify-listing',
  protect,
  authorize(ROLES.ADMIN),
  [
    param('id').isMongoId().withMessage('Invalid resort ID'),
    body('pricePerNight').isFloat({ min: 500 }).withMessage('Verified price must be >= ₹500'),
  ],
  validateRequest,
  resortController.verifyAndEnableListing
);

module.exports = router;
