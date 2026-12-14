// ==============================================================================
// Smart Region Search Controller
// Powers fuzzy English/Kannada autocomplete, district/taluk resolution,
// Haversine 50-100km radius sorting, filter chips, and region fallbacks.
// ==============================================================================
const Destination = require('../models/Destination');
const Resort = require('../models/Resort');
const { DISTRICTS_MASTER, TALUKS_TOWNS } = require('../data/districts');
const {
  RESORT_APPROVAL_STATUS,
  KARNATAKA_REGIONS,
  inferStayGroup,
  normalizeRegionForFilter,
  normalizeCategoryForFilter,
} = require('../config/constants');
const { haversineDistanceKm, hasValidCoordinates } = require('../utils/haversine');
const { scoreCandidateMatch, normalizeText } = require('../utils/fuzzySearch');
const osmDiscoveryService = require('../services/osmDiscoveryService');

/**
 * Apply optional filter chips (category, budget, season, region) to a destination list.
 */
const applyDestinationFilters = (list, { category, budget, season, region, offbeat }) => {
  const regionAllowed = normalizeRegionForFilter(region);
  const categoryAllowed = normalizeCategoryForFilter(category);

  return list.filter((d) => {
    if (regionAllowed && !regionAllowed.includes(d.region)) return false;
    if (
      offbeat &&
      !d.isOffbeat &&
      d.category !== 'Offbeat' &&
      d.category !== 'Offbeat Destinations'
    ) {
      return false;
    }
    if (categoryAllowed) {
      if (
        categoryAllowed.includes('Offbeat Destinations') ||
        categoryAllowed.includes('Offbeat')
      ) {
        if (
          !d.isOffbeat &&
          d.category !== 'Offbeat' &&
          d.category !== 'Offbeat Destinations'
        ) {
          return false;
        }
      } else if (!categoryAllowed.some((c) => c.toLowerCase() === String(d.category || '').toLowerCase())) {
        return false;
      }
    }
    if (budget && String(d.budget_level || '').toLowerCase() !== budget.toLowerCase()) return false;
    if (
      season &&
      String(d.best_season || '').toLowerCase() !== season.toLowerCase() &&
      d.best_season !== 'All Year'
    ) {
      return false;
    }
    return true;
  });
};

/**
 * Find best-matching macro-region name ("North Karnataka" or "South Karnataka").
 */
const guessNearestRegion = (query) => {
  let bestRegion = 'South Karnataka';
  let bestScore = 0;

  for (const reg of KARNATAKA_REGIONS) {
    const score = scoreCandidateMatch(query, [reg]);
    if (score > bestScore) {
      bestScore = score;
      bestRegion = reg;
    }
  }
  if (bestRegion === 'North Karnataka') return 'North Karnataka';
  return 'South Karnataka';
};

/**
 * GET /api/search/autocomplete?q=...
 * Fuzzy autocomplete across destinations (English + Kannada + aliases),
 * 31 districts, major taluks/towns, and approved resorts.
 */
const autocomplete = async (req, res, next) => {
  try {
    const q = (req.query.q || '').trim();
    if (!q) {
      // Return popular featured suggestions when query is empty
      const featured = await Destination.find({ isFeatured: true })
        .limit(8)
        .select('name name_kn slug district region category image');
      return res.status(200).json({
        success: true,
        suggestions: featured.map((d) => ({
          type: 'destination',
          id: d._id,
          name: d.name,
          name_kn: d.name_kn,
          slug: d.slug,
          district: d.district,
          region: d.region,
          category: d.category,
          image: d.image,
          score: 100,
        })),
      });
    }

    const [destinations, resorts] = await Promise.all([
      Destination.find().select('name name_kn alternateNames slug district taluk region category image'),
      Resort.find({ approvalStatus: RESORT_APPROVAL_STATUS.APPROVED, isActive: true, hiddenByAdmin: { $ne: true } }).select(
        'name slug district region propertyType startingPricePerNight'
      ),
    ]);

    const candidates = [];

    for (const dest of destinations) {
      const score = scoreCandidateMatch(q, [
        dest.name,
        dest.name_kn,
        ...(dest.alternateNames || []),
        dest.taluk,
      ]);
      if (score >= 52) {
        candidates.push({
          type: 'destination',
          id: dest._id,
          name: dest.name,
          name_kn: dest.name_kn,
          slug: dest.slug,
          district: dest.district,
          region: dest.region,
          category: dest.category,
          image: dest.image,
          score,
        });
      }
    }

    for (const dist of DISTRICTS_MASTER) {
      const score = scoreCandidateMatch(q, [dist.district, dist.name_kn, ...(dist.aliases || [])]);
      if (score >= 55) {
        candidates.push({
          type: 'district',
          name: `${dist.district} District`,
          rawName: dist.district,
          name_kn: dist.name_kn,
          district: dist.district,
          region: dist.region,
          score: score - 2, // Slight tie-breaker preference for exact attractions
        });
      }
    }

    for (const town of TALUKS_TOWNS) {
      const score = scoreCandidateMatch(q, [town.name, town.name_kn, ...(town.aliases || [])]);
      if (score >= 58) {
        candidates.push({
          type: 'town',
          name: town.name,
          rawName: town.name,
          name_kn: town.name_kn,
          district: town.district,
          region: town.region,
          score: score - 3,
        });
      }
    }

    for (const resort of resorts) {
      const score = scoreCandidateMatch(q, [resort.name, resort.district]);
      if (score >= 58) {
        candidates.push({
          type: 'resort',
          id: resort._id,
          name: resort.name,
          slug: resort.slug,
          district: resort.district,
          region: resort.region,
          propertyType: resort.propertyType,
          startingPricePerNight: resort.startingPricePerNight,
          score: score - 1,
        });
      }
    }

    // Deduplicate and return top 10 sorted by score
    candidates.sort((a, b) => b.score - a.score);
    const seen = new Set();
    const suggestions = [];
    for (const item of candidates) {
      const key = `${item.type}:${normalizeText(item.rawName || item.name)}`;
      if (!seen.has(key)) {
        seen.add(key);
        suggestions.push(item);
      }
      if (suggestions.length >= 10) break;
    }

    res.status(200).json({
      success: true,
      query: q,
      suggestions,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/search?q=...&category=...&distance=100&budget=...&season=...&region=...
 * Smart region search:
 *  (a) the searched place itself
 *  (b) other attractions in the same district
 *  (c) attractions and resorts within 50-100 km sorted by Haversine distance
 * Falls back cleanly to nearest region when no exact match exists.
 */
const smartSearch = async (req, res, next) => {
  try {
    const q = (req.query.q || '').trim();
    const category = (req.query.category || '').trim();
    const budget = (req.query.budget || '').trim();
    const season = (req.query.season || '').trim();
    const regionFilter = (req.query.region || '').trim();
    const offbeatOnly = req.query.offbeat === 'true';
    const minPriceRaw = req.query.minPrice;
    const maxPriceRaw = req.query.maxPrice;
    const minPriceNum =
      minPriceRaw !== undefined && String(minPriceRaw).trim() !== '' ? Number(minPriceRaw) : null;
    const maxPriceNum =
      maxPriceRaw !== undefined && String(maxPriceRaw).trim() !== '' ? Number(maxPriceRaw) : null;
    const hasCustomPrice =
      (Number.isFinite(minPriceNum) && minPriceNum > 0) ||
      (Number.isFinite(maxPriceNum) && maxPriceNum >= 0);
    const stayMatchesBudget = (r) => {
      if (budget && r.budgetLevel !== budget.toLowerCase()) return false;
      if (hasCustomPrice) {
        const p = Number(r.startingPricePerNight);
        if (!Number.isFinite(p) || p <= 0) return false;
        if (Number.isFinite(minPriceNum) && minPriceNum > 0 && p < minPriceNum) return false;
        if (Number.isFinite(maxPriceNum) && maxPriceNum >= 0 && p > maxPriceNum) return false;
      }
      return true;
    };
    const regionAllowed = normalizeRegionForFilter(regionFilter);
    const hasExplicitDistance = req.query.distance !== undefined && req.query.distance !== '';
    const maxDistanceKm = Math.min(Math.max(parseInt(req.query.distance, 10) || 100, 5), 250);

    const [allDestinations, allApprovedResorts] = await Promise.all([
      Destination.find().lean(),
      Resort.find({
        approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
        isActive: true,
        hiddenByAdmin: { $ne: true },
        $or: [{ isSampleListing: { $ne: true } }, { bookable: true }],
      }).lean(),
    ]);

    // Filter-only browse mode when no search query text is supplied
    if (!q) {
      const filteredDest = applyDestinationFilters(allDestinations, {
        category,
        budget,
        season,
        region: regionFilter,
        offbeat: offbeatOnly,
      });
      let filteredResorts = allApprovedResorts.filter((r) => {
        if (regionAllowed && !regionAllowed.includes(r.region)) return false;
        if (!stayMatchesBudget(r)) return false;
        return true;
      });
      if (filteredResorts.length === 0 && process.env.NODE_ENV !== 'test' && !budget && !hasCustomPrice) {
        filteredResorts = osmDiscoveryService
          .listSnapshotStays({ region: regionFilter })
          .slice(0, 60);
      }

      return res.status(200).json({
        success: true,
        query: '',
        noExactMatch: false,
        fallbackMessage: '',
        centerPoint: null,
        exactMatches: filteredDest,
        sameDistrict: [],
        nearby: [],
        resorts: filteredResorts,
        totalCount: filteredDest.length,
      });
    }

    // Score Destinations
    const scoredDestinations = allDestinations
      .map((d) => ({
        doc: d,
        score: scoreCandidateMatch(q, [d.name, d.name_kn, ...(d.alternateNames || []), d.taluk]),
      }))
      .filter((item) => item.score >= 56)
      .sort((a, b) => b.score - a.score);

    // Score Districts
    const scoredDistricts = DISTRICTS_MASTER.map((d) => ({
      doc: d,
      score: scoreCandidateMatch(q, [d.district, d.name_kn, ...(d.aliases || [])]),
    }))
      .filter((item) => item.score >= 58)
      .sort((a, b) => b.score - a.score);

    // Score Taluks/Towns
    const scoredTowns = TALUKS_TOWNS.map((t) => ({
      doc: t,
      score: scoreCandidateMatch(q, [t.name, t.name_kn, ...(t.aliases || [])]),
    }))
      .filter((item) => item.score >= 58)
      .sort((a, b) => b.score - a.score);

    const topDest = scoredDestinations[0];
    const topDistrict = scoredDistricts[0];
    const topTown = scoredTowns[0];

    let centerPoint = null;
    let exactMatches = [];
    let noExactMatch = false;
    let fallbackMessage = '';

    // Pick best resolution: Destination > District > Town
    const bestScore = Math.max(topDest?.score || 0, topDistrict?.score || 0, topTown?.score || 0);

    if (bestScore > 0 && topDest && topDest.score >= (topDistrict?.score || 0) - 2 && topDest.score >= (topTown?.score || 0)) {
      const matched = topDest.doc;
      centerPoint = {
        type: 'destination',
        name: matched.name,
        name_kn: matched.name_kn,
        slug: matched.slug,
        district: matched.district,
        region: matched.region,
        latitude: matched.latitude,
        longitude: matched.longitude,
      };
      exactMatches = [{ ...matched, distanceKm: 0, matchScore: topDest.score }];
    } else if (bestScore > 0 && topDistrict && topDistrict.score >= (topTown?.score || 0)) {
      const dist = topDistrict.doc;
      centerPoint = {
        type: 'district',
        name: dist.district,
        name_kn: dist.name_kn,
        district: dist.district,
        region: dist.region,
        latitude: dist.latitude,
        longitude: dist.longitude,
      };
    } else if (bestScore > 0 && topTown) {
      const town = topTown.doc;
      centerPoint = {
        type: 'town',
        name: town.name,
        name_kn: town.name_kn,
        district: town.district,
        region: town.region,
        latitude: town.latitude,
        longitude: town.longitude,
      };
    }

    // Case 1: Center resolved to a Karnataka destination, district, or town
    if (centerPoint) {
      const exactIds = new Set(exactMatches.map((d) => String(d._id)));

      const centerValid = hasValidCoordinates(centerPoint.latitude, centerPoint.longitude);

      const withDistances = centerValid
        ? allDestinations
            .filter((d) => !exactIds.has(String(d._id)) && hasValidCoordinates(d.latitude, d.longitude))
            .map((d) => ({
              ...d,
              distanceKm: haversineDistanceKm(
                centerPoint.latitude,
                centerPoint.longitude,
                d.latitude,
                d.longitude
              ),
            }))
        : [];

      const filteredOthers = applyDestinationFilters(withDistances, {
        category,
        budget,
        season,
        region: regionFilter,
        offbeat: offbeatOnly,
      });

      // (b) Other attractions in the same district
      const sameDistrict = filteredOthers
        .filter((d) => d.district === centerPoint.district)
        .sort((a, b) => a.distanceKm - b.distanceKm);

      const sameDistrictIds = new Set(sameDistrict.map((d) => String(d._id)));

      // (c) Attractions within 50-100km (or requested maxDistanceKm) outside the district
      const nearby = filteredOthers
        .filter((d) => !sameDistrictIds.has(String(d._id)) && d.distanceKm <= maxDistanceKm)
        .sort((a, b) => a.distanceKm - b.distanceKm);

      // Discover destination-specific genuine accommodations within maxDistanceKm (sorted nearest first)
      const discoveryRadiusKm = Math.min(maxDistanceKm, 25);
      const { stays: osmNearCenter } = centerValid
        ? await osmDiscoveryService.discoverStaysForCoordinates(centerPoint, {
            dbStays: allApprovedResorts,
            maxRadiusKm: discoveryRadiusKm,
          })
        : { stays: [] };

      const snapshotExtended =
        centerValid &&
        maxDistanceKm > 25 &&
        process.env.NODE_ENV !== 'test' &&
        !allApprovedResorts.some((r) => r.source === 'OpenStreetMap')
          ? osmDiscoveryService.getSnapshotStaysNear(
              centerPoint.latitude,
              centerPoint.longitude,
              maxDistanceKm
            )
          : [];

      const candidateResorts = osmDiscoveryService.deduplicateStays([
        ...allApprovedResorts,
        ...osmNearCenter,
        ...snapshotExtended,
      ]);

      const nearbyResorts = centerValid
        ? candidateResorts
            .filter(
              (r) =>
                (r.isSampleListing !== true || (r.isActive !== false && r.bookable === true)) &&
                hasValidCoordinates(r.latitude, r.longitude)
            )
            .map((r) => {
              const distanceKm = haversineDistanceKm(
                centerPoint.latitude,
                centerPoint.longitude,
                r.latitude,
                r.longitude
              );
              return {
                ...r,
                stayGroup: r.stayGroup || inferStayGroup(r.propertyType),
                distancePlaceName: centerPoint.name,
                distanceKm,
                isNearbyWidened: distanceKm > 15,
              };
            })
            .filter((r) => {
              if (!Number.isFinite(r.distanceKm) || r.distanceKm > maxDistanceKm) return false;
              if (!stayMatchesBudget(r)) return false;
              if (regionAllowed && !regionAllowed.includes(r.region)) return false;
              return true;
            })
            .sort((a, b) => a.distanceKm - b.distanceKm || Number(Boolean(b.bookable)) - Number(Boolean(a.bookable)))
            .slice(0, 120)
        : [];

      // If town (e.g. Haveri) has no exact attractions in district, enrich with region highlights if nearby is sparse
      let regionalPopular = [];
      if (exactMatches.length === 0 && sameDistrict.length === 0) {
        noExactMatch = true;
        fallbackMessage =
          nearby.length > 0
            ? `No exact attraction match for "${q}" — resolved to ${centerPoint.district} District (${centerPoint.region}). Showing attractions within ${maxDistanceKm} km.`
            : `No exact match for "${q}" — showing popular places in ${centerPoint.region}.`;

        if (nearby.length < 4) {
          const nearbyIds = new Set(nearby.map((d) => String(d._id)));
          regionalPopular = applyDestinationFilters(
            withDistances.filter(
              (d) => d.region === centerPoint.region && !nearbyIds.has(String(d._id))
            ),
            { category, budget, season, region: regionFilter }
          )
            .sort((a, b) => a.distanceKm - b.distanceKm)
            .slice(0, 8);
        }
      }

      const finalNearby = [...nearby, ...regionalPopular];

      return res.status(200).json({
        success: true,
        query: q,
        noExactMatch,
        fallbackMessage,
        distanceKm: maxDistanceKm,
        centerPoint,
        exactMatches,
        sameDistrict,
        nearby: finalNearby,
        resorts: nearbyResorts,
        totalCount: exactMatches.length + sameDistrict.length + finalNearby.length,
      });
    }

    // Case 2: No exact match at all -> Fall back to popular destinations in nearest region;
    // never dump unrelated accommodations without distance calculation.
    const fallbackRegion = regionFilter || guessNearestRegion(q);
    noExactMatch = true;
    fallbackMessage = `No exact match for "${q}", showing popular places near ${fallbackRegion}`;

    const regionalDestinations = applyDestinationFilters(
      allDestinations.filter((d) => d.region === fallbackRegion),
      { category, budget, season, region: '' }
    ).sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured) || b.averageRating - a.averageRating);

    const regionalResorts = [];

    const anchor = regionalDestinations[0] || allDestinations[0];
    return res.status(200).json({
      success: true,
      query: q,
      noExactMatch,
      fallbackMessage,
      distanceKm: maxDistanceKm,
      centerPoint: anchor
        ? {
            type: 'region',
            name: fallbackRegion,
            district: anchor.district,
            region: fallbackRegion,
            latitude: anchor.latitude,
            longitude: anchor.longitude,
          }
        : null,
      exactMatches: [],
      sameDistrict: [],
      nearby: regionalDestinations.slice(0, 12),
      resorts: regionalResorts,
      totalCount: Math.min(regionalDestinations.length, 12),
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  autocomplete,
  smartSearch,
};
