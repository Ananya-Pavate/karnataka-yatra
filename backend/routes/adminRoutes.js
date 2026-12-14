// ==============================================================================
// Admin Command Center Routes (Strictly protected by JWT + ROLES.ADMIN)
// ==============================================================================
const express = require('express');
const { body, param } = require('express-validator');
const validateRequest = require('../middleware/validate');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roles');
const { ROLES } = require('../config/constants');
const adminController = require('../controllers/adminController');

const router = express.Router();

router.use(protect, authorize(ROLES.ADMIN));

router.get('/analytics', adminController.getAnalytics);
router.get('/users', adminController.listAllUsers);
router.patch('/users/:id/toggle-active', [param('id').isMongoId()], validateRequest, adminController.toggleUserActive);

router.get('/resorts', adminController.listAllResorts);
router.patch('/resorts/:id/toggle-active', [param('id').isMongoId()], validateRequest, adminController.toggleResortActive);
router.post('/resorts/:id/hide', [param('id').isMongoId()], validateRequest, adminController.hideResort);
router.post('/resorts/:id/unhide', [param('id').isMongoId()], validateRequest, adminController.unhideResort);
router.patch('/resorts/:id/verify', [param('id').isMongoId()], validateRequest, adminController.markResortVerified);
router.get('/bookings', adminController.listAllBookings);
router.post('/bookings/:id/approve', [param('id').isMongoId()], validateRequest, adminController.approvePendingBooking);
router.post('/bookings/:id/reject', [param('id').isMongoId()], validateRequest, adminController.rejectPendingBooking);
router.post('/payments/:id/verify', [param('id').isMongoId()], validateRequest, adminController.verifyAdminPayment);
router.get('/payments', adminController.listAllPayments);
router.get('/enquiries', adminController.listEnquiries);
router.patch(
  '/enquiries/:id/status',
  [param('id').isMongoId(), body('status').isIn(['new', 'replied', 'resolved'])],
  validateRequest,
  adminController.updateEnquiryStatus
);

router.get('/settings', adminController.getPlatformSettings);
router.patch(
  '/settings',
  [
    body('commissionPercent').optional().isFloat({ min: 0, max: 50 }),
    body('freeCancellationHours').optional().isInt({ min: 0 }),
    body('partialRefundPercent').optional().isFloat({ min: 0, max: 100 }),
  ],
  validateRequest,
  adminController.updatePlatformSettings
);

router.post('/destinations', adminController.createDestination);
router.patch('/destinations/:id', [param('id').isMongoId()], validateRequest, adminController.updateDestination);
router.delete('/destinations/:id', [param('id').isMongoId()], validateRequest, adminController.deleteDestination);

router.post('/packages', adminController.createPackage);
router.delete('/packages/:id', [param('id').isMongoId()], validateRequest, adminController.deletePackage);

router.post('/blogs', adminController.createBlog);
router.delete('/blogs/:id', [param('id').isMongoId()], validateRequest, adminController.deleteBlog);

router.get('/reviews', adminController.listAllReviews);
router.patch('/reviews/:id/hide', [param('id').isMongoId()], validateRequest, adminController.hideReview);
router.patch('/reviews/:id/unhide', [param('id').isMongoId()], validateRequest, adminController.unhideReview);
router.patch('/reviews/:id/approval', [param('id').isMongoId()], validateRequest, adminController.toggleReviewApproval);
router.delete('/reviews/:id', [param('id').isMongoId()], validateRequest, adminController.deleteReview);

module.exports = router;
