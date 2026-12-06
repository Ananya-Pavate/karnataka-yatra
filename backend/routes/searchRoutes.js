// ==============================================================================
// Smart Search Routes
// ==============================================================================
const express = require('express');
const searchController = require('../controllers/searchController');

const router = express.Router();

router.get('/autocomplete', searchController.autocomplete);
router.get('/', searchController.smartSearch);

module.exports = router;
