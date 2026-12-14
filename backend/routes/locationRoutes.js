const express = require('express');
const {
  geocodeLocation,
  reverseGeocodeLocation,
  getRouteDistance,
  getDirections,
} = require('../controllers/locationController');

const router = express.Router();

router.get('/geocode', geocodeLocation);
router.get('/reverse', reverseGeocodeLocation);
router.get('/route', getRouteDistance);
router.get('/directions', getDirections);

module.exports = router;
