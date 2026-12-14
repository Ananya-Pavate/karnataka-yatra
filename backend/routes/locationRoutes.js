const express = require('express');
const {
  geocodeLocation,
  reverseGeocodeLocation,
  getRouteDistance,
} = require('../controllers/locationController');

const router = express.Router();

router.get('/geocode', geocodeLocation);
router.get('/reverse', reverseGeocodeLocation);
router.get('/route', getRouteDistance);

module.exports = router;
