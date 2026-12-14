// ==============================================================================
// Domain Constants for Karnataka Tourism & Resort Booking Platform
// ==============================================================================

const ROLES = Object.freeze({
  CUSTOMER: 'customer',
  RESORT_OWNER: 'resort_owner',
  ADMIN: 'admin',
});

const OWNER_APPROVAL_STATUS = Object.freeze({
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
});

const RESORT_APPROVAL_STATUS = Object.freeze({
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
});

const MAIN_REGIONS = Object.freeze(['North Karnataka', 'South Karnataka']);
const LEGACY_SUBREGIONS = Object.freeze(['Coastal', 'Malnad', 'Old Mysore', 'Bengaluru region']);

const NORTH_KARNATAKA_DISTRICTS = Object.freeze([
  'Bagalkot',
  'Ballari',
  'Belagavi',
  'Bidar',
  'Davanagere',
  'Dharwad',
  'Gadag',
  'Haveri',
  'Kalaburagi',
  'Koppal',
  'Raichur',
  'Uttara Kannada',
  'Vijayanagara',
  'Vijayapura',
  'Yadgir',
]);

// All accepted region enum values (two main regions + legacy sub-regions for backwards compatibility)
const KARNATAKA_REGIONS = Object.freeze([
  ...MAIN_REGIONS,
  ...LEGACY_SUBREGIONS,
]);

// Destination categories across Regional Exploration, Filters & Seeds (11 categories)
const DESTINATION_CATEGORIES = Object.freeze([
  'Heritage',
  'Temples and Pilgrimage',
  'Beaches',
  'Hill Stations',
  'Waterfalls',
  'Nature and Wildlife',
  'Historical Places and Forts',
  'Adventure',
  'Culture and Festivals',
  'Lakes and Backwaters',
  'Offbeat Destinations',
]);

const LEGACY_DESTINATION_CATEGORIES = Object.freeze([
  'Temples',
  'Wildlife',
  'Offbeat',
  'Historical Places',
]);
const ALL_DESTINATION_CATEGORIES = Object.freeze([
  ...DESTINATION_CATEGORIES,
  ...LEGACY_DESTINATION_CATEGORIES,
]);

const normalizeRegionForFilter = (region) => {
  const val = String(region || '').trim();
  if (!val || val === 'All Karnataka' || val === 'All') return null;
  if (val === 'South Karnataka') {
    return ['South Karnataka', 'Old Mysore', 'Malnad', 'Coastal', 'Bengaluru region'];
  }
  if (val === 'North Karnataka') {
    return ['North Karnataka'];
  }
  return [val];
};

const getMainRegionForDistrict = (district, fallbackRegion = '') => {
  if (NORTH_KARNATAKA_DISTRICTS.includes(district)) return 'North Karnataka';
  if (String(fallbackRegion).trim() === 'North Karnataka') return 'North Karnataka';
  return 'South Karnataka';
};

const CATEGORY_ALIAS_MAP = Object.freeze({
  heritage: ['Heritage'],
  'temples and pilgrimage': ['Temples and Pilgrimage', 'Temples'],
  temples: ['Temples and Pilgrimage', 'Temples'],
  'nature and wildlife': ['Nature and Wildlife', 'Wildlife'],
  wildlife: ['Nature and Wildlife', 'Wildlife'],
  'hill stations': ['Hill Stations'],
  waterfalls: ['Waterfalls'],
  beaches: ['Beaches'],
  adventure: ['Adventure'],
  'historical places and forts': ['Historical Places and Forts', 'Historical Places'],
  'historical places': ['Historical Places and Forts', 'Historical Places'],
  'culture and festivals': ['Culture and Festivals'],
  'lakes and backwaters': ['Lakes and Backwaters'],
  'offbeat destinations': ['Offbeat Destinations', 'Offbeat'],
  offbeat: ['Offbeat Destinations', 'Offbeat'],
});

const normalizeCategoryForFilter = (category) => {
  const key = String(category || '').trim().toLowerCase();
  if (!key || key === 'all' || key === 'all categories') return null;
  return CATEGORY_ALIAS_MAP[key] || [String(category).trim()];
};

const BUDGET_LEVELS = Object.freeze(['budget', 'mid-range', 'luxury']);

const SEASONS = Object.freeze(['Winter', 'Summer', 'Monsoon', 'All Year']);

// Booking lifecycle statuses (includes "confirmed - payment pending" for Pay at Property)
const BOOKING_STATUS = Object.freeze({
  PENDING: 'pending',
  PENDING_ADMIN_APPROVAL: 'PENDING_ADMIN_APPROVAL',
  CONFIRMED: 'confirmed',
  CONFIRMED_PAY_AT_PROPERTY: 'confirmed - payment pending',
  CANCELLED: 'cancelled',
  COMPLETED: 'completed',
  REFUNDED: 'refunded',
});

const PENDING_BOOKING_STATUSES = Object.freeze([
  BOOKING_STATUS.PENDING,
  BOOKING_STATUS.PENDING_ADMIN_APPROVAL,
]);

const PAYMENT_METHODS = Object.freeze([
  'upi',
  'UPI',
  'card',
  'netbanking',
  'wallet',
  'pay_at_property',
  'not_applicable',
]);

const PAYMENT_STATUS = Object.freeze({
  CREATED: 'created',
  AUTHORIZED: 'authorized',
  CAPTURED: 'captured',
  AWAITING_VERIFICATION: 'awaiting_verification',
  SUCCESS: 'SUCCESS',
  REJECTED: 'rejected',
  PAY_AT_PROPERTY: 'pay_at_property',
  NOT_APPLICABLE: 'not_applicable',
  FAILED: 'failed',
  REFUNDED: 'refunded',
  PARTIALLY_REFUNDED: 'partially_refunded',
});

// All 31 official districts of Karnataka (including Vijayanagara carved out in 2021)
const KARNATAKA_DISTRICTS = Object.freeze([
  'Bagalkot',
  'Ballari',
  'Belagavi',
  'Bengaluru Rural',
  'Bengaluru Urban',
  'Bidar',
  'Chamarajanagar',
  'Chikkaballapur',
  'Chikkamagaluru',
  'Chitradurga',
  'Dakshina Kannada',
  'Davanagere',
  'Dharwad',
  'Gadag',
  'Hassan',
  'Haveri',
  'Kalaburagi',
  'Kodagu',
  'Kolar',
  'Koppal',
  'Mandya',
  'Mysuru',
  'Raichur',
  'Ramanagara',
  'Shivamogga',
  'Tumakuru',
  'Udupi',
  'Uttara Kannada',
  'Vijayanagara',
  'Vijayapura',
  'Yadgir',
]);

const PROPERTY_TYPE_TO_STAY_GROUP = Object.freeze({
  Resort: 'Resorts',
  'Heritage Resort': 'Resorts',
  'Eco Lodge': 'Resorts',
  'Coffee Estate Stay': 'Resorts',
  'Beach Resort': 'Resorts',
  'Luxury Palace': 'Resorts',
  Hotel: 'Hotels',
  'Boutique Hotel': 'Hotels',
  Motel: 'Hotels',
  'Boutique Homestay': 'Homestays',
  Homestay: 'Homestays',
  'Guest House': 'Homestays',
  Chalet: 'Homestays',
  Apartment: 'Homestays',
  Hostel: 'Budget stays',
  'Camp Site': 'Budget stays',
  'Forest Camp': 'Budget stays',
  Lodge: 'Budget stays',
  'Budget Stay': 'Budget stays',
});

const inferStayGroup = (propertyType) => PROPERTY_TYPE_TO_STAY_GROUP[propertyType] || 'Hotels';

module.exports = {
  ROLES,
  OWNER_APPROVAL_STATUS,
  RESORT_APPROVAL_STATUS,
  MAIN_REGIONS,
  LEGACY_SUBREGIONS,
  NORTH_KARNATAKA_DISTRICTS,
  KARNATAKA_REGIONS,
  DESTINATION_CATEGORIES,
  ALL_DESTINATION_CATEGORIES,
  normalizeRegionForFilter,
  getMainRegionForDistrict,
  normalizeCategoryForFilter,
  BUDGET_LEVELS,
  SEASONS,
  BOOKING_STATUS,
  PENDING_BOOKING_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_STATUS,
  KARNATAKA_DISTRICTS,
  PROPERTY_TYPE_TO_STAY_GROUP,
  inferStayGroup,
};
