// ==============================================================================
// Admin Command Center Controller
// Provides platform analytics, owner/resort/user/booking/payment oversight,
// commission & policy settings, and CRUD management for destinations, packages,
// blogs, reviews, and enquiries.
// ==============================================================================
const User = require('../models/User');
const Destination = require('../models/Destination');
const Resort = require('../models/Resort');
const Room = require('../models/Room');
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
const { getStayNightKeys } = require('../utils/priceCalculator');
const { releaseRoomNights } = require('../services/availabilityService');
const { releaseExpiredPendingBookings } = require('../services/bookingCleanupJob');
const notificationService = require('../services/notificationService');
const env = require('../config/env');

const APPROVED_PAYMENT_MATCH = [
  { $match: { status: { $in: [BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.COMPLETED] } } },
  {
    $lookup: {
      from: 'payments',
      localField: '_id',
      foreignField: 'booking',
      as: 'payments',
    },
  },
  {
    $match: {
      'payments.status': { $in: [PAYMENT_STATUS.SUCCESS, PAYMENT_STATUS.CAPTURED] },
    },
  },
];

/**
 * GET /api/admin/analytics
 * Aggregated platform KPIs: revenue, commissions (approved payments only),
 * pending approvals count, popular regions/resorts, and bookings over time.
 */
const getAnalytics = async (_req, res, next) => {
  try {
    await releaseExpiredPendingBookings();

    const [
      totalUsers,
      pendingOwners,
      totalResorts,
      pendingResorts,
      pendingBookings,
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
      Resort.countDocuments({ isActive: true }),
      Resort.countDocuments({ approvalStatus: RESORT_APPROVAL_STATUS.PENDING, isActive: true }),
      Booking.countDocuments({ status: BOOKING_STATUS.PENDING }),
      Destination.countDocuments(),
      Booking.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      Booking.aggregate([
        ...APPROVED_PAYMENT_MATCH,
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
        { $match: { approvalStatus: RESORT_APPROVAL_STATUS.APPROVED, isActive: true } },
        { $group: { _id: '$region', resortCount: { $sum: 1 } } },
      ]),
      Booking.aggregate([
        ...APPROVED_PAYMENT_MATCH,
        {
          $group: {
            _id: '$resort',
            bookingsCount: { $sum: 1 },
            revenue: { $sum: '$priceBreakdown.totalAmount' },
          },
        },
        {
          $lookup: {
            from: 'resorts',
            localField: '_id',
            foreignField: '_id',
            as: 'resort',
          },
        },
        { $unwind: { path: '$resort', preserveNullAndEmptyArrays: false } },
        { $match: { 'resort.isActive': true } },
        { $sort: { bookingsCount: -1, revenue: -1 } },
        { $limit: 5 },
      ]),
      Booking.aggregate([
        ...APPROVED_PAYMENT_MATCH,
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
        pendingBookings,
        pendingApprovals: pendingBookings,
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
    if (req.query.listingStatus) filter.listingStatus = req.query.listingStatus;
    if (req.query.claimStatus) filter['claimRequest.status'] = req.query.claimStatus;
    if (req.query.isActive === 'true') filter.isActive = true;
    else if (req.query.isActive === 'false') filter.isActive = false;

    if (req.query.includeArchived !== 'true') {
      filter.isSampleListing = { $ne: true };
    }
    if (req.query.q) {
      const rx = { $regex: req.query.q, $options: 'i' };
      filter.$and = filter.$and || [];
      filter.$and.push({ $or: [{ name: rx }, { district: rx }, { region: rx }] });
    }

    const pageNum = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limitNum = Math.min(Math.max(parseInt(req.query.limit, 10) || 100, 1), 300);

    const [resorts, total] = await Promise.all([
      Resort.find(filter)
        .populate('owner', 'name email phone ownerProfile.businessName')
        .populate('claimRequest.claimedBy', 'name email phone ownerProfile.businessName')
        .sort({
          bookable: -1,
          createdAt: -1,
        })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean(),
      Resort.countDocuments(filter),
    ]);

    // Surface pending resort approvals & pending claims at the top
    resorts.sort((a, b) => {
      const pa = a.approvalStatus === 'pending' || a.claimRequest?.status === 'pending' ? 0 : 1;
      const pb = b.approvalStatus === 'pending' || b.claimRequest?.status === 'pending' ? 0 : 1;
      return pa - pb;
    });

    res.status(200).json({
      success: true,
      resorts,
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum),
    });
  } catch (error) {
    next(error);
  }
};

const toggleResortActive = async (req, res, next) => {
  try {
    const resort = await Resort.findById(req.params.id);
    if (!resort) return next(new AppError('Stay not found.', 404));
    resort.isActive = !resort.isActive;
    await resort.save();
    res.status(200).json({
      success: true,
      message: resort.isActive ? `"${resort.name}" is now visible.` : `"${resort.name}" is now hidden.`,
      resort,
    });
  } catch (error) {
    next(error);
  }
};

const markResortVerified = async (req, res, next) => {
  try {
    const resort = await Resort.findById(req.params.id);
    if (!resort) return next(new AppError('Stay not found.', 404));
    const now = new Date();
    resort.verifiedByAdmin = true;
    resort.verifiedAt = now;
    resort.lastVerified = now;
    if (req.body.verifiedUrl !== undefined) {
      resort.verifiedUrl = String(req.body.verifiedUrl || '').trim();
    }
    if (req.body.approvalStatus === RESORT_APPROVAL_STATUS.APPROVED) {
      resort.approvalStatus = RESORT_APPROVAL_STATUS.APPROVED;
    }
    await resort.save();
    res.status(200).json({
      success: true,
      message: `"${resort.name}" marked as verified.`,
      resort,
    });
  } catch (error) {
    next(error);
  }
};

const listAllBookings = async (_req, res, next) => {
  try {
    await releaseExpiredPendingBookings();

    const [pendingBookings, recentOtherBookings] = await Promise.all([
      Booking.find({ status: BOOKING_STATUS.PENDING })
        .populate('customer', 'name email phone')
        .populate('resort', 'name district region')
        .populate('room', 'name roomType')
        .sort({ createdAt: -1 })
        .lean(),
      Booking.find({ status: { $ne: BOOKING_STATUS.PENDING } })
        .populate('customer', 'name email phone')
        .populate('resort', 'name district region')
        .populate('room', 'name roomType')
        .sort({ createdAt: -1 })
        .limit(150)
        .lean(),
    ]);

    const bookings = [...pendingBookings, ...recentOtherBookings];
    const bookingIds = bookings.map((b) => b._id);
    const payments = bookingIds.length
      ? await Payment.find({ booking: { $in: bookingIds } })
          .select('booking method status amountCharged bookingAmount amount rejectionReason paidAt')
          .lean()
      : [];
    const paymentByBooking = new Map(payments.map((p) => [String(p.booking), p]));

    const enrichedBookings = bookings.map((b) => {
      const payment = paymentByBooking.get(String(b._id)) || null;
      return {
        ...b,
        payment,
        paymentStatus: payment?.status || null,
      };
    });

    res.status(200).json({ success: true, bookings: enrichedBookings });
  } catch (error) {
    next(error);
  }
};

const listAllPayments = async (_req, res, next) => {
  try {
    const [awaitingPayments, otherPayments] = await Promise.all([
      Payment.find({ status: PAYMENT_STATUS.AWAITING_VERIFICATION })
        .populate('booking', 'bookingCode status checkInDate checkOutDate guestDetails priceBreakdown rejectionReason cancellation')
        .populate('customer', 'name email phone')
        .populate('resort', 'name district')
        .sort({ createdAt: -1 })
        .lean(),
      Payment.find({ status: { $ne: PAYMENT_STATUS.AWAITING_VERIFICATION } })
        .populate('booking', 'bookingCode status checkInDate checkOutDate guestDetails priceBreakdown rejectionReason cancellation')
        .populate('customer', 'name email phone')
        .populate('resort', 'name district')
        .sort({ createdAt: -1 })
        .limit(150)
        .lean(),
    ]);
    res.status(200).json({ success: true, payments: [...awaitingPayments, ...otherPayments] });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/bookings/:id/approve
 * Admin-only, atomic & idempotent approval of a pending booking.
 * Transitions booking pending -> confirmed ("Booked") and payment -> SUCCESS,
 * then notifies customer & owner.
 */
const approvePendingBooking = async (req, res, next) => {
  try {
    const now = new Date();
    const updatedBooking = await Booking.findOneAndUpdate(
      { _id: req.params.id, status: BOOKING_STATUS.PENDING },
      {
        $set: {
          status: BOOKING_STATUS.CONFIRMED,
          confirmedAt: now,
          approvedBy: req.user._id,
        },
        $unset: { paymentExpiresAt: 1 },
      },
      { new: true }
    );

    if (!updatedBooking) {
      const existing = await Booking.findById(req.params.id);
      if (!existing) {
        return next(new AppError('Booking not found.', 404));
      }
      if (existing.status === BOOKING_STATUS.CONFIRMED) {
        const existingPayment = await Payment.findOne({ booking: existing._id });
        return res.status(200).json({
          success: true,
          alreadyProcessed: true,
          message: 'Booking is already approved.',
          booking: existing,
          payment: existingPayment,
        });
      }
      return next(
        new AppError(`Booking cannot be approved in "${existing.status}" status.`, 400)
      );
    }

    const payment = await Payment.findOneAndUpdate(
      { booking: updatedBooking._id },
      {
        $set: {
          status: PAYMENT_STATUS.SUCCESS,
          verified: true,
          verifiedBy: req.user._id,
          paidAt: now,
        },
      },
      { new: true }
    );

    const [resort, room] = await Promise.all([
      Resort.findById(updatedBooking.resort).populate('owner', 'name email phone'),
      Room.findById(updatedBooking.room),
    ]);

    await notificationService.notifyBookingConfirmed(updatedBooking, payment, resort, room, {
      skipAdmin: true,
    });

    res.status(200).json({
      success: true,
      message: `Booking ${updatedBooking.bookingCode} approved and confirmed.`,
      booking: updatedBooking,
      payment,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/bookings/:id/reject
 * Admin-only, atomic & idempotent rejection of a pending booking.
 * Transitions booking pending -> cancelled, releases reserved room nights once,
 * marks payment -> rejected, and notifies customer (with reason) & owner.
 */
const rejectPendingBooking = async (req, res, next) => {
  try {
    const now = new Date();
    const reason = String(req.body?.reason || '').trim() || 'Rejected by admin';

    const updatedBooking = await Booking.findOneAndUpdate(
      { _id: req.params.id, status: BOOKING_STATUS.PENDING },
      {
        $set: {
          status: BOOKING_STATUS.CANCELLED,
          rejectedAt: now,
          rejectedBy: req.user._id,
          rejectionReason: reason,
          'cancellation.cancelledAt': now,
          'cancellation.cancelledBy': req.user._id,
          'cancellation.reason': reason,
          'cancellation.refundEligiblePercent': 0,
          'cancellation.refundAmount': 0,
          'cancellation.refundProcessed': false,
        },
        $unset: { paymentExpiresAt: 1 },
      },
      { new: true }
    );

    if (!updatedBooking) {
      const existing = await Booking.findById(req.params.id);
      if (!existing) {
        return next(new AppError('Booking not found.', 404));
      }
      const existingPayment = await Payment.findOne({ booking: existing._id });
      if (
        existing.status === BOOKING_STATUS.CANCELLED &&
        existingPayment?.status === PAYMENT_STATUS.REJECTED
      ) {
        return res.status(200).json({
          success: true,
          alreadyProcessed: true,
          message: 'Booking was already rejected.',
          booking: existing,
          payment: existingPayment,
        });
      }
      return next(
        new AppError(`Booking cannot be rejected in "${existing.status}" status.`, 400)
      );
    }

    const nightKeys = getStayNightKeys(updatedBooking.checkInDate, updatedBooking.checkOutDate);
    await releaseRoomNights(updatedBooking.room, nightKeys, updatedBooking.roomsBooked);

    const payment = await Payment.findOneAndUpdate(
      { booking: updatedBooking._id },
      {
        $set: {
          status: PAYMENT_STATUS.REJECTED,
          verified: false,
          rejectedBy: req.user._id,
          rejectedAt: now,
          rejectionReason: reason,
          failureReason: reason,
        },
      },
      { new: true }
    );

    const [resort, room] = await Promise.all([
      Resort.findById(updatedBooking.resort).lean(),
      Room.findById(updatedBooking.room).lean(),
    ]);

    await notificationService.notifyBookingRejected(updatedBooking, reason, resort, room);

    res.status(200).json({
      success: true,
      message: `Booking ${updatedBooking.bookingCode} rejected and dates released.`,
      booking: updatedBooking,
      payment,
    });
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
  toggleResortActive,
  markResortVerified,
  listAllBookings,
  approvePendingBooking,
  rejectPendingBooking,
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
