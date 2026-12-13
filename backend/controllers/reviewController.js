// ==============================================================================
// Reviews & Ratings Controller
// Enforces verified stays: resort reviews require a 'completed' booking at that
// resort by the authenticated customer.
// ==============================================================================
const mongoose = require('mongoose');
const Review = require('../models/Review');
const Booking = require('../models/Booking');
const Resort = require('../models/Resort');
const Destination = require('../models/Destination');
const { BOOKING_STATUS, ROLES } = require('../config/constants');
const { AppError } = require('../middleware/errorHandler');
const { findAbusiveWords } = require('../utils/profanityFilter');
const notificationService = require('../services/notificationService');

/**
 * Recalculate averageRating and reviewCount for a Resort or Destination.
 * Hidden and flagged reviews are excluded cleanly.
 */
const recalculateRating = async (targetType, targetId) => {
  if (!targetId) return;
  const normalizedId = mongoose.Types.ObjectId.isValid(targetId)
    ? new mongoose.Types.ObjectId(String(targetId))
    : targetId;
  const match =
    targetType === 'resort'
      ? { resort: normalizedId, isApproved: true, moderationStatus: { $ne: 'hidden' } }
      : { destination: normalizedId, isApproved: true, moderationStatus: { $ne: 'hidden' } };

  const stats = await Review.aggregate([
    { $match: match },
    {
      $group: {
        _id: null,
        avgRating: { $avg: '$rating' },
        count: { $sum: 1 },
      },
    },
  ]);

  const averageRating = stats[0] ? Math.round(stats[0].avgRating * 10) / 10 : 0;
  const reviewCount = stats[0] ? stats[0].count : 0;

  if (targetType === 'resort') {
    await Resort.findByIdAndUpdate(targetId, { averageRating, reviewCount });
  } else {
    await Destination.findByIdAndUpdate(targetId, { averageRating, reviewCount });
  }
};

/**
 * GET /api/reviews?resortId=...&destinationId=...
 */
const listReviews = async (req, res, next) => {
  try {
    const filter = { isApproved: true };
    if (req.query.resortId) filter.resort = req.query.resortId;
    if (req.query.destinationId) filter.destination = req.query.destinationId;

    const reviews = await Review.find(filter)
      .populate('user', 'name avatar')
      .populate('resort', 'name slug')
      .populate('destination', 'name slug')
      .populate('booking', '_id bookingCode checkInDate checkOutDate')
      .populate('ownerReply.repliedBy', 'name')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    res.status(200).json({
      success: true,
      count: reviews.length,
      reviews,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/reviews/my-bookings
 * Returns booking IDs that the signed-in customer has already reviewed.
 */
const listMyReviewedBookings = async (req, res, next) => {
  try {
    const rows = await Review.find({ user: req.user._id, booking: { $ne: null } })
      .select('booking targetType rating moderationStatus')
      .lean();
    res.status(200).json({
      success: true,
      bookingIds: rows.map((r) => String(r.booking)),
      reviews: rows,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/reviews/owner/my-resort-reviews
 * Returns reviews for resorts owned by the authenticated resort owner.
 */
const listOwnerReviews = async (req, res, next) => {
  try {
    const ownerResorts = await Resort.find({ owner: req.user._id }).select('_id name').lean();
    const resortIds = ownerResorts.map((r) => r._id);
    if (resortIds.length === 0) {
      return res.status(200).json({ success: true, reviews: [] });
    }

    const reviews = await Review.find({ resort: { $in: resortIds }, isApproved: true })
      .populate('user', 'name')
      .populate('resort', 'name slug')
      .populate('booking', '_id bookingCode checkInDate checkOutDate')
      .populate('ownerReply.repliedBy', 'name')
      .sort({ createdAt: -1 })
      .lean();

    res.status(200).json({ success: true, reviews });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/reviews
 * Enforces verified stays: BOTH resort and destination reviews require a
 * 'completed' booking belonging to the authenticated customer, one review per booking,
 * and abusive-word filtering (flagged reviews wait for admin review before publishing).
 */
const createReview = async (req, res, next) => {
  try {
    if (req.user.role !== ROLES.CUSTOMER) {
      return next(
        new AppError('Only customers with a completed booking can submit a review.', 403)
      );
    }

    const { targetType, resortId, destinationId, bookingId, rating, title, comment } = req.body;

    if (!bookingId) {
      return next(
        new AppError('Reviews require a completed booking ID for stay verification.', 400)
      );
    }

    const booking = await Booking.findOne({
      _id: bookingId,
      customer: req.user._id,
    }).populate('resort', 'name');

    if (!booking) {
      return next(new AppError('Completed booking not found for your account.', 404));
    }

    if (booking.status !== BOOKING_STATUS.COMPLETED) {
      return next(
        new AppError('You can submit a review only after your booking stay is completed.', 403)
      );
    }

    const existing = await Review.findOne({ booking: booking._id });
    if (existing) {
      return next(new AppError('Only one review is allowed per completed booking.', 409));
    }

    let targetName = booking.resort?.name || 'One State Many Worlds';

    if (targetType === 'resort') {
      if (!resortId) {
        return next(new AppError('resortId is required for resort reviews.', 400));
      }
      if (String(booking.resort?._id || booking.resort) !== String(resortId)) {
        return next(new AppError('Booking does not match this resort.', 403));
      }
    } else {
      if (!destinationId) {
        return next(new AppError('destinationId is required for destination reviews.', 400));
      }
      const dest = await Destination.findById(destinationId).select('name').lean();
      if (!dest) {
        return next(new AppError('Destination not found.', 404));
      }
      targetName = dest.name;
    }

    const matchedWords = findAbusiveWords(title, comment);
    const isFlagged = matchedWords.length > 0;

    const review = await Review.create({
      user: req.user._id,
      targetType,
      resort: targetType === 'resort' ? resortId : undefined,
      destination: targetType === 'destination' ? destinationId : undefined,
      booking: booking._id,
      rating,
      title,
      comment,
      isVerifiedStay: true,
      isApproved: !isFlagged,
      moderationStatus: isFlagged ? 'flagged' : 'published',
      flaggedByFilter: isFlagged,
      flaggedWords: matchedWords,
    });

    if (isFlagged) {
      await notificationService.notifyReviewModeration({
        review,
        action: 'flagged',
        targetName,
      });
      return res.status(201).json({
        success: true,
        flagged: true,
        message:
          'Your review was flagged by our content filter for admin review before publishing.',
        review,
      });
    }

    await recalculateRating(targetType, targetType === 'resort' ? resortId : destinationId);

    res.status(201).json({
      success: true,
      flagged: false,
      message:
        targetType === 'resort'
          ? 'Thank you for your verified stay review!'
          : 'Verified destination review published!',
      review,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/reviews/:id/reply
 * Allows the owning resort owner to post ONE public reply per review (no edit/hide).
 */
const replyToReview = async (req, res, next) => {
  try {
    const replyText = String(req.body.text || req.body.reply || '').trim();
    if (replyText.length < 3 || replyText.length > 1000) {
      return next(new AppError('Reply must be between 3 and 1000 characters.', 400));
    }

    const review = await Review.findById(req.params.id);
    if (!review) {
      return next(new AppError('Review not found.', 404));
    }

    if (review.targetType !== 'resort' || !review.resort) {
      return next(new AppError('Resort owners can only reply to reviews on their resort.', 400));
    }

    const resort = await Resort.findById(review.resort).select('owner name').lean();
    if (!resort || String(resort.owner) !== String(req.user._id)) {
      return next(new AppError('You are only allowed to reply to reviews on your own resort.', 403));
    }

    if (review.ownerReply?.text) {
      return next(new AppError('Only one public reply is allowed per review.', 409));
    }

    const matchedWords = findAbusiveWords(replyText);
    if (matchedWords.length > 0) {
      return next(
        new AppError('Reply contains inappropriate language and cannot be published.', 400)
      );
    }

    review.ownerReply = {
      text: replyText,
      repliedBy: req.user._id,
      repliedAt: new Date(),
    };
    await review.save();

    res.status(200).json({
      success: true,
      message: 'Public reply posted.',
      review,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/reviews/:id/report
 * Allows owners and customers to report a review for admin moderation.
 */
const reportReview = async (req, res, next) => {
  try {
    const reason = String(req.body.reason || 'Inappropriate content').trim().slice(0, 500);
    const review = await Review.findById(req.params.id);
    if (!review) {
      return next(new AppError('Review not found.', 404));
    }

    const alreadyReported = (review.reports || []).some(
      (rep) => String(rep.reportedBy) === String(req.user._id)
    );
    if (alreadyReported) {
      return next(new AppError('You have already reported this review.', 409));
    }

    review.reports.push({
      reportedBy: req.user._id,
      reporterRole: req.user.role,
      reason: reason || 'Inappropriate content',
    });
    await review.save();

    await notificationService.notifyReviewModeration({
      review,
      action: 'reported',
      actorUser: req.user,
      reason,
    });

    res.status(200).json({
      success: true,
      message: 'Review reported to the admin team for moderation.',
      review,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  listReviews,
  listMyReviewedBookings,
  listOwnerReviews,
  createReview,
  replyToReview,
  reportReview,
  recalculateRating,
};
