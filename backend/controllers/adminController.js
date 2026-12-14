// ==============================================================================
// Admin Command Center Controller
// Provides platform analytics, owner/resort/user/booking/payment oversight,
// commission & policy settings, and CRUD management for destinations, packages,
// blogs, reviews, and enquiries.
// ==============================================================================
const fs = require('fs');
const path = require('path');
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
  PENDING_BOOKING_STATUSES,
  PAYMENT_STATUS,
  OWNER_APPROVAL_STATUS,
  RESORT_APPROVAL_STATUS,
} = require('../config/constants');
const { AppError } = require('../middleware/errorHandler');
const { recalculateRating } = require('./reviewController');
const { getStayNightKeys, calculateBookingPrice } = require('../utils/priceCalculator');
const { releaseRoomNights, releaseStayRequestNights } = require('../services/availabilityService');
const { releaseExpiredPendingBookings } = require('../services/bookingCleanupJob');
const notificationService = require('../services/notificationService');
const env = require('../config/env');

const APPROVED_PAYMENT_MATCH = [
  {
    $match: {
      status: { $in: [BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.COMPLETED] },
      'priceBreakdown.totalAmount': { $gt: 0 },
    },
  },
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
      Booking.countDocuments({ status: { $in: PENDING_BOOKING_STATUSES } }),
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
    if (req.query.hidden === 'true') filter.hiddenByAdmin = true;
    else if (req.query.hidden === 'false') filter.hiddenByAdmin = { $ne: true };

    if (req.query.includeArchived !== 'true') {
      filter.$and = filter.$and || [];
      filter.$and.push({
        $or: [{ isSampleListing: { $ne: true } }, { isActive: true, bookable: true }],
      });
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

const HIDDEN_STAYS_PATH = path.join(__dirname, '..', 'data', 'hidden-stays.json');

const readHiddenBlocklist = () => {
  try {
    if (!fs.existsSync(HIDDEN_STAYS_PATH)) return [];
    const parsed = JSON.parse(fs.readFileSync(HIDDEN_STAYS_PATH, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeHiddenBlocklist = (entries) => {
  try {
    if (process.env.NODE_ENV === 'test') return;
    fs.writeFileSync(HIDDEN_STAYS_PATH, JSON.stringify(entries, null, 2));
  } catch {
    // non-fatal on read-only filesystems
  }
};

const hideResort = async (req, res, next) => {
  try {
    const resort = await Resort.findById(req.params.id);
    if (!resort) return next(new AppError('Stay not found.', 404));
    const reason = String(req.body?.reason || '').trim() || 'Hidden by admin';
    resort.hiddenByAdmin = true;
    resort.hiddenReason = reason;
    resort.isActive = false;
    await resort.save();

    if (resort.sourceId) {
      const list = readHiddenBlocklist().filter((e) => e.sourceId !== resort.sourceId);
      list.push({
        sourceId: resort.sourceId,
        name: resort.name,
        district: resort.district,
        reason,
        hiddenAt: new Date().toISOString().slice(0, 10),
      });
      writeHiddenBlocklist(list);
    }

    res.status(200).json({
      success: true,
      message: `"${resort.name}" has been hidden (${reason}).`,
      resort,
    });
  } catch (error) {
    next(error);
  }
};

const unhideResort = async (req, res, next) => {
  try {
    const resort = await Resort.findById(req.params.id);
    if (!resort) return next(new AppError('Stay not found.', 404));
    resort.hiddenByAdmin = false;
    resort.hiddenReason = '';
    resort.isActive = true;
    await resort.save();

    if (resort.sourceId) {
      const list = readHiddenBlocklist().filter((e) => e.sourceId !== resort.sourceId);
      writeHiddenBlocklist(list);
    }

    res.status(200).json({
      success: true,
      message: `"${resort.name}" is visible again.`,
      resort,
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
      Booking.find({ status: { $in: PENDING_BOOKING_STATUSES } })
        .populate('customer', 'name email phone')
        .populate('resort', 'name district region')
        .populate('room', 'name roomType')
        .sort({ createdAt: -1 })
        .lean(),
      Booking.find({ status: { $nin: PENDING_BOOKING_STATUSES } })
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
        paymentStatus: payment?.status || b.paymentStatus || null,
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

    if (!PENDING_BOOKING_STATUSES.includes(existing.status)) {
      return next(
        new AppError(`Booking cannot be approved in "${existing.status}" status.`, 400)
      );
    }

    const needsPriceConfirmation =
      Boolean(existing.isBookingRequest) ||
      existing.amount == null ||
      existing.priceBreakdown?.totalAmount == null;

    const updateSet = {
      status: BOOKING_STATUS.CONFIRMED,
      confirmedAt: now,
      approvedBy: req.user._id,
      paymentStatus: PAYMENT_STATUS.SUCCESS,
    };

    let calculatedTotal = existing.priceBreakdown?.totalAmount ?? existing.amount ?? 0;

    if (needsPriceConfirmation) {
      const numericPrice = Number(req.body?.pricePerNight);
      if (!Number.isFinite(numericPrice) || numericPrice < 500) {
        return next(
          new AppError(
            'Confirmed pricePerNight (at least ₹500) is required to approve a booking request.',
            400
          )
        );
      }

      const sourceNote = String(req.body?.sourceNote || req.body?.priceSourceNote || '').trim();
      if (!sourceNote) {
        return next(
          new AppError('A source note explaining where the price came from is required.', 400)
        );
      }

      const settings = await PlatformSettings.getSettings();
      const priceBreakdown = calculateBookingPrice({
        pricePerNight: numericPrice,
        taxPercent: 12,
        nights: existing.nights,
        roomsBooked: existing.roomsBooked || 1,
        commissionPercent: settings.commissionPercent,
      });

      updateSet.priceBreakdown = priceBreakdown;
      updateSet.amount = priceBreakdown.totalAmount;
      updateSet.priceSourceNote = sourceNote;
      calculatedTotal = priceBreakdown.totalAmount;
    } else if (existing.amount == null && existing.priceBreakdown?.totalAmount != null) {
      updateSet.amount = existing.priceBreakdown.totalAmount;
    }

    const updatedBooking = await Booking.findOneAndUpdate(
      { _id: req.params.id, status: { $in: PENDING_BOOKING_STATUSES } },
      {
        $set: updateSet,
        $unset: { paymentExpiresAt: 1 },
      },
      { new: true }
    );

    if (!updatedBooking) {
      const latest = await Booking.findById(req.params.id);
      if (latest?.status === BOOKING_STATUS.CONFIRMED) {
        const existingPayment = await Payment.findOne({ booking: latest._id });
        return res.status(200).json({
          success: true,
          alreadyProcessed: true,
          message: 'Booking is already approved.',
          booking: latest,
          payment: existingPayment,
        });
      }
      return next(new AppError('Booking could not be approved because its status changed.', 409));
    }

    let payment;
    if (needsPriceConfirmation) {
      payment = await Payment.findOneAndUpdate(
        { booking: updatedBooking._id },
        {
          $set: {
            customer: updatedBooking.customer,
            resort: updatedBooking.resort,
            amount: calculatedTotal,
            bookingAmount: calculatedTotal,
            amountCharged: 0,
            method:
              updatedBooking.paymentMethod === 'not_applicable'
                ? 'UPI'
                : updatedBooking.paymentMethod || 'UPI',
            status: PAYMENT_STATUS.SUCCESS,
            verified: true,
            verifiedBy: req.user._id,
            paidAt: now,
          },
        },
        { new: true, upsert: true }
      );
    } else {
      payment = await Payment.findOneAndUpdate(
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
    }

    const [resort, room] = await Promise.all([
      Resort.findById(updatedBooking.resort).populate('owner', 'name email phone'),
      updatedBooking.room ? Room.findById(updatedBooking.room) : Promise.resolve(null),
    ]);

    await notificationService.notifyBookingConfirmed(updatedBooking, payment, resort, room, {
      skipAdmin: true,
    });

    res.status(200).json({
      success: true,
      message: needsPriceConfirmation
        ? `Booking request ${updatedBooking.bookingCode} approved with confirmed rate ₹${Number(
            req.body.pricePerNight
          ).toLocaleString('en-IN')}/night (Total: ₹${calculatedTotal.toLocaleString('en-IN')}).`
        : `Booking ${updatedBooking.bookingCode} approved and confirmed.`,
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
      { _id: req.params.id, status: { $in: PENDING_BOOKING_STATUSES } },
      {
        $set: {
          status: BOOKING_STATUS.CANCELLED,
          paymentStatus: PAYMENT_STATUS.REJECTED,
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
        (existingPayment?.status === PAYMENT_STATUS.REJECTED ||
          existing.paymentStatus === PAYMENT_STATUS.REJECTED)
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
    if (updatedBooking.room) {
      await releaseRoomNights(updatedBooking.room, nightKeys, updatedBooking.roomsBooked);
    } else {
      await releaseStayRequestNights(updatedBooking.resort, nightKeys);
    }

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
      updatedBooking.room ? Room.findById(updatedBooking.room).lean() : Promise.resolve(null),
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
const listAllReviews = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.status === 'published') filter.isApproved = true;
    else if (req.query.status === 'hidden') filter.moderationStatus = 'hidden';
    else if (req.query.status === 'flagged') {
      filter.$or = [{ moderationStatus: 'flagged' }, { 'reports.0': { $exists: true } }];
    }

    const reviews = await Review.find(filter)
      .populate('user', 'name email')
      .populate('resort', 'name slug')
      .populate('destination', 'name slug')
      .populate('booking', '_id bookingCode checkInDate checkOutDate')
      .populate('ownerReply.repliedBy', 'name')
      .populate('reports.reportedBy', 'name email role')
      .sort({ createdAt: -1 })
      .lean();
    res.status(200).json({ success: true, reviews });
  } catch (error) {
    next(error);
  }
};

const hideReview = async (req, res, next) => {
  try {
    const review = await Review.findById(req.params.id);
    if (!review) return next(new AppError('Review not found.', 404));
    review.isApproved = false;
    review.moderationStatus = 'hidden';
    review.hiddenReason = String(req.body?.reason || '').trim();
    review.moderatedBy = req.user._id;
    review.moderatedAt = new Date();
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

const unhideReview = async (req, res, next) => {
  try {
    const review = await Review.findById(req.params.id);
    if (!review) return next(new AppError('Review not found.', 404));
    review.isApproved = true;
    review.moderationStatus = 'published';
    review.hiddenReason = '';
    review.flaggedByFilter = false;
    review.flaggedWords = [];
    review.moderatedBy = req.user._id;
    review.moderatedAt = new Date();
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

const toggleReviewApproval = async (req, res, next) => {
  try {
    const review = await Review.findById(req.params.id);
    if (!review) return next(new AppError('Review not found.', 404));
    const nextApproved = !review.isApproved;
    review.isApproved = nextApproved;
    review.moderationStatus = nextApproved ? 'published' : 'hidden';
    review.moderatedBy = req.user._id;
    review.moderatedAt = new Date();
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
    const reason = String(req.body?.reason || req.query?.reason || '').trim();
    const review = await Review.findById(req.params.id)
      .populate('resort', 'name')
      .populate('destination', 'name');
    if (!review) return next(new AppError('Review not found.', 404));

    const targetType = review.targetType;
    const targetId = targetType === 'resort' ? review.resort?._id || review.resort : review.destination?._id || review.destination;
    const targetName = review.resort?.name || review.destination?.name || 'One State Many Worlds';

    await Review.findByIdAndDelete(req.params.id);
    await recalculateRating(targetType, targetId);

    await notificationService.notifyReviewModeration({
      review,
      action: 'deleted',
      reason,
      targetName,
    });

    res.status(200).json({ success: true, message: 'Review deleted.', reason });
  } catch (error) {
    next(error);
  }
};

const listEnquiries = async (req, res, next) => {
  try {
    const includeNewsletters = req.query.includeNewsletters === 'true';
    const baseFilter = includeNewsletters ? {} : { type: { $in: ['contact', 'stay_enquiry'] } };
    const statusFilter =
      req.query.status && ['new', 'replied', 'resolved'].includes(req.query.status)
        ? { ...baseFilter, status: req.query.status }
        : baseFilter;

    const [enquiries, allForCounts] = await Promise.all([
      Enquiry.find(statusFilter).populate('resort', 'name district').sort({ createdAt: -1 }).limit(200).lean(),
      Enquiry.find(baseFilter).select('status').lean(),
    ]);

    const counts = {
      all: allForCounts.length,
      new: allForCounts.filter((e) => e.status === 'new').length,
      replied: allForCounts.filter((e) => e.status === 'replied').length,
      resolved: allForCounts.filter((e) => e.status === 'resolved').length,
    };

    res.status(200).json({ success: true, enquiries, counts });
  } catch (error) {
    next(error);
  }
};

const updateEnquiryStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!['new', 'replied', 'resolved'].includes(status)) {
      return next(new AppError('Invalid enquiry status.', 400));
    }
    const enquiry = await Enquiry.findById(req.params.id);
    if (!enquiry) return next(new AppError('Enquiry not found.', 404));

    enquiry.status = status;
    if (status === 'replied') enquiry.repliedAt = new Date();
    if (status === 'resolved') enquiry.resolvedAt = new Date();
    await enquiry.save();

    res.status(200).json({ success: true, enquiry });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/payments/:id/verify
 * Admin-only separate payment verification action for manual QR/UPI payments.
 */
const verifyAdminPayment = async (req, res, next) => {
  try {
    const payment = await Payment.findById(req.params.id);
    if (!payment) return next(new AppError('Payment not found.', 404));

    payment.verified = true;
    payment.verifiedBy = req.user._id;
    payment.paidAt = payment.paidAt || new Date();
    if (payment.status === PAYMENT_STATUS.AWAITING_VERIFICATION) {
      payment.status = PAYMENT_STATUS.SUCCESS;
    }
    await payment.save();

    res.status(200).json({
      success: true,
      message: 'Payment marked as verified by admin.',
      payment,
    });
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
  hideResort,
  unhideResort,
  markResortVerified,
  listAllBookings,
  approvePendingBooking,
  rejectPendingBooking,
  verifyAdminPayment,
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
  hideReview,
  unhideReview,
  toggleReviewApproval,
  deleteReview,
  listEnquiries,
  updateEnquiryStatus,
};
