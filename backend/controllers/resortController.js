// ==============================================================================
// Resort Controller
// Handles public resort discovery, detail view with rooms & reviews,
// owner property creation/editing, and admin approval/rejection.
// ==============================================================================
const Resort = require('../models/Resort');
const Room = require('../models/Room');
const Review = require('../models/Review');
const { RESORT_APPROVAL_STATUS, ROLES } = require('../config/constants');
const { AppError } = require('../middleware/errorHandler');
const notificationService = require('../services/notificationService');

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
    const { region, district, budget, propertyType, stayGroup, featured, q, maxPrice, page = 1, limit = 20 } =
      req.query;

    const filter = {
      approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
      isActive: true,
    };

    if (region) filter.region = region;
    if (district) filter.district = district;
    if (budget) filter.budgetLevel = budget;
    if (propertyType) filter.propertyType = propertyType;
    if (stayGroup) filter.stayGroup = stayGroup;
    if (featured === 'true') filter.isFeatured = true;
    if (maxPrice) filter.startingPricePerNight = { $lte: Number(maxPrice) };
    if (q) {
      filter.$or = [
        { name: { $regex: q, $options: 'i' } },
        { district: { $regex: q, $options: 'i' } },
        { address: { $regex: q, $options: 'i' } },
      ];
    }

    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const limitNum = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 60);

    const [resorts, total] = await Promise.all([
      Resort.find(filter)
        .populate('destination', 'name name_kn slug')
        .sort({ isFeatured: -1, averageRating: -1, startingPricePerNight: 1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean(),
      Resort.countDocuments(filter),
    ]);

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
    const { slugOrId } = req.params;
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(slugOrId);
    const query = isObjectId ? { _id: slugOrId } : { slug: slugOrId };

    const resort = await Resort.findOne(query)
      .populate('destination', 'name name_kn slug district region')
      .populate('owner', 'name phone email ownerProfile.businessName')
      .lean();

    if (!resort) {
      return next(new AppError('Resort not found.', 404));
    }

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
        .sort({ createdAt: -1 })
        .limit(30)
        .lean(),
    ]);

    res.status(200).json({
      success: true,
      resort,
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

module.exports = {
  listResorts,
  getResortDetail,
  getMyResorts,
  createResort,
  updateResort,
  reviewResortApproval,
  deleteResort,
};
