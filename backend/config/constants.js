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

// Karnataka's 5 tourism macro-regions used across search, filtering, and analytics
const KARNATAKA_REGIONS = Object.freeze([
  'Coastal',
  'Malnad',
  'North Karnataka',
  'Old Mysore',
  'Bengaluru region',
]);

// Destination categories required across Home & Filter UI
const DESTINATION_CATEGORIES = Object.freeze([
  'Heritage',
  'Wildlife',
  'Beaches',
  'Hill Stations',
  'Temples',
  'Adventure',
  'Offbeat',
]);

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
  KARNATAKA_REGIONS,
  DESTINATION_CATEGORIES,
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
