// ==============================================================================
// OpenStreetMap Accommodation Discovery & Caching Service
// Queries Overpass API centered on each destination's exact coordinates
// (around:radius,lat,lon), caches responses by coordinate+radius to respect
// Overpass rate limits, deduplicates by sourceId & 100m proximity, and falls
// back cleanly to coordinate-filtered local OSM snapshot data if Overpass is
// temporarily unavailable — never returning unrelated destinations or fake data.
// ==============================================================================
const fs = require('fs');
const path = require('path');
const { haversineDistanceKm, hasValidCoordinates } = require('../utils/haversine');
const { getMainRegionForDistrict, normalizeRegionForFilter } = require('../config/constants');

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

const OSM_TYPE_MAP = {
  hotel: { propertyType: 'Hotel', stayGroup: 'Hotels' },
  resort: { propertyType: 'Resort', stayGroup: 'Resorts' },
  guest_house: { propertyType: 'Guest House', stayGroup: 'Homestays' },
  hostel: { propertyType: 'Hostel', stayGroup: 'Budget stays' },
  motel: { propertyType: 'Motel', stayGroup: 'Hotels' },
  chalet: { propertyType: 'Chalet', stayGroup: 'Homestays' },
  apartment: { propertyType: 'Apartment', stayGroup: 'Homestays' },
  camp_site: { propertyType: 'Camp Site', stayGroup: 'Budget stays' },
};

const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours for live Overpass
const UNAVAILABLE_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes when falling back / cooling down
const GLOBAL_OVERPASS_COOLDOWN_MS = 10 * 60 * 1000; // 10-minute circuit breaker after Overpass outage
const MAX_CACHE_ENTRIES = 500;
const OVERPASS_TIMEOUT_MS = 3000;

const coordRadiusCache = new Map();
const inFlightRequests = new Map();
const stayBySlugIndex = new Map();
const stayBySourceIdIndex = new Map();

let snapshotStaysCache = null;
let globalOverpassCooldownUntil = 0;

const slugify = (value) =>
  String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '') || 'stay';

const normalizeName = (value) =>
  String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const buildOsmSlug = (name, district, osmId) => {
  const base = slugify(name);
  const dist = slugify(district || 'karnataka');
  const suffix = String(osmId || '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(-6);
  return suffix ? `${base}-${dist}-${suffix}` : `${base}-${dist}`;
};

const buildOsmUrl = (osmType, osmId, sourceId) => {
  if (osmType && osmId) {
    return `https://www.openstreetmap.org/${encodeURIComponent(osmType)}/${encodeURIComponent(osmId)}`;
  }
  if (sourceId && /^(node|way|relation)\/\d+$/.test(sourceId)) {
    return `https://www.openstreetmap.org/${sourceId}`;
  }
  return '';
};

const formatOsmAddress = (tags = {}, fallbackDistrict = '') => {
  if (tags['addr:full']) return String(tags['addr:full']).trim();
  const parts = [
    tags['addr:housename'],
    tags['addr:housenumber'],
    tags['addr:street'],
    tags['addr:suburb'] || tags['addr:neighbourhood'],
    tags['addr:city'] || tags['addr:town'] || tags['addr:village'] || fallbackDistrict,
    tags['addr:state'] || 'Karnataka',
    tags['addr:postcode'],
  ]
    .map((p) => (p ? String(p).trim() : ''))
    .filter(Boolean);
  return parts.join(', ');
};

const extractPhone = (tags = {}) => {
  const raw = tags.phone || tags['contact:phone'] || tags['contact:mobile'] || '';
  return String(raw).trim();
};

const extractWebsite = (tags = {}) => {
  const raw = tags.website || tags['contact:website'] || tags.url || '';
  const trimmed = String(raw).trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
};

const indexNormalizedStay = (stay) => {
  if (!stay) return;
  if (stay.slug) stayBySlugIndex.set(stay.slug, stay);
  if (stay.sourceId) stayBySourceIdIndex.set(stay.sourceId, stay);
};

const normalizeRawStayRecord = (item, fallbackContext = {}) => {
  const lat = Number(item.latitude);
  const lon = Number(item.longitude);
  if (!item.name || !hasValidCoordinates(lat, lon)) return null;

  const osmType = item.osmType || (item.sourceId ? String(item.sourceId).split('/')[0] : 'node');
  const osmId = String(item.osmId || (item.sourceId ? String(item.sourceId).split('/')[1] || '' : ''));
  const sourceId = item.sourceId || (osmType && osmId ? `${osmType}/${osmId}` : '');
  const typeInfo = OSM_TYPE_MAP[item.type] || { propertyType: 'Hotel', stayGroup: 'Hotels' };

  const district =
    item.district || item.nearestDestination?.district || fallbackContext.district || 'Karnataka';
  const subRegion =
    item.subRegion || item.nearestDestination?.subRegion || item.nearestDestination?.region || fallbackContext.subRegion || '';
  const region = getMainRegionForDistrict(
    district,
    item.region || item.nearestDestination?.region || fallbackContext.region
  );
  const slug = item.slug || buildOsmSlug(item.name, district, osmId || sourceId);

  const normalized = {
    _id: item._id || (sourceId ? `osm:${sourceId}` : `osm:${slug}`),
    owner: null,
    name: String(item.name).trim(),
    slug,
    district,
    region,
    subRegion,
    address: item.address || '',
    latitude: lat,
    longitude: lon,
    shortDescription: '',
    description: '',
    propertyType: typeInfo.propertyType,
    stayGroup: typeInfo.stayGroup,
    listingStatus: 'listed',
    bookable: false,
    isSampleListing: false,
    sampleLabel: '',
    budgetLevel: null,
    startingPricePerNight: null,
    priceSourceUrl: '',
    amenities: [],
    images: [],
    contactPhone: item.phone || '',
    contactEmail: '',
    website: item.website || '',
    verifiedUrl: item.verifiedUrl || '',
    osmUrl: buildOsmUrl(osmType, osmId, sourceId),
    source: item.source || 'OpenStreetMap',
    sourceId,
    osmId,
    osmType,
    lastVerified: item.lastVerified || null,
    supportsPayAtProperty: false,
    approvalStatus: 'approved',
    isActive: true,
    averageRating: null,
    reviewCount: 0,
  };

  indexNormalizedStay(normalized);
  return normalized;
};

const normalizeOverpassElement = (el, fallbackContext = {}) => {
  if (!el || !el.tags) return null;
  const rawName = el.tags.name || el.tags['name:en'] || '';
  const name = String(rawName).trim();
  if (!name) return null;

  const lat = typeof el.lat === 'number' ? el.lat : el.center?.lat;
  const lon = typeof el.lon === 'number' ? el.lon : el.center?.lon;
  if (!hasValidCoordinates(lat, lon)) return null;

  const tourismTag = String(el.tags.tourism || '').toLowerCase();
  if (!OSM_TYPE_MAP[tourismTag]) return null;

  const osmId = String(el.id);
  const osmType = el.type || 'node';
  const sourceId = `${osmType}/${osmId}`;

  return normalizeRawStayRecord(
    {
      name,
      type: tourismTag,
      latitude: lat,
      longitude: lon,
      address: formatOsmAddress(el.tags, fallbackContext.district),
      phone: extractPhone(el.tags),
      website: extractWebsite(el.tags),
      source: 'OpenStreetMap',
      sourceId,
      osmId,
      osmType,
      lastVerified: new Date().toISOString(),
    },
    fallbackContext
  );
};

const loadSnapshotStays = () => {
  if (snapshotStaysCache) return snapshotStaysCache;

  const realStaysPath = path.join(__dirname, '../data/real-stays.json');
  if (!fs.existsSync(realStaysPath)) {
    snapshotStaysCache = [];
    return snapshotStaysCache;
  }

  try {
    const raw = JSON.parse(fs.readFileSync(realStaysPath, 'utf8'));
    snapshotStaysCache = Array.isArray(raw)
      ? raw.map((item) => normalizeRawStayRecord(item)).filter(Boolean)
      : [];
  } catch (err) {
    console.warn('[OSM] Failed to read real-stays.json snapshot:', err.message);
    snapshotStaysCache = [];
  }
  return snapshotStaysCache;
};

/**
 * Deduplicate stays by stable sourceId AND by normalized name within 100 m.
 * Assumes primary/higher-precedence stays (e.g. DB owner-managed stays) appear first.
 */
const deduplicateStays = (stays) => {
  const kept = [];
  const seenSourceIds = new Set();

  for (const stay of stays) {
    if (!stay || !hasValidCoordinates(stay.latitude, stay.longitude)) continue;

    if (stay.sourceId && seenSourceIds.has(stay.sourceId)) {
      continue;
    }

    const norm = normalizeName(stay.name);
    const duplicateNear = kept.some((existing) => {
      if (normalizeName(existing.name) !== norm) return false;
      const distKm = haversineDistanceKm(
        existing.latitude,
        existing.longitude,
        stay.latitude,
        stay.longitude
      );
      return distKm <= 0.1; // <= 100 m duplicate threshold
    });

    if (duplicateNear) continue;

    if (stay.sourceId) seenSourceIds.add(stay.sourceId);
    kept.push(stay);
  }

  return kept;
};

const pruneCacheIfNeeded = () => {
  if (coordRadiusCache.size < MAX_CACHE_ENTRIES) return;
  const oldestKey = coordRadiusCache.keys().next().value;
  if (oldestKey) coordRadiusCache.delete(oldestKey);
};

const buildOverpassQuery = (lat, lon, radiusMeters) =>
  `[out:json][timeout:12];\n(\n  nwr["tourism"~"^(hotel|resort|guest_house|hostel|motel|chalet|apartment|camp_site)$"](around:${radiusMeters},${lat},${lon});\n);\nout center tags;`;

/**
 * Queries OpenStreetMap Overpass API centered on (lat, lon) within radiusMeters.
 * Cached by rounded coordinates + radius to avoid excessive Overpass API calls.
 */
const queryOverpassAround = async (
  lat,
  lon,
  radiusMeters = 25000,
  { fetchFn = global.fetch, timeoutMs = OVERPASS_TIMEOUT_MS, fallbackContext = {}, ignoreCache = false } = {}
) => {
  if (!hasValidCoordinates(lat, lon)) {
    return { stays: [], status: 'invalid_coordinates', error: 'Invalid destination coordinates' };
  }

  const cacheKey = `${lat.toFixed(4)}:${lon.toFixed(4)}:${radiusMeters}`;
  if (!ignoreCache) {
    const cached = coordRadiusCache.get(cacheKey);
    if (cached && Date.now() - cached.cachedAt < (cached.ttlMs || CACHE_TTL_MS)) {
      return { stays: cached.stays, status: cached.status || 'cached', cachedAt: cached.cachedAt };
    }
    if (Date.now() < globalOverpassCooldownUntil) {
      return { stays: [], status: 'unavailable', error: 'Overpass cooldown active' };
    }
    if (inFlightRequests.has(cacheKey)) {
      return inFlightRequests.get(cacheKey);
    }
  }

  const runFetch = async () => {
    if (typeof fetchFn !== 'function') {
      return { stays: [], status: 'unavailable', error: 'fetch is not available' };
    }

    const query = buildOverpassQuery(lat, lon, radiusMeters);
    let lastError = 'Overpass request failed';

    for (const endpoint of OVERPASS_ENDPOINTS) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetchFn(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
            'User-Agent': 'OneStateManyWorlds/1.0 (+https://www.openstreetmap.org/copyright)',
          },
          body: `data=${encodeURIComponent(query)}`,
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (!res.ok) {
          lastError = `Overpass HTTP ${res.status}`;
          continue;
        }

        const json = await res.json();
        const elements = Array.isArray(json?.elements) ? json.elements : [];
        const normalized = elements
          .map((el) => normalizeOverpassElement(el, fallbackContext))
          .filter(Boolean);
        const deduped = deduplicateStays(normalized);

        pruneCacheIfNeeded();
        const now = Date.now();
        coordRadiusCache.set(cacheKey, {
          stays: deduped,
          status: 'cached',
          cachedAt: now,
          ttlMs: CACHE_TTL_MS,
        });
        return { stays: deduped, status: 'live', cachedAt: now };
      } catch (err) {
        clearTimeout(timer);
        lastError = err?.name === 'AbortError' ? 'Overpass timeout' : err?.message || 'Network error';
      }
    }

    globalOverpassCooldownUntil = Date.now() + GLOBAL_OVERPASS_COOLDOWN_MS;
    if (!ignoreCache) {
      pruneCacheIfNeeded();
      coordRadiusCache.set(cacheKey, {
        stays: [],
        status: 'unavailable',
        cachedAt: Date.now(),
        ttlMs: UNAVAILABLE_CACHE_TTL_MS,
      });
    }
    return { stays: [], status: 'unavailable', error: lastError };
  };

  if (ignoreCache) {
    return runFetch();
  }

  const promise = runFetch().finally(() => {
    inFlightRequests.delete(cacheKey);
  });
  inFlightRequests.set(cacheKey, promise);
  return promise;
};

/**
 * Returns OSM snapshot stays from real-stays.json strictly within maxRadiusKm
 * of the reference coordinates (lat, lon). Never returns > maxRadiusKm stays.
 */
const getSnapshotStaysNear = (lat, lon, maxRadiusKm = 25) => {
  if (!hasValidCoordinates(lat, lon)) return [];
  const allSnapshot = loadSnapshotStays();
  return allSnapshot.filter((stay) => {
    const dist = haversineDistanceKm(lat, lon, stay.latitude, stay.longitude);
    return Number.isFinite(dist) && dist <= maxRadiusKm;
  });
};

/**
 * Main destination-specific stay discovery entrypoint:
 * Combines genuine MongoDB stays (owner-managed + persisted OSM) with live/cached
 * destination-centered Overpass discovery (and coordinate-strict snapshot backup
 * if Overpass is rate-limited/unavailable), strictly deduplicated.
 */
const discoverStaysForCoordinates = async (
  center,
  {
    dbStays = [],
    maxRadiusKm = 25,
    useOverpass = process.env.NODE_ENV !== 'test',
    useSnapshot = process.env.NODE_ENV !== 'test' && process.env.USE_OSM_SNAPSHOT_FALLBACK !== 'false',
    fetchFn = global.fetch,
    ignoreCache = false,
  } = {}
) => {
  const lat = Number(center?.latitude);
  const lon = Number(center?.longitude);
  if (!hasValidCoordinates(lat, lon)) {
    return { stays: [], overpassStatus: 'invalid_coordinates' };
  }

  const radiusKm = Math.max(Number(maxRadiusKm) || 25, 1);

  // Genuine DB stays within search radius (and active bookable demo stays; exclude archived/unbookable samples)
  const genuineDbWithinRadius = (dbStays || []).filter((r) => {
    if (r.isSampleListing === true && (r.isActive === false || r.bookable !== true)) return false;
    if (!hasValidCoordinates(r.latitude, r.longitude)) return false;
    const d = haversineDistanceKm(lat, lon, r.latitude, r.longitude);
    return Number.isFinite(d) && d <= radiusKm;
  });

  const hasPersistedOsmInRadius = genuineDbWithinRadius.some((r) => r.source === 'OpenStreetMap');

  let osmDiscovered = [];
  let overpassStatus = hasPersistedOsmInRadius ? 'database' : 'skipped';

  if (useOverpass && !hasPersistedOsmInRadius) {
    const queryRadiusMeters = Math.max(radiusKm, 25) * 1000;
    const live = await queryOverpassAround(lat, lon, queryRadiusMeters, {
      fetchFn,
      ignoreCache,
      fallbackContext: { district: center?.district, region: center?.region },
    });
    overpassStatus = live.status;
    osmDiscovered = live.stays.filter((s) => {
      const d = haversineDistanceKm(lat, lon, s.latitude, s.longitude);
      return Number.isFinite(d) && d <= radiusKm;
    });
  }

  if (useSnapshot && !hasPersistedOsmInRadius && osmDiscovered.length === 0) {
    osmDiscovered = getSnapshotStaysNear(lat, lon, radiusKm);
    if (osmDiscovered.length > 0 && overpassStatus !== 'live' && overpassStatus !== 'cached') {
      overpassStatus = overpassStatus === 'unavailable' ? 'snapshot_after_unavailable' : 'snapshot';
    }
  }

const getHiddenSourceIds = () => {
  try {
    const p = path.join(__dirname, '..', 'data', 'hidden-stays.json');
    if (!fs.existsSync(p)) return new Set();
    const list = JSON.parse(fs.readFileSync(p, 'utf8'));
    return new Set((Array.isArray(list) ? list : []).map((x) => String(x?.sourceId || '')).filter(Boolean));
  } catch {
    return new Set();
  }
};

  // Prefer DB stays first (preserving owner-managed & partnered listings cleanly)
  const hiddenSourceIds = getHiddenSourceIds();
  const merged = deduplicateStays([...genuineDbWithinRadius, ...osmDiscovered])
    .filter((stay) => !stay.hiddenByAdmin && (!stay.sourceId || !hiddenSourceIds.has(String(stay.sourceId))))
    .map((stay) => {
    const enriched =
      stay.source === 'OpenStreetMap' && !stay.osmUrl
        ? { ...stay, osmUrl: buildOsmUrl(stay.osmType, stay.osmId, stay.sourceId) }
        : stay;
    indexNormalizedStay(enriched);
    return enriched;
  });

  return { stays: merged, overpassStatus };
};

const listSnapshotStays = ({ region, district, stayGroup, listingStatus, bookable, q } = {}) => {
  if (listingStatus === 'partnered' || bookable === 'true') return [];
  const all = loadSnapshotStays();
  const qLower = q ? String(q).trim().toLowerCase() : '';
  const regionAllowed = normalizeRegionForFilter(region);
  return all.filter((r) => {
    if (regionAllowed && !regionAllowed.includes(r.region)) return false;
    if (district && r.district !== district) return false;
    if (stayGroup && r.stayGroup !== stayGroup) return false;
    if (qLower) {
      const hay = `${r.name} ${r.district} ${r.address}`.toLowerCase();
      if (!hay.includes(qLower)) return false;
    }
    return true;
  });
};

const findBySlugOrId = (slugOrId) => {
  if (!slugOrId) return null;
  const key = String(slugOrId).trim();
  if (stayBySlugIndex.has(key)) return stayBySlugIndex.get(key);
  if (key.startsWith('osm:') && stayBySourceIdIndex.has(key.slice(4))) {
    return stayBySourceIdIndex.get(key.slice(4));
  }
  const all = loadSnapshotStays();
  const match = all.find(
    (s) => s.slug === key || s._id === key || s.sourceId === key
  );
  if (match) {
    indexNormalizedStay(match);
    return match;
  }
  return null;
};

const clearOsmDiscoveryCache = () => {
  coordRadiusCache.clear();
  inFlightRequests.clear();
  stayBySlugIndex.clear();
  stayBySourceIdIndex.clear();
  globalOverpassCooldownUntil = 0;
};

module.exports = {
  OVERPASS_ENDPOINTS,
  buildOsmUrl,
  normalizeOverpassElement,
  deduplicateStays,
  queryOverpassAround,
  getSnapshotStaysNear,
  discoverStaysForCoordinates,
  listSnapshotStays,
  findBySlugOrId,
  clearOsmDiscoveryCache,
};
