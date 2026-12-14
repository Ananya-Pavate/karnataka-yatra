// ==============================================================================
// Trip Budget Estimator Calculator (Shared Backend Logic)
// Computes group and per-person INR trip budgets with realistic shared-cost
// scaling for rooms (double occupancy) and local transportation.
// ==============================================================================

const MIN_TRAVELLERS = 1;
const MAX_TRAVELLERS = 20;
const MIN_DAYS = 1;
const MAX_DAYS = 30;

const TIER_RATES = {
  budget: {
    label: 'Backpacker / Budget',
    roomPerNight: 1800,
    foodPerPersonPerDay: 650,
    cabBasePerDay: 2200,
    transitPerPersonPerDay: 350,
    activitiesPerPersonPerDay: 250,
    otherPerPersonPerDay: 200,
  },
  'mid-range': {
    label: 'Boutique / Mid-Range',
    roomPerNight: 4200,
    foodPerPersonPerDay: 1200,
    cabBasePerDay: 3200,
    transitPerPersonPerDay: 550,
    activitiesPerPersonPerDay: 500,
    otherPerPersonPerDay: 350,
  },
  luxury: {
    label: 'Luxury Resort / Palace',
    roomPerNight: 9500,
    foodPerPersonPerDay: 2500,
    cabBasePerDay: 5200,
    transitPerPersonPerDay: 900,
    activitiesPerPersonPerDay: 1100,
    otherPerPersonPerDay: 700,
  },
};

const TRANSPORT_MODES = {
  shared_cab: 'Private Cab / Shared Vehicle',
  self_drive: 'Self-Drive Rental',
  public_transit: 'Public Transport (Bus / Train / Auto)',
};

function getSharedVehiclePlan(travellers, mode) {
  if (mode === 'public_transit') {
    return {
      vehicles: 0,
      multiplier: 0,
      vehicleLabel: 'Bus / Train / Local Auto (per person)',
      isShared: false,
    };
  }

  if (mode === 'self_drive') {
    if (travellers <= 4) {
      return { vehicles: 1, multiplier: 0.75, vehicleLabel: '1 Self-Drive Hatchback/Sedan', isShared: true };
    }
    if (travellers <= 7) {
      return { vehicles: 1, multiplier: 1.15, vehicleLabel: '1 Self-Drive SUV (7-seater)', isShared: true };
    }
    const cars = Math.ceil(travellers / 4);
    return {
      vehicles: cars,
      multiplier: Number((cars * 0.75).toFixed(2)),
      vehicleLabel: `${cars} Self-Drive Cars`,
      isShared: true,
    };
  }

  // Default: shared_cab (private cab / tempo traveller)
  if (travellers <= 4) {
    return { vehicles: 1, multiplier: 1.0, vehicleLabel: '1 Sedan / Hatchback Cab', isShared: true };
  }
  if (travellers <= 7) {
    return { vehicles: 1, multiplier: 1.45, vehicleLabel: '1 SUV / Innova (6–7 seater)', isShared: true };
  }
  if (travellers <= 12) {
    return { vehicles: 1, multiplier: 2.1, vehicleLabel: '1 Tempo Traveller (12-seater)', isShared: true };
  }
  if (travellers <= 16) {
    return { vehicles: 2, multiplier: 3.1, vehicleLabel: '1 Tempo Traveller + 1 Sedan', isShared: true };
  }
  return { vehicles: 2, multiplier: 4.0, vehicleLabel: '2 Tempo Travellers', isShared: true };
}

function normalizeTier(rawTier) {
  if (!rawTier) return 'mid-range';
  const normalized = String(rawTier).trim().toLowerCase();
  if (TIER_RATES[normalized]) return normalized;
  if (normalized === 'low' || normalized === 'backpacker') return 'budget';
  if (normalized === 'mid' || normalized === 'moderate' || normalized === 'standard') return 'mid-range';
  if (normalized === 'high' || normalized === 'premium') return 'luxury';
  return 'mid-range';
}

function calculateTripBudget({
  travellers = 1,
  days = 3,
  tier = 'mid-range',
  transportMode = 'shared_cab',
  destinationName = 'Karnataka',
} = {}) {
  const parsedTravellers = Number(travellers);
  if (!Number.isInteger(parsedTravellers) || parsedTravellers < MIN_TRAVELLERS || parsedTravellers > MAX_TRAVELLERS) {
    const err = new Error(
      `Number of travellers must be a whole number between ${MIN_TRAVELLERS} and ${MAX_TRAVELLERS}.`
    );
    err.statusCode = 400;
    throw err;
  }

  const parsedDays = Number(days);
  if (!Number.isInteger(parsedDays) || parsedDays < MIN_DAYS || parsedDays > MAX_DAYS) {
    const err = new Error(`Trip duration must be a whole number between ${MIN_DAYS} and ${MAX_DAYS} days.`);
    err.statusCode = 400;
    throw err;
  }

  const resolvedTier = normalizeTier(tier);
  const resolvedTransport = TRANSPORT_MODES[transportMode] ? transportMode : 'shared_cab';
  const cfg = TIER_RATES[resolvedTier];

  const nights = Math.max(parsedDays - 1, 1);
  // Standard double occupancy (2 travellers share 1 room)
  const roomsRequired = Math.ceil(parsedTravellers / 2);

  const accommodationCost = Math.round(cfg.roomPerNight * roomsRequired * nights);
  const foodCost = Math.round(cfg.foodPerPersonPerDay * parsedTravellers * parsedDays);

  const vehiclePlan = getSharedVehiclePlan(parsedTravellers, resolvedTransport);
  const transportCost = vehiclePlan.isShared
    ? Math.round(cfg.cabBasePerDay * vehiclePlan.multiplier * parsedDays)
    : Math.round(cfg.transitPerPersonPerDay * parsedTravellers * parsedDays);

  const activitiesCost = Math.round(cfg.activitiesPerPersonPerDay * parsedTravellers * parsedDays);
  const otherExpensesCost = Math.round(cfg.otherPerPersonPerDay * parsedTravellers * parsedDays);

  const totalGroupBudget =
    accommodationCost + foodCost + transportCost + activitiesCost + otherExpensesCost;
  const costPerPerson = Math.round(totalGroupBudget / parsedTravellers);

  return {
    destinationName: String(destinationName || 'Karnataka').trim() || 'Karnataka',
    travellers: parsedTravellers,
    days: parsedDays,
    nights,
    tier: resolvedTier,
    tierLabel: cfg.label,
    transportMode: resolvedTransport,
    transportLabel: TRANSPORT_MODES[resolvedTransport],
    roomsRequired,
    vehiclePlan,
    breakdown: {
      accommodation: accommodationCost,
      food: foodCost,
      localTransport: transportCost,
      activities: activitiesCost,
      otherExpenses: otherExpensesCost,
    },
    totalGroupBudget,
    costPerPerson,
    currency: 'INR',
  };
}

module.exports = {
  MIN_TRAVELLERS,
  MAX_TRAVELLERS,
  MIN_DAYS,
  MAX_DAYS,
  TIER_RATES,
  TRANSPORT_MODES,
  normalizeTier,
  calculateTripBudget,
};
