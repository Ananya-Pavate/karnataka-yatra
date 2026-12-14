// ==============================================================================
// Resort Controller
// Handles public resort discovery, detail view with rooms & reviews,
// owner property creation/editing, and admin approval/rejection.
// ==============================================================================
const Resort = require('../models/Resort');
const Destination = require('../models/Destination');
const Room = require('../models/Room');
const Review = require('../models/Review');
const User = require('../models/User');
const { RESORT_APPROVAL_STATUS, ROLES, normalizeRegionForFilter } = require('../config/constants');
const { haversineDistanceKm, hasValidCoordinates } = require('../utils/haversine');
const { AppError } = require('../middleware/errorHandler');
const notificationService = require('../services/notificationService');
const osmDiscoveryService = require('../services/osmDiscoveryService');
const { checkStayRequestAvailability } = require('../services/availabilityService');
const { getStayNightKeys, toUtcMidnight } = require('../utils/priceCalculator');
const { resolveStayReadOnly, extractSourceId, isValidObjectId } = require('../services/resortResolver');
const { releaseExpiredPendingBookings } = require('../services/bookingCleanupJob');
const { processAndUploadOwnerPhotos, MAX_PHOTOS_PER_STAY } = require('../services/cloudinaryUploadService');

const slugify = (text) =>
  String(text)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '');

/**
 * GET /api/resorts
 * Public listing of approved, active resorts with region/district/budget/type filters.
 */
const listResorts = async (req, res, next) => {
  try {
    const {
      region,
      district,
      destinationSlug,
      destination,
      budget,
      propertyType,
      stayGroup,
      listingStatus,
      bookable,
      featured,
      q,
      budgetPerNight,
      minPrice,
      maxPrice,
      minRating,
      sort,
      page = 1,
      limit = 20,
    } = req.query;

    const filter = {
      approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
      isActive: true,
      hiddenByAdmin: { $ne: true },
      $and: [
        { $or: [{ isSampleListing: { $ne: true } }, { bookable: true }] },
      ],
    };

    const regionValues = normalizeRegionForFilter(region);
    if (regionValues) filter.region = { $in: regionValues };
    if (district) filter.district = district;
    if (budget) filter.budgetLevel = budget;
    if (propertyType) filter.propertyType = propertyType;
    if (stayGroup) filter.stayGroup = stayGroup;
    if (listingStatus) filter.listingStatus = listingStatus;
    if (bookable === 'true') filter.bookable = true;
    if (bookable === 'false') filter.bookable = false;
    if (featured === 'true') filter.isFeatured = true;

    const parsePriceParam = (raw) => {
      if (raw === undefined || raw === null) return null;
      const cleaned = String(raw).replace(/[₹,\s]/g, '').trim();
      if (cleaned === '') return null;
      const num = Number(cleaned);
      return Number.isFinite(num) && num >= 0 ? num : null;
    };

    const minPriceNum = parsePriceParam(minPrice);
    const maxPriceNum = parsePriceParam(budgetPerNight !== undefined ? budgetPerNight : maxPrice);
    const hasMin = minPriceNum !== null && minPriceNum > 0;
    const hasMax = maxPriceNum !== null && maxPriceNum > 0;
    const isSingleBudgetMode = budgetPerNight !== undefined && !hasMin && hasMax;
    const hideUnpriced = String(req.query.hideUnpriced || '').toLowerCase() === 'true';

    if (isSingleBudgetMode) {
      filter.$and.push({
        $or: [
          { startingPricePerNight: { $gt: 0, $lte: maxPriceNum } },
          { priceSource: 'estimate', priceMin: { $gt: 0, $lte: maxPriceNum } },
        ],
      });
    } else if (hasMin || hasMax) {
      const priceCond = { $gt: 0 };
      if (hasMin) priceCond.$gte = minPriceNum;
      if (hasMax) priceCond.$lte = maxPriceNum;
      filter.startingPricePerNight = priceCond;
    } else if (hideUnpriced) {
      filter.$and.push({
        $or: [
          { startingPricePerNight: { $gt: 0 } },
          { priceSource: 'estimate', priceMin: { $gt: 0 } },
        ],
      });
    }

    const minRatingNum = Number(minRating);
    if (Number.isFinite(minRatingNum) && minRatingNum > 0) {
      filter.averageRating = { $gte: minRatingNum };
    }

    if (q) {
      filter.$and.push({
        $or: [
          { name: { $regex: q, $options: 'i' } },
          { district: { $regex: q, $options: 'i' } },
          { address: { $regex: q, $options: 'i' } },
        ],
      });
    }

    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const limitNum = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 60);

    const getEffectiveMinPrice = (stay) => {
      const verified = Number(stay?.startingPricePerNight);
      if (Number.isFinite(verified) && verified > 0) return verified;
      if (stay?.priceSource === 'estimate' && Number(stay?.priceMin) > 0) return Number(stay.priceMin);
      return Number.MAX_SAFE_INTEGER;
    };

    const sortStaysArray = (arr, sortKey) => {
      const key = String(sortKey || '').toLowerCase();
      return [...arr].sort((a, b) => {
        if (key === 'price_asc') {
          const pa = getEffectiveMinPrice(a);
          const pb = getEffectiveMinPrice(b);
          return pa - pb || (a.distanceKm ?? 0) - (b.distanceKm ?? 0);
        }
        if (key === 'price_desc') {
          const pa = Number(a.startingPricePerNight) > 0 ? Number(a.startingPricePerNight) : (Number(a.priceMax) || 0);
          const pb = Number(b.startingPricePerNight) > 0 ? Number(b.startingPricePerNight) : (Number(b.priceMax) || 0);
          return pb - pa || (a.distanceKm ?? 0) - (b.distanceKm ?? 0);
        }
        if (key === 'rating') {
          return (b.averageRating || 0) - (a.averageRating || 0) || (a.distanceKm ?? 0) - (b.distanceKm ?? 0);
        }
        return (
          (a.distanceKm ?? Number.MAX_SAFE_INTEGER) - (b.distanceKm ?? Number.MAX_SAFE_INTEGER) ||
          Number(Boolean(b.bookable)) - Number(Boolean(a.bookable))
        );
      });
    };

    const destKey = String(destinationSlug || destination || '').trim();
    if (destKey) {
      const destDoc = await Destination.findOne({ slug: destKey }).lean();
      if (!destDoc || !hasValidCoordinates(destDoc.latitude, destDoc.longitude)) {
        return res.status(200).json({
          success: true,
          count: 0,
          total: 0,
          page: pageNum,
          totalPages: 0,
          resorts: [],
        });
      }
      if (regionValues && !regionValues.includes(destDoc.region)) {
        return res.status(200).json({
          success: true,
          count: 0,
          total: 0,
          page: pageNum,
          totalPages: 0,
          resorts: [],
        });
      }

      // Enforce destination's own region so nearby-town expansion never crosses regions
      const destFilter = { ...filter, region: destDoc.region };
      const matchingDb = await Resort.find(destFilter)
        .populate('destination', 'name name_kn slug')
        .lean();

      const scored = matchingDb
        .filter((r) => hasValidCoordinates(r.latitude, r.longitude))
        .map((r) => {
          const distanceKm = haversineDistanceKm(
            destDoc.latitude,
            destDoc.longitude,
            r.latitude,
            r.longitude
          );
          return {
            ...r,
            distanceKm,
            distancePlaceName: destDoc.name,
            nearestDestinationName: r.destination?.name || destDoc.name,
          };
        })
        .filter((r) => Number.isFinite(r.distanceKm));

      // ORDER OF OPERATIONS: Restrict to stays within 25 km by distance FIRST;
      // filters (budget, type, rating) must NEVER widen the search radius.
      const within25 = scored.filter((r) => r.distanceKm <= 25);
      const effectiveRadiusKm = 25;
      const widenedToNearbyTowns = false;
      const selected = within25;

      const effectiveDestSort = sort || (hasMax ? 'price_asc' : 'distance');
      const sortedNear = sortStaysArray(selected, effectiveDestSort);
      const totalNear = sortedNear.length;
      const paged = sortedNear.slice((pageNum - 1) * limitNum, pageNum * limitNum);

      return res.status(200).json({
        success: true,
        count: paged.length,
        total: totalNear,
        page: pageNum,
        totalPages: Math.ceil(totalNear / limitNum),
        effectiveRadiusKm,
        widenedToNearbyTowns,
        selectedDestination: {
          name: destDoc.name,
          slug: destDoc.slug,
          region: destDoc.region,
          district: destDoc.district,
        },
        resorts: paged,
      });
    }

    let dbResorts;
    let dbTotal;
    if (sort === 'price_asc' || isSingleBudgetMode || (!sort && hasMax)) {
      const allMatched = await Resort.find(filter)
        .populate('destination', 'name name_kn slug')
        .lean();
      allMatched.sort((a, b) => {
        const pa = getEffectiveMinPrice(a);
        const pb = getEffectiveMinPrice(b);
        if (pa !== pb) return pa - pb;
        // Prefer verified prices over estimates at identical effective price, then photographed stays
        const va = Number(a.startingPricePerNight) > 0 ? 0 : 1;
        const vb = Number(b.startingPricePerNight) > 0 ? 0 : 1;
        if (va !== vb) return va - vb;
        const ia = a.images?.[0]?.url ? 0 : 1;
        const ib = b.images?.[0]?.url ? 0 : 1;
        return ia - ib || String(a.name || '').localeCompare(String(b.name || ''));
      });
      dbTotal = allMatched.length;
      dbResorts = allMatched.slice((pageNum - 1) * limitNum, pageNum * limitNum);
    } else {
      const dbSort =
        sort === 'price_desc'
          ? { startingPricePerNight: -1, priceMax: -1, 'images.0.url': -1, name: 1 }
          : sort === 'rating'
          ? { averageRating: -1, reviewCount: -1, 'images.0.url': -1, name: 1 }
          : { startingPricePerNight: -1, 'images.0.url': -1, bookable: -1, isFeatured: -1, averageRating: -1, name: 1 };

      [dbResorts, dbTotal] = await Promise.all([
        Resort.find(filter)
          .populate('destination', 'name name_kn slug')
          .sort(dbSort)
          .skip((pageNum - 1) * limitNum)
          .limit(limitNum)
          .lean(),
        Resort.countDocuments(filter),
      ]);
    }

    let resorts = dbResorts;
    let total = dbTotal;

    // Before production seed migration, serve read-only verified OpenStreetMap stays
    // instead of synthetic sample stays when no non-sample stays are in MongoDB.
    if (
      total === 0 &&
      process.env.NODE_ENV !== 'test' &&
      !budget &&
      !hasMin &&
      !hasMax &&
      featured !== 'true'
    ) {
      const snapshotMatches = osmDiscoveryService.listSnapshotStays({
        region,
        district,
        stayGroup,
        listingStatus,
        bookable,
        q,
      });
      total = snapshotMatches.length;
      resorts = snapshotMatches.slice((pageNum - 1) * limitNum, pageNum * limitNum);
    }

    res.status(200).json({
      success: true,
      count: resorts.length,
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum),
      resorts,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/resorts/:slugOrId
 * Full resort detail with active rooms and approved reviews.
 */
const getResortDetail = async (req, res, next) => {
  try {
    const rawKey = decodeURIComponent(String(req.params.slugOrId || req.params[0] || '')).trim();
    const isObjectId = isValidObjectId(rawKey);
    const extractedSource = extractSourceId(rawKey);
    const query = isObjectId
      ? { _id: rawKey }
      : extractedSource
      ? { $or: [{ sourceId: extractedSource }, { slug: rawKey }] }
      : { slug: rawKey };

    const resort = await Resort.findOne(query)
      .populate('destination', 'name name_kn slug district region')
      .populate('owner', 'name phone email ownerProfile.businessName')
      .lean();

    if (!resort) {
      const osmFallback = osmDiscoveryService.findBySlugOrId(rawKey);
      if (osmFallback) {
        return res.status(200).json({
          success: true,
          resort: osmFallback,
          rooms: [],
          reviews: [],
        });
      }
      return next(new AppError('Resort not found.', 404));
    }

    const enrichedResort =
      resort.source === 'OpenStreetMap' && !resort.osmUrl
        ? {
            ...resort,
            osmUrl: osmDiscoveryService.buildOsmUrl(resort.osmType, resort.osmId, resort.sourceId),
          }
        : resort;

    // Hide unapproved resorts from public visitors (only owner or admin can preview)
    const isOwnerOrAdmin =
      req.user &&
      (req.user.role === ROLES.ADMIN || String(resort.owner?._id) === String(req.user._id));
    if (resort.approvalStatus !== RESORT_APPROVAL_STATUS.APPROVED && !isOwnerOrAdmin) {
      return next(new AppError('This resort is not publicly listed yet.', 404));
    }

    const [rooms, reviews] = await Promise.all([
      Room.find({ resort: resort._id, isActive: true }).sort({ pricePerNight: 1 }).lean(),
      Review.find({ resort: resort._id, isApproved: true })
        .populate('user', 'name avatar')
        .populate('booking', '_id bookingCode checkInDate checkOutDate')
        .populate('ownerReply.repliedBy', 'name')
        .sort({ createdAt: -1 })
        .limit(30)
        .lean(),
    ]);

    res.status(200).json({
      success: true,
      resort: enrichedResort,
      rooms,
      reviews,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/resorts/owner/my-resorts
 * Returns all resorts owned by the authenticated resort owner.
 */
const getMyResorts = async (req, res, next) => {
  try {
    const resorts = await Resort.find({ owner: req.user._id })
      .sort({ createdAt: -1 })
      .lean();

    const resortIds = resorts.map((r) => r._id);
    const rooms = await Room.find({ resort: { $in: resortIds } }).lean();

    const roomsByResort = new Map();
    for (const room of rooms) {
      const key = String(room.resort);
      if (!roomsByResort.has(key)) roomsByResort.set(key, []);
      roomsByResort.get(key).push(room);
    }

    const enriched = resorts.map((r) => ({
      ...r,
      rooms: roomsByResort.get(String(r._id)) || [],
    }));

    res.status(200).json({
      success: true,
      count: enriched.length,
      resorts: enriched,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/resorts
 * Approved resort owner creates a new resort (starts in pending admin approval).
 */
const createResort = async (req, res, next) => {
  try {
    const baseSlug = slugify(req.body.name);
    const uniqueSlug = `${baseSlug}-${Date.now().toString(36).slice(-4)}`;

    const resort = await Resort.create({
      ...req.body,
      owner: req.user._id,
      slug: uniqueSlug,
      listingStatus: 'partnered',
      bookable: true,
      approvalStatus:
        req.user.role === ROLES.ADMIN
          ? RESORT_APPROVAL_STATUS.APPROVED
          : RESORT_APPROVAL_STATUS.PENDING,
    });

    await notificationService.notifyResortRegistered(resort, req.user);

    res.status(201).json({
      success: true,
      message:
        resort.approvalStatus === RESORT_APPROVAL_STATUS.APPROVED
          ? 'Resort created and published.'
          : 'Resort submitted for admin approval.',
      resort,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/resorts/:id
 * Owner (or Admin) updates resort details and photos.
 */
const updateResort = async (req, res, next) => {
  try {
    const resort = await Resort.findById(req.params.id);
    if (!resort) {
      return next(new AppError('Resort not found.', 404));
    }

    if (req.user.role !== ROLES.ADMIN && String(resort.owner) !== String(req.user._id)) {
      return next(new AppError('You are not authorized to edit this resort.', 403));
    }

    // Prevent owners from self-approving via PATCH
    const blockedFields = ['owner', 'approvalStatus', 'approvedBy', 'approvedAt', 'slug'];
    for (const key of Object.keys(req.body)) {
      if (!blockedFields.includes(key)) {
        resort[key] = req.body[key];
      }
    }

    await resort.save();

    res.status(200).json({
      success: true,
      message: 'Resort updated successfully.',
      resort,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/resorts/:id/approval
 * Admin approves or rejects a resort listing.
 */
const reviewResortApproval = async (req, res, next) => {
  try {
    const { status, rejectionReason } = req.body;
    const resort = await Resort.findById(req.params.id).populate('owner', 'name email phone');

    if (!resort) {
      return next(new AppError('Resort not found.', 404));
    }

    resort.approvalStatus = status;
    resort.rejectionReason =
      status === RESORT_APPROVAL_STATUS.REJECTED ? rejectionReason || 'Incomplete property details' : '';
    resort.approvedBy = req.user._id;
    resort.approvedAt = new Date();
    await resort.save();

    await notificationService.notifyResortReviewed(resort, status);

    res.status(200).json({
      success: true,
      message: `Resort ${status} successfully.`,
      resort,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/resorts/:id
 * Owner (of their own resort) or Admin deletes a resort listing and its rooms.
 */
const deleteResort = async (req, res, next) => {
  try {
    const resort = await Resort.findById(req.params.id);
    if (!resort) {
      return next(new AppError('Resort not found.', 404));
    }

    if (req.user.role !== ROLES.ADMIN && String(resort.owner) !== String(req.user._id)) {
      return next(new AppError('You are not authorized to delete this resort.', 403));
    }

    await Room.deleteMany({ resort: resort._id });
    await Resort.findByIdAndDelete(resort._id);

    res.status(200).json({
      success: true,
      message: 'Resort removed successfully.',
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/resorts/:id/claim
 * Registered, approved resort owner claims a public-source "listed" stay.
 */
const claimResort = async (req, res, next) => {
  try {
    const resort = await Resort.findById(req.params.id);
    if (!resort || !resort.isActive) {
      return next(new AppError('Listed stay not found.', 404));
    }

    if (resort.listingStatus === 'partnered' && resort.owner) {
      return next(new AppError('This property has already been claimed and partnered.', 409));
    }

    if (
      resort.claimRequest?.status === 'pending' &&
      String(resort.claimRequest.claimedBy) !== String(req.user._id)
    ) {
      return next(new AppError('A claim request from another owner is already pending review.', 409));
    }

    resort.claimRequest = {
      claimedBy: req.user._id,
      status: 'pending',
      businessName: req.body.businessName || req.user.ownerProfile?.businessName || req.user.name,
      notes: String(req.body.notes || '').trim(),
      requestedAt: new Date(),
      rejectionReason: '',
    };
    await resort.save();

    await notificationService.notifyClaimRequested(resort, req.user);

    res.status(200).json({
      success: true,
      message: `Claim request submitted for "${resort.name}". Waiting for admin approval.`,
      resort,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/resorts/:id/claim-approval
 * Admin approves or rejects an owner's claim on a listed stay.
 * On approval: sets owner, listingStatus: 'partnered', bookable: true.
 */
const reviewClaimApproval = async (req, res, next) => {
  try {
    const { status, rejectionReason } = req.body;
    const resort = await Resort.findById(req.params.id);
    if (!resort) {
      return next(new AppError('Resort not found.', 404));
    }

    if (!resort.claimRequest?.claimedBy || resort.claimRequest.status !== 'pending') {
      return next(new AppError('No pending claim request found on this property.', 400));
    }

    const claimingOwner = await User.findById(resort.claimRequest.claimedBy);

    if (status === 'approved') {
      resort.owner = resort.claimRequest.claimedBy;
      resort.listingStatus = 'partnered';
      resort.bookable = true;
      resort.approvalStatus = RESORT_APPROVAL_STATUS.APPROVED;
      resort.approvedBy = req.user._id;
      resort.approvedAt = new Date();
      resort.claimRequest.status = 'approved';
      resort.claimRequest.reviewedBy = req.user._id;
      resort.claimRequest.reviewedAt = new Date();
      resort.claimRequest.rejectionReason = '';
    } else {
      resort.claimRequest.status = 'rejected';
      resort.claimRequest.reviewedBy = req.user._id;
      resort.claimRequest.reviewedAt = new Date();
      resort.claimRequest.rejectionReason = rejectionReason || 'Ownership could not be verified.';
    }

    await resort.save();
    await notificationService.notifyClaimReviewed(
      resort,
      claimingOwner,
      status,
      resort.claimRequest.rejectionReason
    );

    res.status(200).json({
      success: true,
      message: `Property claim ${status} for "${resort.name}".`,
      resort,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/resorts/:id/verify-listing
 * Admin enters a verified room name, nightly price, and source note on a listed stay
 * to link it to a resort owner account and make it bookable while keeping public-source attribution.
 */
const verifyAndEnableListing = async (req, res, next) => {
  try {
    const {
      roomName = 'Standard Room',
      roomType = 'Standard',
      pricePerNight,
      totalUnits = 2,
      maxGuests = 2,
      taxPercent = 12,
      priceSourceUrl = '',
      sourceNote = '',
      priceSourceNote = '',
    } = req.body;

    const cleanRoomName = String(roomName || '').trim();
    if (!cleanRoomName) {
      return next(new AppError('Room name is required.', 400));
    }

    const numericPrice = Number(pricePerNight);
    if (!Number.isFinite(numericPrice) || numericPrice < 500) {
      return next(new AppError('Verified pricePerNight must be at least ₹500.', 400));
    }

    const resolvedSourceNote = String(sourceNote || priceSourceNote || priceSourceUrl || '').trim();
    if (!resolvedSourceNote) {
      return next(
        new AppError(
          'Source note explaining where the price came from is required (for example, property website).',
          400
        )
      );
    }

    const resort = await Resort.findById(req.params.id);
    if (!resort) {
      return next(new AppError('Resort not found.', 404));
    }

    let ownerId = resort.owner;
    if (!ownerId) {
      const approvedOwner = await User.findOne({
        role: ROLES.RESORT_OWNER,
        'ownerProfile.approvalStatus': 'approved',
        isActive: true,
      })
        .sort({ createdAt: 1 })
        .select('_id')
        .lean();
      const anyOwner =
        approvedOwner ||
        (await User.findOne({ role: ROLES.RESORT_OWNER, isActive: true })
          .sort({ createdAt: 1 })
          .select('_id')
          .lean());
      ownerId = anyOwner?._id || req.user._id;
    }

    const room = await Room.create({
      resort: resort._id,
      name: cleanRoomName,
      roomType,
      pricePerNight: numericPrice,
      totalUnits: Math.max(parseInt(totalUnits, 10) || 1, 1),
      maxGuests: Math.max(parseInt(maxGuests, 10) || 2, 1),
      taxPercent: Number.isFinite(Number(taxPercent)) ? Number(taxPercent) : 12,
      isActive: true,
    });

    const activeRooms = await Room.find({ resort: resort._id, isActive: true }).select('pricePerNight').lean();
    resort.startingPricePerNight = Math.min(...activeRooms.map((r) => r.pricePerNight));
    resort.priceSourceNote = resolvedSourceNote;
    resort.priceSourceUrl = String(
      priceSourceUrl ||
        (/^https?:\/\//i.test(resolvedSourceNote) ? resolvedSourceNote : '') ||
        resort.verifiedUrl ||
        resort.website ||
        ''
    ).trim();
    resort.listingStatus = 'partnered';
    resort.bookable = true;
    resort.approvalStatus = RESORT_APPROVAL_STATUS.APPROVED;
    resort.owner = ownerId;
    resort.approvedBy = req.user._id;
    resort.approvedAt = resort.approvedAt || new Date();
    await resort.save();

    res.status(200).json({
      success: true,
      message: `"${resort.name}" is now bookable with verified rate ₹${resort.startingPricePerNight}/night.`,
      resort,
      room,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/resorts/availability/request?stayId=...&slug=...&checkIn=...&checkOut=...
 * OR GET /api/resorts/:id/request-availability (supports Mongo IDs, slugs, and "osm:node/..." IDs)
 * Public endpoint to check whether dates are open for an unpriced booking request stay.
 */
const getStayRequestAvailability = async (req, res, next) => {
  try {
    await releaseExpiredPendingBookings();

    const stayIdentifier = req.query.stayId || req.params[0] || req.params.id || req.query.slug || '';
    const slugHint = req.query.slug || '';
    if (!String(stayIdentifier).trim() && !String(slugHint).trim()) {
      return next(new AppError('Stay identifier is required to check availability.', 400));
    }

    const { resort, isPersisted } = await resolveStayReadOnly(stayIdentifier, slugHint);
    if (!resort || resort.isActive === false) {
      return next(new AppError('Stay not found or inactive.', 404));
    }

    const { checkIn, checkOut } = req.query;
    if (!checkIn || !checkOut) {
      return next(new AppError('Please provide both checkIn and checkOut dates.', 400));
    }

    const todayMidnight = toUtcMidnight(new Date());
    const checkInMidnight = toUtcMidnight(checkIn);
    if (checkInMidnight < todayMidnight) {
      return next(new AppError('Check-in date cannot be in the past.', 400));
    }

    if (isPersisted && isValidObjectId(resort._id)) {
      const availability = await checkStayRequestAvailability(resort._id, checkIn, checkOut);
      return res.status(200).json({
        success: true,
        ...availability,
        isPublicSourceAvailability: resort.listingStatus === 'listed' || resort.bookable === false,
        note:
          resort.listingStatus === 'listed' || resort.bookable === false
            ? 'Sample request availability for public-source stay; final room & rate confirmed on admin approval.'
            : '',
      });
    }

    const nightKeys = getStayNightKeys(checkIn, checkOut);
    return res.status(200).json({
      success: true,
      available: true,
      minAvailableUnits: 1,
      nights: nightKeys.length,
      nightKeys,
      conflictDates: [],
      isPublicSourceAvailability: true,
      note: 'Sample request availability for public-source stay; final room & rate confirmed on admin approval.',
    });
  } catch (error) {
    next(new AppError(error.message || 'Invalid dates provided.', 400));
  }
};

/**
 * POST /api/resorts/:id/photos
 * Owner (of this stay) or Admin multi-photo upload (JPG/PNG/WebP, max 5 MB each, up to 10).
 * Resizes to 1600 px & uploads to Cloudinary; sets imageTier: 'owner' replacing lower tiers.
 */
const uploadResortPhotos = async (req, res, next) => {
  try {
    const resort = await Resort.findById(req.params.id);
    if (!resort) return next(new AppError('Stay not found.', 404));

    const isAdmin = req.user.role === ROLES.ADMIN;
    const isOwner = resort.owner && String(resort.owner) === String(req.user._id);
    if (!isAdmin && !isOwner) {
      return next(new AppError('Only the stay owner or an admin can upload property photos.', 403));
    }

    const rightsConfirmed =
      req.body?.rightsConfirmed === true ||
      String(req.body?.rightsConfirmed || '').toLowerCase() === 'true';
    if (!rightsConfirmed) {
      return next(
        new AppError('Please confirm "I own the rights to these photos" before uploading.', 400)
      );
    }

    const existingOwnerPhotos =
      resort.imageTier === 'owner' && Array.isArray(resort.images) ? resort.images : [];
    const incomingFiles = Array.isArray(req.files) ? req.files : [];
    if (existingOwnerPhotos.length + incomingFiles.length > MAX_PHOTOS_PER_STAY) {
      return next(
        new AppError(
          `Maximum ${MAX_PHOTOS_PER_STAY} photos per stay. You already have ${existingOwnerPhotos.length}.`,
          400
        )
      );
    }

    const uploaded = await processAndUploadOwnerPhotos(incomingFiles, resort.slug);
    const newImageDocs = uploaded.map((item, idx) => ({
      url: item.url,
      alt: `${resort.name} — ${resort.propertyType} (photo ${existingOwnerPhotos.length + idx + 1})`,
      credit: 'Property owner',
      license: 'Owner-uploaded',
      sourceUrl: '',
    }));

    const combined = [...existingOwnerPhotos, ...newImageDocs].slice(0, MAX_PHOTOS_PER_STAY);
    resort.images = combined;
    resort.imageTier = 'owner';
    resort.imageUrl = combined[0]?.url || '';
    resort.imageCredit = 'Property owner';
    resort.imageLicense = 'Owner-uploaded';
    resort.imageSourceUrl = '';
    resort.ownerPhotosRightsConfirmed = true;
    await resort.save();

    res.status(200).json({
      success: true,
      message: `Uploaded ${newImageDocs.length} photo(s) for ${resort.name}.`,
      resort,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  listResorts,
  getResortDetail,
  getStayRequestAvailability,
  getMyResorts,
  uploadResortPhotos,
  createResort,
  updateResort,
  reviewResortApproval,
  deleteResort,
  claimResort,
  reviewClaimApproval,
  verifyAndEnableListing,
};
