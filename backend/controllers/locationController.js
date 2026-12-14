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
const directionsCache = new Map();

const VALID_TRAVEL_MODES = new Set(['driving', 'two_wheeler', 'walking', 'cycling', 'transit']);

const OSRM_PROFILE_ENDPOINTS = {
  driving: ['https://router.project-osrm.org/route/v1/driving'],
  two_wheeler: ['https://router.project-osrm.org/route/v1/driving'],
  walking: [
    'https://routing.openstreetmap.de/routed-foot/route/v1/foot',
    'https://router.project-osrm.org/route/v1/foot',
  ],
  cycling: [
    'https://routing.openstreetmap.de/routed-bike/route/v1/bike',
    'https://router.project-osrm.org/route/v1/cycling',
  ],
};

const downsampleLatLngs = (coords = [], maxPoints = 320) => {
  if (!Array.isArray(coords) || coords.length <= maxPoints) {
    return coords.map(([lon, lat]) => [Number(lat.toFixed(5)), Number(lon.toFixed(5))]);
  }
  const step = (coords.length - 1) / (maxPoints - 1);
  const out = [];
  for (let i = 0; i < maxPoints; i++) {
    const idx = Math.min(coords.length - 1, Math.round(i * step));
    const [lon, lat] = coords[idx];
    out.push([Number(lat.toFixed(5)), Number(lon.toFixed(5))]);
  }
  return out;
};

const buildStepInstruction = (step = {}) => {
  const m = step.maneuver || {};
  const type = m.type || 'continue';
  const modifier = m.modifier ? m.modifier.replace(/_/g, ' ') : '';
  const road = step.name || step.ref || '';

  if (type === 'depart') return road ? `Head ${modifier || 'out'} on ${road}` : `Depart ${modifier || 'from start'}`;
  if (type === 'arrive') return 'Arrive at destination';
  if (type === 'roundabout' || type === 'rotary') {
    const exitText = m.exit ? `take exit ${m.exit}` : 'exit the roundabout';
    return road ? `At the roundabout, ${exitText} onto ${road}` : `At the roundabout, ${exitText}`;
  }
  if (step.mode === 'ferry') return road ? `Take the ferry (${road})` : 'Take the ferry crossing';
  if (type === 'turn' || type === 'end of road' || type === 'fork' || type === 'off ramp' || type === 'on ramp') {
    const verb = modifier ? `Turn ${modifier}` : 'Continue';
    return road ? `${verb} onto ${road}` : verb;
  }
  if (type === 'merge') return road ? `Merge ${modifier || ''} onto ${road}`.replace(/\s+/g, ' ') : 'Merge ahead';
  return road ? `Continue on ${road}` : 'Continue straight';
};

const buildExternalMapLinks = (fromLat, fromLon, toLat, toLon, mode) => {
  const gMode =
    mode === 'walking'
      ? 'walking'
      : mode === 'cycling'
      ? 'bicycling'
      : mode === 'transit'
      ? 'transit'
      : mode === 'two_wheeler'
      ? 'two-wheeler'
      : 'driving';

  const osmEngine =
    mode === 'walking'
      ? 'fossgis_osrm_foot'
      : mode === 'cycling'
      ? 'fossgis_osrm_bike'
      : 'fossgis_osrm_car';

  return {
    googleMaps: `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
      `${fromLat},${fromLon}`
    )}&destination=${encodeURIComponent(`${toLat},${toLon}`)}&travelmode=${encodeURIComponent(gMode)}`,
    openStreetMap: `https://www.openstreetmap.org/directions?engine=${osmEngine}&route=${encodeURIComponent(
      `${fromLat},${fromLon};${toLat},${toLon}`
    )}`,
    ksrtcPortal: 'https://ksrtc.in',
    irctcPortal: 'https://www.irctc.co.in',
  };
};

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

/**
 * GET /api/location/directions?fromLat=...&fromLon=...&toLat=...&toLon=...&mode=driving|two_wheeler|walking|cycling|transit
 * Returns full multi-mode OpenStreetMap OSRM route geometry, road names, turn-by-turn steps,
 * alternative routes, toll/ferry notes where available, and external navigation links.
 */
const getDirections = async (req, res, next) => {
  try {
    const fromLat = Number(req.query.fromLat);
    const fromLon = Number(req.query.fromLon);
    const toLat = Number(req.query.toLat);
    const toLon = Number(req.query.toLon);
    const rawMode = String(req.query.mode || 'driving').trim().toLowerCase();
    const mode = VALID_TRAVEL_MODES.has(rawMode) ? rawMode : 'driving';

    if (!hasValidCoordinates(fromLat, fromLon) || !hasValidCoordinates(toLat, toLon)) {
      return next(
        new AppError('Valid fromLat, fromLon, toLat, and toLon coordinates are required.', 400)
      );
    }

    const straightLineKm = haversineDistanceKm(fromLat, fromLon, toLat, toLon);
    const externalLinks = buildExternalMapLinks(fromLat, fromLon, toLat, toLon, mode);

    if (mode === 'transit') {
      return res.status(200).json({
        success: true,
        mode: 'transit',
        straightLineKm,
        isExternalOnly: true,
        notice:
          'Live public transport schedules (KSRTC buses, trains, metro) are not hosted internally. Use the external journey planners below for up-to-date public transit options.',
        routes: [],
        externalLinks,
      });
    }

    const cacheKey = `${mode}:${fromLat.toFixed(3)},${fromLon.toFixed(3)}->${toLat.toFixed(
      3
    )},${toLon.toFixed(3)}`;
    const cached = directionsCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return res.status(200).json({
        ...cached.payload,
        straightLineKm,
        externalLinks,
        cached: true,
      });
    }

    let osrmRoutes = [];
    let providerName = null;

    if (process.env.NODE_ENV !== 'test') {
      const endpoints = OSRM_PROFILE_ENDPOINTS[mode] || OSRM_PROFILE_ENDPOINTS.driving;
      for (const base of endpoints) {
        const url = `${base}/${fromLon},${fromLat};${toLon},${toLat}?overview=full&geometries=geojson&steps=true&alternatives=true`;
        const data = await fetchJsonWithTimeout(url, 6000);
        if (data?.code === 'Ok' && Array.isArray(data.routes) && data.routes.length > 0) {
          osrmRoutes = data.routes.slice(0, 3);
          providerName = base.includes('openstreetmap.de')
            ? 'OpenStreetMap Routing (FOSSGIS OSRM)'
            : 'OpenStreetMap Routing (OSRM)';
          break;
        }
      }
    }

    const formattedRoutes = osrmRoutes.map((route, idx) => {
      const distanceKm = Number((route.distance / 1000).toFixed(1));
      const durationMinutes = Math.max(1, Math.round(route.duration / 60));
      const legs = Array.isArray(route.legs) ? route.legs : [];
      const summary =
        legs
          .map((l) => l.summary)
          .filter(Boolean)
          .join(' → ') || `Route ${idx + 1}`;

      const rawSteps = legs.flatMap((l) => (Array.isArray(l.steps) ? l.steps : []));
      let hasFerry = false;
      let hasTollHint = false;

      const steps = rawSteps.slice(0, 80).map((s) => {
        const isFerry = s.mode === 'ferry';
        const roadLabel = [s.name, s.ref].filter(Boolean).join(' / ');
        const isToll = /\b(toll|expressway|nh\s*48|nh\s*275|nice\s*road)\b/i.test(roadLabel);
        if (isFerry) hasFerry = true;
        if (isToll) hasTollHint = true;
        return {
          instruction: buildStepInstruction(s),
          roadName: roadLabel,
          distanceKm: Number((Number(s.distance || 0) / 1000).toFixed(2)),
          durationMinutes: Math.max(0, Math.round(Number(s.duration || 0) / 60)),
          isFerry,
          isToll,
        };
      });

      const geometry = downsampleLatLngs(route.geometry?.coordinates || []);

      return {
        index: idx,
        label: idx === 0 ? 'Recommended Route' : `Alternative Route ${idx}`,
        summary,
        distanceKm,
        durationMinutes,
        hasFerry,
        hasTollHint,
        geometry,
        steps,
      };
    });

    const payload = {
      success: true,
      mode,
      straightLineKm,
      isExternalOnly: false,
      provider: providerName,
      trafficDisclaimer:
        'Estimated travel time based on OpenStreetMap road data (not live traffic).',
      modeNote:
        mode === 'two_wheeler'
          ? 'Two-wheeler route uses the OpenStreetMap road network; verify any expressway two-wheeler restrictions locally.'
          : '',
      routes: formattedRoutes,
      externalLinks,
      cached: false,
    };

    if (directionsCache.size >= MAX_ROUTE_CACHE) {
      const firstKey = directionsCache.keys().next().value;
      if (firstKey) directionsCache.delete(firstKey);
    }
    directionsCache.set(cacheKey, {
      payload,
      expiresAt: Date.now() + 3 * 60 * 60 * 1000,
    });

    return res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  geocodeLocation,
  reverseGeocodeLocation,
  getRouteDistance,
  getDirections,
};
