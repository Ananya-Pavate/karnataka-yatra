// ==============================================================================
// Location, Geocoding & Routing Controller
// - Manual city / area / PIN code geocoding (local Karnataka index + OSM Nominatim)
// - Reverse geocoding for browser GPS coordinates
// - Haversine straight-line distance + OSRM OpenStreetMap road distance & duration
// ==============================================================================
const Destination = require('../models/Destination');
const { DISTRICTS_MASTER, TALUKS_TOWNS } = require('../data/districts');
const { haversineDistanceKm, hasValidCoordinates } = require('../utils/haversine');
const { scoreCandidateMatch } = require('../utils/fuzzySearch');
const { AppError } = require('../middleware/errorHandler');

const USER_AGENT =
  'OneStateManyWorlds/1.0 (https://karnataka-yatra-frontend.vercel.app; pavate.ananya@gmail.com)';

const ROUTE_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_ROUTE_CACHE = 500;
const routeCache = new Map();

const fetchJsonWithTimeout = async (url, timeoutMs = 4500) => {
  const controller = new AbortController();
  let timer;
  try {
    const req = (async () => {
      const res = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!res.ok) return null;
      return await res.json();
    })();
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error('TIMEOUT'));
      }, timeoutMs);
    });
    return await Promise.race([req, timeout]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
};

/**
 * GET /api/location/geocode?q=<city, area, or 6-digit PIN code>
 * Resolves a manually entered city, area, or PIN code to latitude & longitude.
 */
const geocodeLocation = async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    if (!q || q.length < 2) {
      return next(new AppError('Please enter a valid city, area, or 6-digit PIN code.', 400));
    }

    const isPinCode = /^\d{6}$/.test(q);
    const localCandidates = [];

    if (!isPinCode) {
      // 1. Check Karnataka 31 districts
      for (const d of DISTRICTS_MASTER) {
        const score = scoreCandidateMatch(q, [d.district, d.name_kn, ...(d.aliases || [])]);
        if (score >= 72) {
          localCandidates.push({
            label: `${d.district}, Karnataka`,
            latitude: d.latitude,
            longitude: d.longitude,
            source: 'Karnataka District Directory',
            score,
          });
        }
      }

      // 2. Check Karnataka taluks & towns
      for (const t of TALUKS_TOWNS) {
        const score = scoreCandidateMatch(q, [t.name, t.name_kn, ...(t.aliases || [])]);
        if (score >= 74) {
          localCandidates.push({
            label: `${t.name}, ${t.district}, Karnataka`,
            latitude: t.latitude,
            longitude: t.longitude,
            source: 'Karnataka Town Directory',
            score,
          });
        }
      }

      // 3. Check seeded destinations
      const dests = await Destination.find()
        .select('name name_kn alternateNames district latitude longitude')
        .lean();
      for (const d of dests) {
        const score = scoreCandidateMatch(q, [d.name, d.name_kn, ...(d.alternateNames || [])]);
        if (score >= 76 && hasValidCoordinates(d.latitude, d.longitude)) {
          localCandidates.push({
            label: `${d.name}, ${d.district}, Karnataka`,
            latitude: d.latitude,
            longitude: d.longitude,
            source: 'Destination Directory',
            score,
          });
        }
      }

      localCandidates.sort((a, b) => b.score - a.score);
      if (localCandidates.length > 0 && localCandidates[0].score >= 82) {
        const top = localCandidates[0];
        return res.status(200).json({
          success: true,
          location: {
            label: top.label,
            latitude: top.latitude,
            longitude: top.longitude,
            source: top.source,
          },
          candidates: localCandidates.slice(0, 5),
        });
      }
    }

    // 4. Query OpenStreetMap Nominatim (supports Indian cities, areas, and 6-digit PIN codes)
    let nominatimCandidates = [];
    if (process.env.NODE_ENV !== 'test') {
      const searchUrl = isPinCode
        ? `https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&postalcode=${encodeURIComponent(
            q
          )}&limit=5`
        : `https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&q=${encodeURIComponent(
            q
          )}&limit=5`;

      const data = await fetchJsonWithTimeout(searchUrl, 4500);
      if (Array.isArray(data)) {
        nominatimCandidates = data
          .map((item) => ({
            label: item.display_name
              ? item.display_name.split(',').slice(0, 3).map((s) => s.trim()).join(', ')
              : q,
            latitude: Number(item.lat),
            longitude: Number(item.lon),
            source: 'OpenStreetMap Nominatim',
          }))
          .filter((item) => hasValidCoordinates(item.latitude, item.longitude));
      }
    }

    const merged = [...localCandidates, ...nominatimCandidates];
    if (merged.length === 0) {
      return next(
        new AppError(
          `Could not locate "${q}". Please try a nearby city, district name, or 6-digit Indian PIN code.`,
          404
        )
      );
    }

    const best = merged[0];
    return res.status(200).json({
      success: true,
      location: {
        label: best.label,
        latitude: best.latitude,
        longitude: best.longitude,
        source: best.source,
      },
      candidates: merged.slice(0, 5),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/location/reverse?lat=...&lon=...
 * Resolves GPS coordinates to a readable place label.
 */
const reverseGeocodeLocation = async (req, res, next) => {
  try {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    if (!hasValidCoordinates(lat, lon)) {
      return next(new AppError('Valid lat and lon query parameters are required.', 400));
    }

    if (process.env.NODE_ENV !== 'test') {
      const revUrl = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(
        lat
      )}&lon=${encodeURIComponent(lon)}&zoom=12`;
      const data = await fetchJsonWithTimeout(revUrl, 4000);
      if (data?.address) {
        const addr = data.address;
        const locality =
          addr.city ||
          addr.town ||
          addr.village ||
          addr.suburb ||
          addr.county ||
          addr.state_district;
        const state = addr.state || '';
        const label = [locality, state].filter(Boolean).join(', ');
        if (label) {
          return res.status(200).json({
            success: true,
            label,
            latitude: lat,
            longitude: lon,
            source: 'OpenStreetMap Nominatim',
          });
        }
      }
    }

    // Fallback to nearest Karnataka district if within 80 km
    let nearest = null;
    let nearestKm = Infinity;
    for (const d of DISTRICTS_MASTER) {
      const km = haversineDistanceKm(lat, lon, d.latitude, d.longitude);
      if (km < nearestKm) {
        nearestKm = km;
        nearest = d;
      }
    }

    const fallbackLabel =
      nearest && nearestKm <= 80
        ? `Near ${nearest.district}, Karnataka`
        : `${lat.toFixed(3)}, ${lon.toFixed(3)}`;

    return res.status(200).json({
      success: true,
      label: fallbackLabel,
      latitude: lat,
      longitude: lon,
      source: 'Coordinates',
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/location/route?fromLat=...&fromLon=...&toLat=...&toLon=...
 * Returns exact Haversine straight-line distance AND OSRM OpenStreetMap road distance & duration.
 */
const getRouteDistance = async (req, res, next) => {
  try {
    const fromLat = Number(req.query.fromLat);
    const fromLon = Number(req.query.fromLon);
    const toLat = Number(req.query.toLat);
    const toLon = Number(req.query.toLon);

    if (!hasValidCoordinates(fromLat, fromLon) || !hasValidCoordinates(toLat, toLon)) {
      return next(
        new AppError('Valid fromLat, fromLon, toLat, and toLon coordinates are required.', 400)
      );
    }

    const straightLineKm = haversineDistanceKm(fromLat, fromLon, toLat, toLon);

    const cacheKey = `${fromLat.toFixed(3)},${fromLon.toFixed(3)}->${toLat.toFixed(
      3
    )},${toLon.toFixed(3)}`;
    const cached = routeCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return res.status(200).json({
        success: true,
        straightLineKm,
        roadDistanceKm: cached.roadDistanceKm,
        drivingDurationMinutes: cached.drivingDurationMinutes,
        roadSource: cached.roadSource,
        cached: true,
      });
    }

    let roadDistanceKm = null;
    let drivingDurationMinutes = null;
    let roadSource = null;

    if (process.env.NODE_ENV !== 'test') {
      const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${fromLon},${fromLat};${toLon},${toLat}?overview=false`;
      const osrmData = await fetchJsonWithTimeout(osrmUrl, 4500);
      const route = osrmData?.routes?.[0];
      if (route && Number.isFinite(route.distance) && Number.isFinite(route.duration)) {
        roadDistanceKm = Number((route.distance / 1000).toFixed(1));
        drivingDurationMinutes = Math.max(1, Math.round(route.duration / 60));
        roadSource = 'OSRM (OpenStreetMap)';
      }
    }

    if (routeCache.size >= MAX_ROUTE_CACHE) {
      const firstKey = routeCache.keys().next().value;
      if (firstKey) routeCache.delete(firstKey);
    }
    routeCache.set(cacheKey, {
      roadDistanceKm,
      drivingDurationMinutes,
      roadSource,
      expiresAt: Date.now() + ROUTE_CACHE_TTL_MS,
    });

    return res.status(200).json({
      success: true,
      straightLineKm,
      roadDistanceKm,
      drivingDurationMinutes,
      roadSource,
      cached: false,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  geocodeLocation,
  reverseGeocodeLocation,
  getRouteDistance,
};
