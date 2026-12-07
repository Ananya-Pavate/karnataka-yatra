// ==============================================================================
// Admin Command Center Controller
// Provides platform analytics, owner/resort/user/booking/payment oversight,
// commission & policy settings, and CRUD management for destinations, packages,
// blogs, reviews, and enquiries.
// ==============================================================================
const User = require('../models/User');
const Destination = require('../models/Destination');
const Resort = require('../models/Resort');
const Booking = require('../models/Booking');
const Payment = require('../models/Payment');
const Review = require('../models/Review');
const Package = require('../models/Package');
const Blog = require('../models/Blog');
const Enquiry = require('../models/Enquiry');
const PlatformSettings = require('../models/PlatformSettings');
const {
  ROLES,
  BOOKING_STATUS,
  PAYMENT_STATUS,
  OWNER_APPROVAL_STATUS,
  RESORT_APPROVAL_STATUS,
} = require('../config/constants');
const { AppError } = require('../middleware/errorHandler');
const { recalculateRating } = require('./reviewController');
const env = require('../config/env');

/**
 * GET /api/admin/analytics
 * Aggregated platform KPIs: revenue, commissions, popular regions/resorts,
 * and bookings over time.
 */
const getAnalytics = async (_req, res, next) => {
  try {
    const [
      totalUsers,
      pendingOwners,
      totalResorts,
      pendingResorts,
      totalDestinations,
      bookingStats,
      revenueStats,
      popularRegions,
      popularResorts,
      bookingsOverTime,
      settings,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({
        role: ROLES.RESORT_OWNER,
        'ownerProfile.approvalStatus': OWNER_APPROVAL_STATUS.PENDING,
      }),
      Resort.countDocuments(),
      Resort.countDocuments({ approvalStatus: RESORT_APPROVAL_STATUS.PENDING }),
      Destination.countDocuments(),
      Booking.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      Booking.aggregate([
        {
          $match: {
            status: {
              $in: [
                BOOKING_STATUS.CONFIRMED,
                BOOKING_STATUS.COMPLETED,
                BOOKING_STATUS.CONFIRMED_PAY_AT_PROPERTY,
              ],
            },
          },
        },
        {
          $group: {
            _id: null,
            grossRevenue: { $sum: '$priceBreakdown.totalAmount' },
            totalCommission: { $sum: '$priceBreakdown.platformCommission' },
            totalOwnerPayout: { $sum: '$priceBreakdown.ownerPayout' },
            activeBookings: { $sum: 1 },
          },
        },
      ]),
      Resort.aggregate([
        { $match: { approvalStatus: RESORT_APPROVAL_STATUS.APPROVED } },
        { $group: { _id: '$region', resortCount: { $sum: 1 } } },
      ]),
      Booking.aggregate([
        {
          $group: {
            _id: '$resort',
            bookingsCount: { $sum: 1 },
            revenue: { $sum: '$priceBreakdown.totalAmount' },
          },
        },
        { $sort: { bookingsCount: -1, revenue: -1 } },
        { $limit: 5 },
        {
          $lookup: {
            from: 'resorts',
            localField: '_id',
            foreignField: '_id',
            as: 'resort',
          },
        },
        { $unwind: { path: '$resort', preserveNullAndEmptyArrays: true } },
      ]),
      Booking.aggregate([
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            bookings: { $sum: 1 },
            revenue: { $sum: '$priceBreakdown.totalAmount' },
          },
        },
        { $sort: { _id: 1 } },
        { $limit: 14 },
      ]),
      PlatformSettings.getSettings(),
    ]);

    const fin = revenueStats[0] || {
      grossRevenue: 0,
      totalCommission: 0,
      totalOwnerPayout: 0,
      activeBookings: 0,
    };

    res.status(200).json({
      success: true,
      kpis: {
        totalUsers,
        pendingOwners,
        totalResorts,
        pendingResorts,
        totalDestinations,
        ...fin,
      },
      bookingStatusBreakdown: bookingStats,
      popularRegions,
      popularResorts,
      bookingsOverTime,
      settings,
    });
  } catch (error) {
    next(error);
  }
};

const listAllUsers = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.role) filter.role = req.query.role;
    const users = await User.find(filter).sort({ createdAt: -1 }).lean();
    res.status(200).json({ success: true, users });
  } catch (error) {
    next(error);
  }
};

const toggleUserActive = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return next(new AppError('User not found.', 404));
    if (user.role === ROLES.ADMIN && String(user._id) === String(req.user._id)) {
      return next(new AppError('You cannot deactivate your own admin account.', 400));
    }
    user.isActive = !user.isActive;
    await user.save({ validateBeforeSave: false });
    res.status(200).json({ success: true, user });
  } catch (error) {
    next(error);
  }
};

const listAllResorts = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.approvalStatus) filter.approvalStatus = req.query.approvalStatus;
    const resorts = await Resort.find(filter)
      .populate('owner', 'name email phone ownerProfile.businessName')
      .sort({ createdAt: -1 })
      .lean();
    res.status(200).json({ success: true, resorts });
  } catch (error) {
    next(error);
  }
};

const listAllBookings = async (_req, res, next) => {
  try {
    const bookings = await Booking.find()
      .populate('customer', 'name email phone')
      .populate('resort', 'name district region')
      .populate('room', 'name roomType')
      .sort({ createdAt: -1 })
      .limit(150)
      .lean();
    res.status(200).json({ success: true, bookings });
  } catch (error) {
    next(error);
  }
};

const listAllPayments = async (_req, res, next) => {
  try {
    const payments = await Payment.find()
      .populate('booking', 'bookingCode status checkInDate checkOutDate')
      .populate('customer', 'name email')
      .populate('resort', 'name')
      .sort({ createdAt: -1 })
      .limit(150)
      .lean();
    res.status(200).json({ success: true, payments });
  } catch (error) {
    next(error);
  }
};

const getPlatformSettings = async (_req, res, next) => {
  try {
    const settings = await PlatformSettings.getSettings();
    res.status(200).json({ success: true, settings });
  } catch (error) {
    next(error);
  }
};

const updatePlatformSettings = async (req, res, next) => {
  try {
    const settings = await PlatformSettings.getSettings();
    const {
      platformName,
      commissionPercent,
      freeCancellationHours,
      partialRefundPercent,
      pendingBookingTimeoutMinutes,
    } = req.body;

    if (platformName !== undefined && String(platformName).trim()) {
      settings.platformName = String(platformName).trim();
    }

    if (commissionPercent !== undefined) settings.commissionPercent = Number(commissionPercent);
    if (freeCancellationHours !== undefined)
      settings.freeCancellationHours = Number(freeCancellationHours);
    if (partialRefundPercent !== undefined)
      settings.partialRefundPercent = Number(partialRefundPercent);
    if (pendingBookingTimeoutMinutes !== undefined)
      settings.pendingBookingTimeoutMinutes = Number(pendingBookingTimeoutMinutes);
    settings.updatedBy = req.user._id;

    await settings.save();
    res.status(200).json({ success: true, message: 'Platform settings updated.', settings });
  } catch (error) {
    next(error);
  }
};

// Destinations CMS
const createDestination = async (req, res, next) => {
  try {
    const slug =
      req.body.slug ||
      String(req.body.name)
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-');
    const destination = await Destination.create({ ...req.body, slug });
    res.status(201).json({ success: true, destination });
  } catch (error) {
    next(error);
  }
};

const updateDestination = async (req, res, next) => {
  try {
    const destination = await Destination.findByIdAndUpdate(
      req.params.id,
      { $set: req.body },
      { new: true, runValidators: true }
    );
    if (!destination) return next(new AppError('Destination not found.', 404));
    res.status(200).json({ success: true, destination });
  } catch (error) {
    next(error);
  }
};

const deleteDestination = async (req, res, next) => {
  try {
    const destination = await Destination.findByIdAndDelete(req.params.id);
    if (!destination) return next(new AppError('Destination not found.', 404));
    res.status(200).json({ success: true, message: 'Destination deleted.' });
  } catch (error) {
    next(error);
  }
};

// Packages & Blogs CMS
const createPackage = async (req, res, next) => {
  try {
    const slug =
      req.body.slug ||
      `${String(req.body.title).toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36).slice(-3)}`;
    const pkg = await Package.create({ ...req.body, slug });
    res.status(201).json({ success: true, package: pkg });
  } catch (error) {
    next(error);
  }
};

const deletePackage = async (req, res, next) => {
  try {
    await Package.findByIdAndDelete(req.params.id);
    res.status(200).json({ success: true, message: 'Package deleted.' });
  } catch (error) {
    next(error);
  }
};

const createBlog = async (req, res, next) => {
  try {
    const slug =
      req.body.slug ||
      `${String(req.body.title).toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36).slice(-3)}`;
    const blog = await Blog.create({ ...req.body, slug });
    res.status(201).json({ success: true, blog });
  } catch (error) {
    next(error);
  }
};

const deleteBlog = async (req, res, next) => {
  try {
    await Blog.findByIdAndDelete(req.params.id);
    res.status(200).json({ success: true, message: 'Blog deleted.' });
  } catch (error) {
    next(error);
  }
};

// Reviews Moderation
const listAllReviews = async (_req, res, next) => {
  try {
    const reviews = await Review.find()
      .populate('user', 'name email')
      .populate('resort', 'name')
      .populate('destination', 'name')
      .sort({ createdAt: -1 })
      .lean();
    res.status(200).json({ success: true, reviews });
  } catch (error) {
    next(error);
  }
};

const toggleReviewApproval = async (req, res, next) => {
  try {
    const review = await Review.findById(req.params.id);
    if (!review) return next(new AppError('Review not found.', 404));
    review.isApproved = !review.isApproved;
    await review.save();
    await recalculateRating(
      review.targetType,
      review.targetType === 'resort' ? review.resort : review.destination
    );
    res.status(200).json({ success: true, review });
  } catch (error) {
    next(error);
  }
};

const deleteReview = async (req, res, next) => {
  try {
    const review = await Review.findByIdAndDelete(req.params.id);
    if (!review) return next(new AppError('Review not found.', 404));
    await recalculateRating(
      review.targetType,
      review.targetType === 'resort' ? review.resort : review.destination
    );
    res.status(200).json({ success: true, message: 'Review deleted.' });
  } catch (error) {
    next(error);
  }
};

const listEnquiries = async (_req, res, next) => {
  try {
    const enquiries = await Enquiry.find().sort({ createdAt: -1 }).limit(100).lean();
    res.status(200).json({ success: true, enquiries });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAnalytics,
  listAllUsers,
  toggleUserActive,
  listAllResorts,
  listAllBookings,
  listAllPayments,
  getPlatformSettings,
  updatePlatformSettings,
  createDestination,
  updateDestination,
  deleteDestination,
  createPackage,
  deletePackage,
  createBlog,
  deleteBlog,
  listAllReviews,
  toggleReviewApproval,
  deleteReview,
  listEnquiries,
};
