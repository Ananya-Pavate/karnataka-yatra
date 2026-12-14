// ==============================================================================
// Client-Side Geographic Distance & Driving Duration Utilities
// Uses the Haversine formula on actual latitude/longitude coordinates.
// ==============================================================================

const EARTH_RADIUS_KM = 6371;
const toRad = (deg) => (deg * Math.PI) / 180;

export function hasValidCoords(lat, lon) {
  const la = Number(lat);
  const lo = Number(lon);
  return (
    Number.isFinite(la) &&
    Number.isFinite(lo) &&
    la >= -90 &&
    la <= 90 &&
    lo >= -180 &&
    lo <= 180 &&
    !(la === 0 && lo === 0)
  );
}

/**
 * Calculates straight-line great-circle distance in kilometres using the Haversine formula.
 */
export function haversineKm(lat1, lon1, lat2, lon2) {
  if (!hasValidCoords(lat1, lon1) || !hasValidCoords(lat2, lon2)) return null;
  const dLat = toRad(Number(lat2) - Number(lat1));
  const dLon = toRad(Number(lon2) - Number(lon1));
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(Number(lat1))) *
      Math.cos(toRad(Number(lat2))) *
      Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((EARTH_RADIUS_KM * c).toFixed(1));
}

export function formatDistanceKm(km) {
  const num = Number(km);
  if (!Number.isFinite(num) || num < 0) return '';
  if (num < 1) return `${Math.round(num * 1000)} m`;
  if (num >= 100) return `${Math.round(num).toLocaleString('en-IN')} km`;
  return `${num.toFixed(1)} km`;
}

export function formatDurationMinutes(minutes) {
  const mins = Math.round(Number(minutes));
  if (!Number.isFinite(mins) || mins <= 0) return '';
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  if (hrs === 0) return `${rem} min`;
  if (rem === 0) return `${hrs} hr`;
  return `${hrs} hr ${rem} min`;
}
