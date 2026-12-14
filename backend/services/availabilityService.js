// ==============================================================================
// Room Availability & Atomic Reservation Service
// Prevents double-booking across simultaneous requests using atomic per-night
// inventory counters in RoomNightLedger combined with owner blockedDates.
// ==============================================================================
const RoomNightLedger = require('../models/RoomNightLedger');
const StayNightHold = require('../models/StayNightHold');
const { toUtcDateKey, getStayNightKeys } = require('../utils/priceCalculator');

/**
 * Build a map of YYYY-MM-DD -> blockedUnits from a Room's blockedDates array.
 */
const getBlockedUnitsMap = (room) => {
  const map = new Map();
  for (const entry of room.blockedDates || []) {
    const key = toUtcDateKey(entry.date);
    map.set(key, (map.get(key) || 0) + entry.blockedUnits);
  }
  return map;
};

/**
 * Read-only availability check across a date range for UI & pre-validation.
 */
const checkRoomAvailability = async (room, checkInDate, checkOutDate, roomsBooked = 1) => {
  const nightKeys = getStayNightKeys(checkInDate, checkOutDate);
  const blockedMap = getBlockedUnitsMap(room);

  const ledgerDocs = await RoomNightLedger.find({
    room: room._id,
    dateKey: { $in: nightKeys },
  }).lean();

  const bookedMap = new Map(ledgerDocs.map((d) => [d.dateKey, d.bookedUnits]));

  let minAvailableUnits = room.totalUnits;
  const nightDetails = nightKeys.map((dateKey) => {
    const blockedUnits = blockedMap.get(dateKey) || 0;
    const bookedUnits = bookedMap.get(dateKey) || 0;
    const availableUnits = Math.max(0, room.totalUnits - blockedUnits - bookedUnits);
    if (availableUnits < minAvailableUnits) {
      minAvailableUnits = availableUnits;
    }
    return {
      dateKey,
      totalUnits: room.totalUnits,
      blockedUnits,
      bookedUnits,
      availableUnits,
    };
  });

  return {
    available: minAvailableUnits >= roomsBooked,
    minAvailableUnits,
    nights: nightKeys.length,
    nightKeys,
    nightDetails,
  };
};

/**
 * Atomically reserve `roomsBooked` for every night in `nightKeys`.
 * Uses conditional MongoDB `findOneAndUpdate` so concurrent requests cannot overbook.
 * Rolls back any already-reserved nights if any single night lacks capacity.
 */
const reserveRoomNights = async (room, nightKeys, roomsBooked) => {
  const blockedMap = getBlockedUnitsMap(room);
  const reservedSoFar = [];

  try {
    for (const dateKey of nightKeys) {
      const blockedUnits = blockedMap.get(dateKey) || 0;
      const maxAllowedBooked = room.totalUnits - blockedUnits - roomsBooked;

      if (maxAllowedBooked < 0) {
        throw new Error(`No rooms available on ${dateKey} (blocked or insufficient inventory).`);
      }

      // Ensure the ledger document exists for this (room, dateKey)
      try {
        await RoomNightLedger.updateOne(
          { room: room._id, dateKey },
          { $setOnInsert: { room: room._id, dateKey, bookedUnits: 0 } },
          { upsert: true }
        );
      } catch (err) {
        // Ignore E11000 race on simultaneous upsert
        if (err.code !== 11000) throw err;
      }

      // Atomic conditional increment: succeeds ONLY if bookedUnits <= maxAllowedBooked
      const updated = await RoomNightLedger.findOneAndUpdate(
        {
          room: room._id,
          dateKey,
          bookedUnits: { $lte: maxAllowedBooked },
        },
        {
          $inc: { bookedUnits: roomsBooked },
        },
        { new: true }
      );

      if (!updated) {
        throw new Error(`Selected room is sold out on ${dateKey}. Please choose different dates.`);
      }

      reservedSoFar.push(dateKey);
    }
  } catch (error) {
    // Roll back any nights locked before the conflict
    if (reservedSoFar.length > 0) {
      await releaseRoomNights(room._id, reservedSoFar, roomsBooked);
    }
    throw error;
  }
};

/**
 * Release previously reserved rooms (on cancellation, refund, or 15-min timeout).
 */
const releaseRoomNights = async (roomId, nightKeys, roomsBooked) => {
  if (!nightKeys || nightKeys.length === 0 || roomsBooked <= 0) return;

  await RoomNightLedger.updateMany(
    {
      room: roomId,
      dateKey: { $in: nightKeys },
      bookedUnits: { $gte: roomsBooked },
    },
    {
      $inc: { bookedUnits: -roomsBooked },
    }
  );
};

/**
 * Generate a day-by-day availability calendar for a room (defaults to next 30 days).
 */
const getRoomCalendar = async (room, startDateInput, daysCount = 30) => {
  const start = startDateInput ? new Date(startDateInput) : new Date();
  const clampedDays = Math.min(Math.max(daysCount, 1), 90);
  const blockedMap = getBlockedUnitsMap(room);

  const dateKeys = [];
  for (let i = 0; i < clampedDays; i += 1) {
    const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() + i));
    dateKeys.push(toUtcDateKey(d));
  }

  const ledgerDocs = await RoomNightLedger.find({
    room: room._id,
    dateKey: { $in: dateKeys },
  }).lean();
  const bookedMap = new Map(ledgerDocs.map((d) => [d.dateKey, d.bookedUnits]));

  return dateKeys.map((dateKey) => {
    const blockedUnits = blockedMap.get(dateKey) || 0;
    const bookedUnits = bookedMap.get(dateKey) || 0;
    const availableUnits = Math.max(0, room.totalUnits - blockedUnits - bookedUnits);
    return {
      date: dateKey,
      totalUnits: room.totalUnits,
      blockedUnits,
      bookedUnits,
      availableUnits,
      isAvailable: availableUnits > 0,
    };
  });
};

/**
 * Check date availability for stays without pre-configured room pricing (unpriced booking requests).
 */
const checkStayRequestAvailability = async (resortId, checkInDate, checkOutDate) => {
  const nightKeys = getStayNightKeys(checkInDate, checkOutDate);
  const existingHolds = await StayNightHold.find({
    resort: resortId,
    dateKey: { $in: nightKeys },
  })
    .select('dateKey')
    .lean();

  const conflictDates = existingHolds.map((h) => h.dateKey);
  return {
    available: conflictDates.length === 0,
    minAvailableUnits: conflictDates.length === 0 ? 1 : 0,
    nights: nightKeys.length,
    nightKeys,
    conflictDates,
  };
};

/**
 * Atomically hold requested nights for an unpriced stay so overlapping dates cannot be double-requested.
 */
const reserveStayRequestNights = async (resortId, nightKeys, bookingId = null) => {
  const heldSoFar = [];
  try {
    for (const dateKey of nightKeys) {
      try {
        await StayNightHold.create({ resort: resortId, dateKey, booking: bookingId });
        heldSoFar.push(dateKey);
      } catch (err) {
        if (err.code === 11000) {
          throw new Error(
            `Selected dates are already held on ${dateKey} for another pending or confirmed booking.`
          );
        }
        throw err;
      }
    }
  } catch (error) {
    if (heldSoFar.length > 0) {
      await StayNightHold.deleteMany({ resort: resortId, dateKey: { $in: heldSoFar } });
    }
    throw error;
  }
};

/**
 * Release previously held request nights (on rejection, cancellation, or timeout expiry).
 */
const releaseStayRequestNights = async (resortId, nightKeys) => {
  if (!resortId || !nightKeys || nightKeys.length === 0) return;
  await StayNightHold.deleteMany({
    resort: resortId,
    dateKey: { $in: nightKeys },
  });
};

module.exports = {
  checkRoomAvailability,
  reserveRoomNights,
  releaseRoomNights,
  getRoomCalendar,
  checkStayRequestAvailability,
  reserveStayRequestNights,
  releaseStayRequestNights,
};
