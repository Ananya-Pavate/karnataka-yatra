// ==============================================================================
// District & Weather Routes
// ==============================================================================
const express = require('express');
const destinationController = require('../controllers/destinationController');

const router = express.Router();

router.get('/', destinationController.listAllDistricts);
router.get('/:name', destinationController.getDistrictDetail);

module.exports = router;
