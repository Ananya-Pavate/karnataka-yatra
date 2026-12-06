// ==============================================================================
// Reviews & Ratings Controller
// Enforces verified stays: resort reviews require a 'completed' booking at that
// resort by the authenticated customer.
// ==============================================================================
const Review = require('../models/Review');
const Booking = require('../models/Booking');
const Resort = require('../models/Resort');
const Destination = require('../models/Destination');
const { BOOKING_STATUS } = require('../config/constants');
const { AppError } = require('../middleware/errorHandler');

/**
 * Recalculate averageRating and reviewCount for a Resort or Destination.
 */
const recalculateRating = async (targetType, targetId) => {
  const match =
    targetType === 'resort'
      ? { resort: targetId, isApproved: true }
      : { destination: targetId, isApproved: true };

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
 * POST /api/reviews
 * Create a verified-stay resort review (requires completed booking) or destination review.
 */
const createReview = async (req, res, next) => {
  try {
    const { targetType, resortId, destinationId, bookingId, rating, title, comment } = req.body;

    if (targetType === 'resort') {
      if (!resortId || !bookingId) {
        return next(
          new AppError('Resort reviews require a completed booking ID for stay verification.', 400)
        );
      }

      const booking = await Booking.findOne({
        _id: bookingId,
        customer: req.user._id,
        resort: resortId,
      });

      if (!booking) {
        return next(new AppError('Booking not found for this resort.', 404));
      }

      if (booking.status !== BOOKING_STATUS.COMPLETED) {
        return next(
          new AppError('You can leave a resort review only after your stay is completed.', 403)
        );
      }

      const existing = await Review.findOne({ booking: booking._id });
      if (existing) {
        return next(new AppError('You have already submitted a review for this stay.', 409));
      }

      const review = await Review.create({
        user: req.user._id,
        targetType: 'resort',
        resort: resortId,
        booking: booking._id,
        rating,
        title,
        comment,
        isVerifiedStay: true,
      });

      await recalculateRating('resort', review.resort);

      return res.status(201).json({
        success: true,
        message: 'Thank you for your verified stay review!',
        review,
      });
    }

    // Destination review
    if (!destinationId) {
      return next(new AppError('destinationId is required for destination reviews.', 400));
    }

    const review = await Review.create({
      user: req.user._id,
      targetType: 'destination',
      destination: destinationId,
      rating,
      title,
      comment,
      isVerifiedStay: false,
    });

    await recalculateRating('destination', review.destination);

    res.status(201).json({
      success: true,
      message: 'Destination review submitted!',
      review,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  listReviews,
  createReview,
  recalculateRating,
};
