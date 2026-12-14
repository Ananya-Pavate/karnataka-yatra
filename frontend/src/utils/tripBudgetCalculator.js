// ==============================================================================
// Trip Budget Estimator Calculator (Frontend Mirror of Backend Logic)
// Provides instant client-side recalculation matching backend/utils/tripBudgetCalculator.js
// ==============================================================================

export const MIN_TRAVELLERS = 1;
export const MAX_TRAVELLERS = 20;
export const MIN_DAYS = 1;
export const MAX_DAYS = 30;

export const TIER_RATES = {
  budget: {
    label: 'Backpacker / Budget',
    shortLabel: 'Budget',
    roomPerNight: 1800,
    foodPerPersonPerDay: 650,
    cabBasePerDay: 2200,
    transitPerPersonPerDay: 350,
    activitiesPerPersonPerDay: 250,
    otherPerPersonPerDay: 200,
  },
  'mid-range': {
    label: 'Boutique / Mid-Range',
    shortLabel: 'Mid-Range',
    roomPerNight: 4200,
    foodPerPersonPerDay: 1200,
    cabBasePerDay: 3200,
    transitPerPersonPerDay: 550,
    activitiesPerPersonPerDay: 500,
    otherPerPersonPerDay: 350,
  },
  luxury: {
    label: 'Luxury Resort / Palace',
    shortLabel: 'Luxury',
    roomPerNight: 9500,
    foodPerPersonPerDay: 2500,
    cabBasePerDay: 5200,
    transitPerPersonPerDay: 900,
    activitiesPerPersonPerDay: 1100,
    otherPerPersonPerDay: 700,
  },
};

export const TRANSPORT_MODES = {
  shared_cab: 'Private Cab / Shared Vehicle',
  self_drive: 'Self-Drive Rental',
  public_transit: 'Public Transport (Bus / Train / Auto)',
};

export function clampTravellers(value) {
  const n = Math.trunc(Number(value));
  if (!Number.isFinite(n) || n < MIN_TRAVELLERS) return MIN_TRAVELLERS;
  if (n > MAX_TRAVELLERS) return MAX_TRAVELLERS;
  return n;
}

export function normalizeTier(rawTier) {
  if (!rawTier) return 'mid-range';
  const normalized = String(rawTier).trim().toLowerCase();
  if (TIER_RATES[normalized]) return normalized;
  if (normalized === 'low' || normalized === 'backpacker') return 'budget';
  if (normalized === 'mid' || normalized === 'moderate' || normalized === 'standard') return 'mid-range';
  if (normalized === 'high' || normalized === 'premium') return 'luxury';
  return 'mid-range';
}

export function getSharedVehiclePlan(travellers, mode) {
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

export function calculateTripBudget({
  travellers = 1,
  days = 3,
  tier = 'mid-range',
  transportMode = 'shared_cab',
  destinationName = 'Karnataka',
} = {}) {
  const safeTravellers = clampTravellers(travellers);
  const safeDays = Math.min(MAX_DAYS, Math.max(MIN_DAYS, Math.trunc(Number(days)) || 3));
  const resolvedTier = normalizeTier(tier);
  const resolvedTransport = TRANSPORT_MODES[transportMode] ? transportMode : 'shared_cab';
  const cfg = TIER_RATES[resolvedTier];

  const nights = Math.max(safeDays - 1, 1);
  const roomsRequired = Math.ceil(safeTravellers / 2);

  const accommodation = Math.round(cfg.roomPerNight * roomsRequired * nights);
  const food = Math.round(cfg.foodPerPersonPerDay * safeTravellers * safeDays);

  const vehiclePlan = getSharedVehiclePlan(safeTravellers, resolvedTransport);
  const localTransport = vehiclePlan.isShared
    ? Math.round(cfg.cabBasePerDay * vehiclePlan.multiplier * safeDays)
    : Math.round(cfg.transitPerPersonPerDay * safeTravellers * safeDays);

  const activities = Math.round(cfg.activitiesPerPersonPerDay * safeTravellers * safeDays);
  const otherExpenses = Math.round(cfg.otherPerPersonPerDay * safeTravellers * safeDays);

  const totalGroupBudget = accommodation + food + localTransport + activities + otherExpenses;
  const costPerPerson = Math.round(totalGroupBudget / safeTravellers);

  return {
    destinationName: String(destinationName || 'Karnataka').trim() || 'Karnataka',
    travellers: safeTravellers,
    days: safeDays,
    nights,
    tier: resolvedTier,
    tierLabel: cfg.label,
    transportMode: resolvedTransport,
    transportLabel: TRANSPORT_MODES[resolvedTransport],
    roomsRequired,
    vehiclePlan,
    breakdown: {
      accommodation,
      food,
      localTransport,
      activities,
      otherExpenses,
    },
    totalGroupBudget,
    costPerPerson,
    currency: 'INR',
  };
}
