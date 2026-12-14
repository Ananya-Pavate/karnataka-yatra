// ==============================================================================
// Public Content Routes (Packages, Blogs, Festivals, Enquiries, Newsletter)
// ==============================================================================
const express = require('express');
const { body } = require('express-validator');
const validateRequest = require('../middleware/validate');
const contentController = require('../controllers/contentController');

const router = express.Router();

router.get('/packages', contentController.listPackages);
router.get('/packages/:slug', contentController.getPackageBySlug);
router.get('/blogs', contentController.listBlogs);
router.get('/festivals', contentController.listFestivals);
router.get('/budget-estimate', contentController.estimateTripBudget);
router.post('/budget-estimate', contentController.estimateTripBudget);

router.post(
  '/enquiries',
  [
    body('name').trim().notEmpty().withMessage('Name is required'),
    body('email').isEmail().normalizeEmail().withMessage('Valid email is required'),
    body('message').trim().isLength({ min: 5 }).withMessage('Message must be at least 5 characters'),
  ],
  validateRequest,
  contentController.submitContactEnquiry
);

router.post(
  '/newsletter',
  [body('email').isEmail().normalizeEmail().withMessage('Valid email is required')],
  validateRequest,
  contentController.subscribeNewsletter
);

module.exports = router;
