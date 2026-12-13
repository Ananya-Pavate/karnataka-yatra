// ==============================================================================
// Room & Availability Calendar Controller
// Manages room inventory, live date availability checks, and owner date blocking.
// ==============================================================================
const Room = require('../models/Room');
const Resort = require('../models/Resort');
const { ROLES } = require('../config/constants');
const { AppError } = require('../middleware/errorHandler');
const { toUtcMidnight, toUtcDateKey } = require('../utils/priceCalculator');
const { checkRoomAvailability, getRoomCalendar } = require('../services/availabilityService');
const { releaseExpiredPendingBookings } = require('../services/bookingCleanupJob');

/**
 * Recompute and persist the resort's startingPricePerNight from active rooms.
 */
const syncResortStartingPrice = async (resortId) => {
  const rooms = await Room.find({ resort: resortId, isActive: true }).select('pricePerNight').lean();
  if (rooms.length > 0) {
    const minPrice = Math.min(...rooms.map((r) => r.pricePerNight));
    await Resort.findByIdAndUpdate(resortId, { startingPricePerNight: minPrice });
  } else {
    await Resort.findByIdAndUpdate(resortId, { startingPricePerNight: null });
  }
};

/**
 * POST /api/rooms
 * Owner adds a room type to their resort.
 */
const createRoom = async (req, res, next) => {
  try {
    const resort = await Resort.findById(req.body.resort);
    if (!resort) {
      return next(new AppError('Resort not found.', 404));
    }

    if (req.user.role !== ROLES.ADMIN && String(resort.owner) !== String(req.user._id)) {
      return next(new AppError('You can only add rooms to your own resort.', 403));
    }

    const room = await Room.create(req.body);
    await syncResortStartingPrice(resort._id);

    res.status(201).json({
      success: true,
      message: 'Room type created successfully.',
      room,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/rooms/:id
 * Owner updates room pricing, units, amenities, or active status.
 */
const updateRoom = async (req, res, next) => {
  try {
    const room = await Room.findById(req.params.id).populate('resort', 'owner');
    if (!room) {
      return next(new AppError('Room not found.', 404));
    }

    if (req.user.role !== ROLES.ADMIN && String(room.resort.owner) !== String(req.user._id)) {
      return next(new AppError('You are not authorized to edit this room.', 403));
    }

    const blockedFields = ['resort'];
    for (const key of Object.keys(req.body)) {
      if (!blockedFields.includes(key)) {
        room[key] = req.body[key];
      }
    }

    await room.save();
    await syncResortStartingPrice(room.resort._id);

    res.status(200).json({
      success: true,
      message: 'Room updated successfully.',
      room,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/rooms/:id/availability?checkIn=YYYY-MM-DD&checkOut=YYYY-MM-DD&rooms=1
 * Public endpoint to check room availability before booking.
 */
const checkAvailability = async (req, res, next) => {
  try {
    await releaseExpiredPendingBookings();

    const room = await Room.findById(req.params.id);
    if (!room || !room.isActive) {
      return next(new AppError('Room not found or inactive.', 404));
    }

    const { checkIn, checkOut, rooms = 1 } = req.query;
    if (!checkIn || !checkOut) {
      return next(new AppError('checkIn and checkOut dates are required.', 400));
    }

    const roomsBooked = Math.max(parseInt(rooms, 10) || 1, 1);
    const result = await checkRoomAvailability(room, checkIn, checkOut, roomsBooked);

    res.status(200).json({
      success: true,
      roomId: room._id,
      roomName: room.name,
      pricePerNight: room.pricePerNight,
      taxPercent: room.taxPercent,
      ...result,
    });
  } catch (error) {
    next(new AppError(error.message, 400));
  }
};

/**
 * GET /api/rooms/:id/calendar?start=YYYY-MM-DD&days=30
 * Day-by-day availability calendar for Resort Detail & Owner Dashboard.
 */
const getCalendar = async (req, res, next) => {
  try {
    await releaseExpiredPendingBookings();

    const room = await Room.findById(req.params.id);
    if (!room) {
      return next(new AppError('Room not found.', 404));
    }

    const days = parseInt(req.query.days, 10) || 30;
    const calendar = await getRoomCalendar(room, req.query.start, days);

    res.status(200).json({
      success: true,
      roomId: room._id,
      roomName: room.name,
      totalUnits: room.totalUnits,
      blockedDates: room.blockedDates,
      calendar,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/rooms/:id/block-dates
 * Owner blocks 1 or more units on specific dates (maintenance / offline bookings).
 */
const blockDates = async (req, res, next) => {
  try {
    const room = await Room.findById(req.params.id).populate('resort', 'owner');
    if (!room) {
      return next(new AppError('Room not found.', 404));
    }

    if (req.user.role !== ROLES.ADMIN && String(room.resort.owner) !== String(req.user._id)) {
      return next(new AppError('Not authorized to block dates for this room.', 403));
    }

    const { dates = [], blockedUnits = room.totalUnits, reason = 'Blocked by owner' } = req.body;
    if (!Array.isArray(dates) || dates.length === 0) {
      return next(new AppError('At least one date is required.', 400));
    }

    const clampedUnits = Math.min(Math.max(parseInt(blockedUnits, 10) || 1, 1), room.totalUnits);

    for (const rawDate of dates) {
      const normalized = toUtcMidnight(rawDate);
      const dateKey = toUtcDateKey(normalized);

      const existingIdx = room.blockedDates.findIndex(
        (b) => toUtcDateKey(b.date) === dateKey
      );
      if (existingIdx >= 0) {
        room.blockedDates[existingIdx].blockedUnits = clampedUnits;
        room.blockedDates[existingIdx].reason = reason;
      } else {
        room.blockedDates.push({ date: normalized, blockedUnits: clampedUnits, reason });
      }
    }

    await room.save();

    res.status(200).json({
      success: true,
      message: 'Dates blocked successfully.',
      blockedDates: room.blockedDates,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/rooms/:id/block-dates/:blockId
 * Owner unblocks a previously blocked date entry.
 */
const unblockDate = async (req, res, next) => {
  try {
    const room = await Room.findById(req.params.id).populate('resort', 'owner');
    if (!room) {
      return next(new AppError('Room not found.', 404));
    }

    if (req.user.role !== ROLES.ADMIN && String(room.resort.owner) !== String(req.user._id)) {
      return next(new AppError('Not authorized to unblock dates for this room.', 403));
    }

    room.blockedDates = room.blockedDates.filter(
      (b) => String(b._id) !== String(req.params.blockId)
    );
    await room.save();

    res.status(200).json({
      success: true,
      message: 'Date unblocked successfully.',
      blockedDates: room.blockedDates,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createRoom,
  updateRoom,
  checkAvailability,
  getCalendar,
  blockDates,
  unblockDate,
};
