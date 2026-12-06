// ==============================================================================
// Destination, District & Weather Routes
// ==============================================================================
const express = require('express');
const destinationController = require('../controllers/destinationController');

const router = express.Router();

router.get('/', destinationController.listDestinations);
router.get('/:slug', destinationController.getDestinationBySlug);

module.exports = router;
