// ==============================================================================
// Unique Booking Code Generator
// Generates human-readable booking IDs such as KY-2026-48F9A2.
// ==============================================================================
const crypto = require('crypto');

const generateBookingCode = () => {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `KY-${year}-${suffix}`;
};

module.exports = {
  generateBookingCode,
};
