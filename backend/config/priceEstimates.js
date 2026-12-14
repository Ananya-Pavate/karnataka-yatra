// ==============================================================================
// Accommodation Price Estimation Configuration & Formula
// Single place to adjust default nightly INR ranges per stay type and the
// 50 km median-based estimation formula.
//
// IMPORTANT: Estimates are NEVER copied into startingPricePerNight (the verified
// price field). Estimated stays always carry estimated: true, priceSource:
// 'estimate', priceMin, priceMax, and priceBasis.
// ==============================================================================
const { haversineDistanceKm, hasValidCoordinates } = require('../utils/haversine');

const ESTIMATE_RADIUS_KM = 50;

// Editable default nightly INR ranges per accommodation type, used ONLY when
// no verified stay of the same type exists within ESTIMATE_RADIUS_KM (50 km).
const DEFAULT_TYPE_PRICE_RANGES = {
  Resort: { min: 3500, max: 7500 },
  'Heritage Resort': { min: 4500, max: 9000 },
  'Beach Resort': { min: 3200, max: 6800 },
  'Luxury Palace': { min: 6500, max: 14000 },
  'Eco Lodge': { min: 2500, max: 5200 },
  'Coffee Estate Stay': { min: 2600, max: 5500 },
  'Forest Camp': { min: 2400, max: 5000 },
  Chalet: { min: 2400, max: 4800 },
  Hotel: { min: 1600, max: 3500 },
  'Boutique Hotel': { min: 2400, max: 4800 },
  Apartment: { min: 1800, max: 3600 },
  Homestay: { min: 1400, max: 3000 },
  'Boutique Homestay': { min: 2000, max: 4200 },
  'Guest House': { min: 1000, max: 2200 },
  Motel: { min: 1100, max: 2400 },
  Lodge: { min: 900, max: 1900 },
  Hostel: { min: 600, max: 1400 },
  'Budget Stay': { min: 700, max: 1600 },
  'Camp Site': { min: 1200, max: 2600 },
  'Government Bungalow': { min: 1200, max: 2500 },
};

// Normalize closely related propertyType strings into comparison buckets for
// 50 km median lookups so e.g. 'Beach Resort' can reference nearby 'Resort' tariffs.
function getTypeBucket(propertyType = '') {
  const t = String(propertyType).trim().toLowerCase();
  if (!t) return '';
  if (t.includes('resort') || t.includes('palace')) return 'resort';
  if (t.includes('homestay') || t.includes('coffee estate') || t.includes('chalet')) return 'homestay';
  if (t.includes('guest house') || t.includes('guesthouse')) return 'guest_house';
  if (t.includes('hostel') || t.includes('budget')) return 'hostel';
  if (t.includes('camp') || t.includes('eco lodge')) return 'camp_site';
  if (t.includes('government') || t.includes('bungalow')) return 'government_bungalow';
  if (t.includes('hotel') || t.includes('motel') || t.includes('lodge') || t.includes('apartment')) return 'hotel';
  return t;
}

function median(sortedNumbers) {
  if (!sortedNumbers.length) return null;
  const mid = Math.floor(sortedNumbers.length / 2);
  if (sortedNumbers.length % 2 === 1) return sortedNumbers[mid];
  return (sortedNumbers[mid - 1] + sortedNumbers[mid]) / 2;
}

function roundToNearest100(value) {
  return Math.round(Number(value) / 100) * 100;
}

/**
 * Compute an estimated nightly price range for a stay that has NO verified price.
 *
 * @param {object} stay - Stay object with propertyType, latitude, longitude
 * @param {Array<object>} verifiedStays - Verified stays with startingPricePerNight > 0
 * @returns {{ priceSource: 'estimate'|'none', estimated: boolean, priceMin: number|null, priceMax: number|null, priceBasis: string }}
 */
function computeStayPriceEstimate(stay, verifiedStays = []) {
  const propType = String(stay?.propertyType || '').trim();
  const bucket = getTypeBucket(propType);

  // 1. Median of verified stays of the same type bucket within 50 km
  if (bucket && hasValidCoordinates(stay?.latitude, stay?.longitude) && Array.isArray(verifiedStays) && verifiedStays.length > 0) {
    const nearbyPrices = [];
    for (const v of verifiedStays) {
      const price = Number(v.startingPricePerNight);
      if (!Number.isFinite(price) || price <= 0) continue;
      if (getTypeBucket(v.propertyType) !== bucket) continue;
      if (!hasValidCoordinates(v.latitude, v.longitude)) continue;
      const dist = haversineDistanceKm(stay.latitude, stay.longitude, v.latitude, v.longitude);
      if (Number.isFinite(dist) && dist <= ESTIMATE_RADIUS_KM) {
        nearbyPrices.push(price);
      }
    }

    if (nearbyPrices.length > 0) {
      nearbyPrices.sort((a, b) => a - b);
      const med = median(nearbyPrices);
      const priceMin = Math.max(400, roundToNearest100(med * 0.8));
      const priceMax = Math.max(priceMin + 400, roundToNearest100(med * 1.2));
      return {
        priceSource: 'estimate',
        estimated: true,
        priceMin,
        priceMax,
        priceBasis: `based on ${nearbyPrices.length} similar ${nearbyPrices.length === 1 ? 'stay' : 'stays'} within ${ESTIMATE_RADIUS_KM} km`,
      };
    }
  }

  // 2. Fallback to configurable default range per property type
  const defaultRange = DEFAULT_TYPE_PRICE_RANGES[propType];
  if (defaultRange && defaultRange.min > 0 && defaultRange.max >= defaultRange.min) {
    return {
      priceSource: 'estimate',
      estimated: true,
      priceMin: defaultRange.min,
      priceMax: defaultRange.max,
      priceBasis: `typical Karnataka ${propType.toLowerCase()} range`,
    };
  }

  // 3. Nothing to base an estimate on -> Price on request
  return {
    priceSource: 'none',
    estimated: false,
    priceMin: null,
    priceMax: null,
    priceBasis: '',
  };
}

module.exports = {
  ESTIMATE_RADIUS_KM,
  DEFAULT_TYPE_PRICE_RANGES,
  getTypeBucket,
  computeStayPriceEstimate,
};
