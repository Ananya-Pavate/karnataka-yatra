// ==============================================================================
// Haversine Distance Utility
// Calculates great-circle distance in kilometers between two lat/lng coordinates.
// ==============================================================================

const EARTH_RADIUS_KM = 6371;

const toRadians = (degrees) => (degrees * Math.PI) / 180;

/**
 * Validate that a lat/lon pair consists of finite numeric coordinates within bounds
 * and is not the placeholder (0, 0) coordinate.
 */
const hasValidCoordinates = (lat, lon) => {
  if (typeof lat !== 'number' || typeof lon !== 'number') return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return false;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return false;
  if (lat === 0 && lon === 0) return false;
  return true;
};

/**
 * Compute distance in kilometers (rounded to 1 decimal place) using Haversine formula.
 */
const haversineDistanceKm = (lat1, lon1, lat2, lon2) => {
  if (!hasValidCoordinates(lat1, lon1) || !hasValidCoordinates(lat2, lon2)) {
    return Infinity;
  }

  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_KM * c * 10) / 10;
};

module.exports = {
  haversineDistanceKm,
  hasValidCoordinates,
};
