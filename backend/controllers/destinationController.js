// ==============================================================================
// Destinations, Districts & Weather Controller
// Serves filterable destination grids, destination detail pages (with weather,
// nearby places, local resorts, reviews), and all 31 Karnataka districts.
// ==============================================================================
const Destination = require('../models/Destination');
const Resort = require('../models/Resort');
const Review = require('../models/Review');
const { DISTRICTS_MASTER } = require('../data/districts');
const {
  RESORT_APPROVAL_STATUS,
  inferStayGroup,
  normalizeRegionForFilter,
  normalizeCategoryForFilter,
} = require('../config/constants');
const { haversineDistanceKm, hasValidCoordinates } = require('../utils/haversine');
const { getWeatherByCoords } = require('../services/weatherService');
const osmDiscoveryService = require('../services/osmDiscoveryService');
const { computeStayPriceEstimate } = require('../config/priceEstimates');
const { AppError } = require('../middleware/errorHandler');

/**
 * GET /api/destinations
 * Filter by region, category, budget_level, best_season, district, featured, or text q.
 */
const listDestinations = async (req, res, next) => {
  try {
    const {
      region,
      category,
      budget,
      season,
      district,
      featured,
      offbeat,
      q,
      lat,
      lon,
      sort,
      page = 1,
      limit = 24,
    } = req.query;

    const filter = {};
    const regionFilterValues = normalizeRegionForFilter(region);
    if (regionFilterValues) filter.region = { $in: regionFilterValues };
    if (budget) filter.budget_level = budget;
    if (district) filter.district = district;
    if (featured === 'true') filter.isFeatured = true;
    if (season) {
      filter.best_season = { $in: [season, 'All Year'] };
    }

    const andConditions = [];
    const categoryFilterValues = normalizeCategoryForFilter(category);
    if (
      offbeat === 'true' ||
      (categoryFilterValues &&
        (categoryFilterValues.includes('Offbeat Destinations') || categoryFilterValues.includes('Offbeat')))
    ) {
      andConditions.push({
        $or: [{ isOffbeat: true }, { category: { $in: ['Offbeat Destinations', 'Offbeat'] } }],
      });
    } else if (categoryFilterValues) {
      andConditions.push({
        $or: [
          { category: { $in: categoryFilterValues } },
          { secondaryCategories: { $in: categoryFilterValues } },
        ],
      });
    }

    if (q) {
      andConditions.push({
        $or: [
          { name: { $regex: q, $options: 'i' } },
          { name_kn: { $regex: q, $options: 'i' } },
          { alternateNames: { $regex: q, $options: 'i' } },
          { district: { $regex: q, $options: 'i' } },
        ],
      });
    }

    if (andConditions.length > 0) {
      filter.$and = andConditions;
    }

    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const limitNum = Math.min(Math.max(parseInt(limit, 10) || 24, 1), 300);
    const skip = (pageNum - 1) * limitNum;

    const userLat = lat !== undefined && String(lat).trim() !== '' ? Number(lat) : null;
    const userLon = lon !== undefined && String(lon).trim() !== '' ? Number(lon) : null;
    const hasUserCoords = hasValidCoordinates(userLat, userLon);
    const sortByDistance = hasUserCoords && String(sort || '').toLowerCase() === 'distance';

    let destinations = [];
    let total = 0;

    if (sortByDistance) {
      const allMatching = await Destination.find(filter).lean();
      total = allMatching.length;
      const withDist = allMatching
        .map((d) => ({
          ...d,
          userDistanceKm: hasValidCoordinates(d.latitude, d.longitude)
            ? haversineDistanceKm(userLat, userLon, d.latitude, d.longitude)
            : null,
        }))
        .sort((a, b) => {
          const da = a.userDistanceKm ?? Number.MAX_SAFE_INTEGER;
          const db = b.userDistanceKm ?? Number.MAX_SAFE_INTEGER;
          return da - db || a.name.localeCompare(b.name);
        });
      destinations = withDist.slice(skip, skip + limitNum);
    } else {
      const [docs, count] = await Promise.all([
        Destination.find(filter)
          .sort({ isFeatured: -1, averageRating: -1, name: 1 })
          .skip(skip)
          .limit(limitNum)
          .lean(),
        Destination.countDocuments(filter),
      ]);
      total = count;
      destinations = hasUserCoords
        ? docs.map((d) => ({
            ...d,
            userDistanceKm: hasValidCoordinates(d.latitude, d.longitude)
              ? haversineDistanceKm(userLat, userLon, d.latitude, d.longitude)
              : null,
          }))
        : docs;
    }

    const countMatch = {};
    if (regionFilterValues) countMatch.region = { $in: regionFilterValues };
    const [rawPrimaryCounts, rawSecondaryCounts] = await Promise.all([
      Destination.aggregate([
        { $match: countMatch },
        { $group: { _id: '$category', count: { $sum: 1 } } },
      ]),
      Destination.aggregate([
        { $match: countMatch },
        { $unwind: '$secondaryCategories' },
        { $group: { _id: '$secondaryCategories', count: { $sum: 1 } } },
      ]),
    ]);
    const categoryCounts = {};
    for (const row of rawPrimaryCounts) {
      if (row._id) categoryCounts[row._id] = row.count;
    }
    for (const row of rawSecondaryCounts) {
      if (row._id) categoryCounts[row._id] = (categoryCounts[row._id] || 0) + row.count;
    }

    res.status(200).json({
      success: true,
      count: destinations.length,
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum),
      categoryCounts,
      destinations,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/destinations/:slug
 * Returns full destination detail, live Open-Meteo weather, nearby destinations
 * within 100 km, approved resorts in the area, and destination reviews.
 */
const getDestinationBySlug = async (req, res, next) => {
  try {
    const rawMaxDistance = req.query.maxDistance ?? req.query.radius;
    let requestedMaxDistance = null;
    if (rawMaxDistance !== undefined && String(rawMaxDistance).trim() !== '') {
      const parsed = Number(rawMaxDistance);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        return next(new AppError('maxDistance must be a positive number in kilometers.', 400));
      }
      requestedMaxDistance = parsed;
    }

    const stayGroupFilter =
      req.query.stayGroup && req.query.stayGroup !== 'All' ? String(req.query.stayGroup).trim() : '';
    const budgetFilter =
      req.query.budget && req.query.budget !== 'All' ? String(req.query.budget).trim().toLowerCase() : '';
    const minRatingFilter = Number(req.query.minRating) || 0;
    const minPriceRaw = req.query.minPrice;
    const maxPriceRaw = req.query.maxPrice;
    const minPriceFilter =
      minPriceRaw !== undefined && String(minPriceRaw).trim() !== '' ? Number(minPriceRaw) : null;
    const maxPriceFilter =
      maxPriceRaw !== undefined && String(maxPriceRaw).trim() !== '' ? Number(maxPriceRaw) : null;

    const destination = await Destination.findOne({ slug: req.params.slug }).lean();
    if (!destination) {
      return next(new AppError('Destination not found.', 404));
    }

    const destHasValidCoords = hasValidCoordinates(destination.latitude, destination.longitude);

    const [allOthers, approvedResorts, reviews, weather] = await Promise.all([
      Destination.find({ _id: { $ne: destination._id } })
        .select('name name_kn slug district region category image latitude longitude budget_level best_season')
        .lean(),
      Resort.find({
        approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
        isActive: true,
        hiddenByAdmin: { $ne: true },
        $or: [{ isSampleListing: { $ne: true } }, { bookable: true }],
      })
        .populate('destination', 'name slug')
        .lean(),
      Review.find({ destination: destination._id, isApproved: true })
        .populate('user', 'name avatar')
        .populate('booking', '_id bookingCode checkInDate checkOutDate')
        .populate('ownerReply.repliedBy', 'name')
        .sort({ createdAt: -1 })
        .limit(20)
        .lean(),
      destHasValidCoords
        ? getWeatherByCoords(destination.latitude, destination.longitude)
        : Promise.resolve(null),
    ]);

    const nearbyDestinations = (() => {
      if (!destHasValidCoords) return [];
      const seenSlugs = new Set([destination.slug]);
      const scored = [];
      for (const d of allOthers) {
        if (!d || !d.slug || seenSlugs.has(d.slug) || String(d._id) === String(destination._id)) {
          continue;
        }
        if (!hasValidCoordinates(d.latitude, d.longitude)) continue;
        const distanceKm = haversineDistanceKm(
          destination.latitude,
          destination.longitude,
          d.latitude,
          d.longitude
        );
        if (!Number.isFinite(distanceKm)) continue;
        seenSlugs.add(d.slug);
        scored.push({ ...d, distanceKm });
      }
      scored.sort((a, b) => a.distanceKm - b.distanceKm);
      const within100 = scored.filter((d) => d.distanceKm <= 100);
      if (within100.length >= 3) return within100.slice(0, 12);
      return scored.filter((d) => d.distanceKm <= 150).slice(0, 12);
    })();

    const discoveryRadiusKm =
      requestedMaxDistance !== null ? Math.max(requestedMaxDistance, 25) : 25;
    const { stays: discoveredStays, overpassStatus } = destHasValidCoords
      ? await osmDiscoveryService.discoverStaysForCoordinates(destination, {
          dbStays: approvedResorts,
          maxRadiusKm: discoveryRadiusKm,
        })
      : { stays: [], overpassStatus: 'invalid_coordinates' };

    const verifiedPool = approvedResorts.filter((r) => Number(r.startingPricePerNight) > 0);

    const allWithDistance = destHasValidCoords
      ? discoveredStays
          .filter(
            (r) =>
              (r.isSampleListing !== true || (r.isActive !== false && r.bookable === true)) &&
              hasValidCoordinates(r.latitude, r.longitude)
          )
          .map((r) => {
            const distanceKm = haversineDistanceKm(
              destination.latitude,
              destination.longitude,
              r.latitude,
              r.longitude
            );
            const normalizedStayGroup = r.stayGroup || inferStayGroup(r.propertyType);
            const osmUrl =
              r.osmUrl ||
              (r.source === 'OpenStreetMap'
                ? osmDiscoveryService.buildOsmUrl(r.osmType, r.osmId, r.sourceId)
                : '');

            // Ensure consistent three-level pricing (verified / estimate / none) even for live OSM stays
            let pricingPatch = {};
            if (Number(r.startingPricePerNight) > 0) {
              pricingPatch = {
                priceSource: 'verified',
                estimated: false,
                priceMin: null,
                priceMax: null,
              };
            } else if (!r.priceSource || (r.priceSource === 'none' && r.propertyType)) {
              const est = computeStayPriceEstimate(
                { propertyType: r.propertyType, latitude: r.latitude, longitude: r.longitude },
                verifiedPool
              );
              pricingPatch = {
                startingPricePerNight: null,
                priceSource: est.priceSource,
                estimated: est.estimated,
                priceMin: est.priceMin,
                priceMax: est.priceMax,
                priceBasis: est.priceBasis,
              };
            }

            return {
              ...r,
              ...pricingPatch,
              stayGroup: normalizedStayGroup,
              osmUrl,
              distanceKm,
              distancePlaceName: destination.name,
              nearestDestinationName: r.destination?.name || destination.name,
              isNearbyWidened: distanceKm > 15,
              nearbyLabel:
                distanceKm > 15
                  ? `Stays nearby (${distanceKm} km away)`
                  : `${distanceKm} km from ${destination.name}`,
            };
          })
          .filter((r) => Number.isFinite(r.distanceKm))
          .sort((a, b) => a.distanceKm - b.distanceKm)
      : [];

    // 1. ORDER OF OPERATIONS: Select nearby stays by DISTANCE ONLY first (5 -> 10 -> 15 -> 25 km).
    // Filters (type, budget, rating) MUST NEVER trigger a wider radius.
    const baseWithin5 = allWithDistance.filter((r) => r.distanceKm <= 5);
    const baseWithin10 = allWithDistance.filter((r) => r.distanceKm <= 10);
    const baseWithin15 = allWithDistance.filter((r) => r.distanceKm <= 15);
    const baseWithin25 = allWithDistance.filter((r) => r.distanceKm <= 25);

    let effectiveRadiusKm = 25;
    let radiusWidenedForLowCount = false;
    let noNearbyWithin25 = false;
    let baseNearbyResorts = baseWithin25;

    if (requestedMaxDistance !== null) {
      effectiveRadiusKm = requestedMaxDistance;
      baseNearbyResorts = allWithDistance.filter((r) => r.distanceKm <= requestedMaxDistance);
      noNearbyWithin25 = requestedMaxDistance >= 25 && baseNearbyResorts.length === 0;
    } else if (baseWithin5.length >= 3) {
      effectiveRadiusKm = 5;
      baseNearbyResorts = baseWithin5;
    } else if (baseWithin10.length >= 3) {
      effectiveRadiusKm = 10;
      radiusWidenedForLowCount = true;
      baseNearbyResorts = baseWithin10;
    } else if (baseWithin15.length >= 3) {
      effectiveRadiusKm = 15;
      radiusWidenedForLowCount = true;
      baseNearbyResorts = baseWithin15;
    } else if (baseWithin25.length > 0) {
      effectiveRadiusKm = 25;
      radiusWidenedForLowCount = true;
      baseNearbyResorts = baseWithin25;
    } else {
      effectiveRadiusKm = 25;
      baseNearbyResorts = [];
      noNearbyWithin25 = true;
    }

    // 2. Apply attribute filters (type, budget, rating) ONLY to the already-selected nearby list
    const matchesStayAttributes = (r) => {
      if (stayGroupFilter && (r.stayGroup || inferStayGroup(r.propertyType)) !== stayGroupFilter) {
        return false;
      }
      if (budgetFilter && r.budgetLevel !== budgetFilter) return false;
      if (minRatingFilter > 0 && (r.averageRating || 0) < minRatingFilter) return false;

      const hasMinPrice = Number.isFinite(minPriceFilter) && minPriceFilter > 0;
      const hasMaxPrice = Number.isFinite(maxPriceFilter) && maxPriceFilter >= 0;
      if (hasMinPrice || hasMaxPrice) {
        const verifiedPrice = Number(r.startingPricePerNight);
        const estMin = r.priceSource === 'estimate' ? Number(r.priceMin) : NaN;
        const effectivePrice =
          Number.isFinite(verifiedPrice) && verifiedPrice > 0
            ? verifiedPrice
            : Number.isFinite(estMin) && estMin > 0
            ? estMin
            : null;
        if (effectivePrice === null) return false;
        if (hasMinPrice && effectivePrice < minPriceFilter) return false;
        if (hasMaxPrice && effectivePrice > maxPriceFilter) return false;
      }
      return true;
    };

    const nearbyResorts = baseNearbyResorts.filter(matchesStayAttributes);
    const closestBeyond25 =
      noNearbyWithin25 && requestedMaxDistance === null
        ? allWithDistance.filter(matchesStayAttributes).slice(0, 8)
        : [];

    res.status(200).json({
      success: true,
      destination,
      weather,
      nearbyDestinations,
      nearbyResorts: nearbyResorts.slice(0, 500),
      closestBeyond25,
      staySearchMeta: {
        effectiveRadiusKm,
        radiusWidenedForLowCount,
        requestedMaxDistanceKm: requestedMaxDistance,
        beyond25Fallback: false,
        noNearbyWithin5: baseWithin5.length === 0,
        noNearbyWithin25,
        overpassStatus,
        totalWithin5: baseWithin5.length,
        totalWithin10: baseWithin10.length,
        totalWithin15: baseWithin15.length,
        totalWithin25: baseWithin25.length,
        referenceCoordinates: destHasValidCoords
          ? { latitude: destination.latitude, longitude: destination.longitude }
          : null,
      },
      reviews,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/districts
 * Returns all 31 Karnataka districts enriched with destination & resort counts.
 */
const listAllDistricts = async (_req, res, next) => {
  try {
    const [destCounts, resortCounts] = await Promise.all([
      Destination.aggregate([{ $group: { _id: '$district', count: { $sum: 1 } } }]),
      Resort.aggregate([
        {
          $match: {
            approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
            isActive: true,
            $or: [{ isSampleListing: { $ne: true } }, { bookable: true }],
          },
        },
        { $group: { _id: '$district', count: { $sum: 1 } } },
      ]),
    ]);

    const destMap = new Map(destCounts.map((c) => [c._id, c.count]));
    const resortMap = new Map(resortCounts.map((c) => [c._id, c.count]));

    const districts = DISTRICTS_MASTER.map((d) => ({
      ...d,
      destinationCount: destMap.get(d.district) || 0,
      resortCount: resortMap.get(d.district) || 0,
    }));

    res.status(200).json({
      success: true,
      count: districts.length,
      districts,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/districts/:name
 * Returns a single district profile, its destinations, approved resorts,
 * and nearby attractions within 100 km (crucial for districts like Haveri/Yadgir).
 */
const getDistrictDetail = async (req, res, next) => {
  try {
    const param = decodeURIComponent(req.params.name).toLowerCase();
    const districtObj = DISTRICTS_MASTER.find(
      (d) =>
        d.district.toLowerCase() === param ||
        (d.aliases || []).some((a) => a.toLowerCase() === param)
    );

    if (!districtObj) {
      return next(new AppError('Karnataka district not found.', 404));
    }

    const [destinations, dbResorts, allDestinations] = await Promise.all([
      Destination.find({ district: districtObj.district }).lean(),
      Resort.find({
        district: districtObj.district,
        approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
        isActive: true,
        $or: [{ isSampleListing: { $ne: true } }, { bookable: true }],
      }).lean(),
      Destination.find({ district: { $ne: districtObj.district } }).lean(),
    ]);

    const resorts =
      dbResorts.length > 0 || process.env.NODE_ENV === 'test'
        ? dbResorts
        : osmDiscoveryService.listSnapshotStays({ district: districtObj.district }).slice(0, 60);

    const nearbyDestinations = allDestinations
      .map((d) => ({
        ...d,
        distanceKm: haversineDistanceKm(
          districtObj.latitude,
          districtObj.longitude,
          d.latitude,
          d.longitude
        ),
      }))
      .filter((d) => d.distanceKm <= 100)
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, 8);

    res.status(200).json({
      success: true,
      district: districtObj,
      destinations,
      resorts,
      nearbyDestinations,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/weather?lat=...&lon=...
 * Open-Meteo weather proxy endpoint.
 */
const getWeather = async (req, res, next) => {
  try {
    const lat = parseFloat(req.query.lat);
    const lon = parseFloat(req.query.lon);
    if (Number.isNaN(lat) || Number.isNaN(lon)) {
      return next(new AppError('Valid lat and lon query parameters are required.', 400));
    }
    const weather = await getWeatherByCoords(lat, lon);
    res.status(200).json({ success: true, weather });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  listDestinations,
  getDestinationBySlug,
  listAllDistricts,
  getDistrictDetail,
  getWeather,
};
