// ==============================================================================
// Destinations, Districts & Weather Controller
// Serves filterable destination grids, destination detail pages (with weather,
// nearby places, local resorts, reviews), and all 31 Karnataka districts.
// ==============================================================================
const Destination = require('../models/Destination');
const Resort = require('../models/Resort');
const Review = require('../models/Review');
const { DISTRICTS_MASTER } = require('../data/districts');
const { RESORT_APPROVAL_STATUS } = require('../config/constants');
const { haversineDistanceKm } = require('../utils/haversine');
const { getWeatherByCoords } = require('../services/weatherService');
const { AppError } = require('../middleware/errorHandler');

/**
 * GET /api/destinations
 * Filter by region, category, budget_level, best_season, district, featured, or text q.
 */
const listDestinations = async (req, res, next) => {
  try {
    const { region, category, budget, season, district, featured, offbeat, q, page = 1, limit = 24 } =
      req.query;

    const filter = {};
    if (region) filter.region = region;
    if (budget) filter.budget_level = budget;
    if (district) filter.district = district;
    if (featured === 'true') filter.isFeatured = true;
    if (season) {
      filter.best_season = { $in: [season, 'All Year'] };
    }

    const andConditions = [];
    if (offbeat === 'true' || (category && category.toLowerCase() === 'offbeat')) {
      andConditions.push({ $or: [{ isOffbeat: true }, { category: 'Offbeat' }] });
    } else if (category) {
      filter.category = category;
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

    const [destinations, total] = await Promise.all([
      Destination.find(filter)
        .sort({ isFeatured: -1, averageRating: -1, name: 1 })
        .skip(skip)
        .limit(limitNum)
        .lean(),
      Destination.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      count: destinations.length,
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum),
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
    const destination = await Destination.findOne({ slug: req.params.slug }).lean();
    if (!destination) {
      return next(new AppError('Destination not found.', 404));
    }

    const [allOthers, approvedResorts, reviews, weather] = await Promise.all([
      Destination.find({ _id: { $ne: destination._id } })
        .select('name name_kn slug district region category image latitude longitude budget_level best_season')
        .lean(),
      Resort.find({ approvalStatus: RESORT_APPROVAL_STATUS.APPROVED, isActive: true })
        .populate('destination', 'name slug')
        .lean(),
      Review.find({ destination: destination._id, isApproved: true })
        .populate('user', 'name avatar')
        .sort({ createdAt: -1 })
        .limit(20)
        .lean(),
      getWeatherByCoords(destination.latitude, destination.longitude),
    ]);

    const nearbyDestinations = allOthers
      .map((d) => ({
        ...d,
        distanceKm: haversineDistanceKm(
          destination.latitude,
          destination.longitude,
          d.latitude,
          d.longitude
        ),
      }))
      .filter((d) => d.distanceKm <= 100)
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, 8);

    const allWithDistance = approvedResorts
      .map((r) => {
        const distanceKm = haversineDistanceKm(
          destination.latitude,
          destination.longitude,
          r.latitude,
          r.longitude
        );
        return {
          ...r,
          distanceKm,
          nearestDestinationName: r.destination?.name || destination.name,
          isNearbyWidened: distanceKm > 25,
          nearbyLabel:
            distanceKm > 25
              ? `Stays nearby (${distanceKm} km away)`
              : `${distanceKm} km from ${destination.name}`,
        };
      })
      .sort((a, b) => a.distanceKm - b.distanceKm);

    const within25 = allWithDistance.filter((r) => r.distanceKm <= 25);
    const within50 = allWithDistance.filter((r) => r.distanceKm <= 50);
    const within100 = allWithDistance.filter((r) => r.distanceKm <= 100);

    const effectiveRadiusKm =
      within25.length >= 3 ? 25 : within50.length >= 3 ? 50 : 100;

    res.status(200).json({
      success: true,
      destination,
      weather,
      nearbyDestinations,
      nearbyResorts: within100.slice(0, 60),
      staySearchMeta: {
        effectiveRadiusKm,
        totalWithin25: within25.length,
        totalWithin50: within50.length,
        totalWithin100: within100.length,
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
        { $match: { approvalStatus: RESORT_APPROVAL_STATUS.APPROVED, isActive: true } },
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

    const [destinations, resorts, allDestinations] = await Promise.all([
      Destination.find({ district: districtObj.district }).lean(),
      Resort.find({
        district: districtObj.district,
        approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
        isActive: true,
      }).lean(),
      Destination.find({ district: { $ne: districtObj.district } }).lean(),
    ]);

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
