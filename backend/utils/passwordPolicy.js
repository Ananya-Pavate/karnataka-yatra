// ==============================================================================
// Password Strength & Security Policy Validator
// Enforces:
//  - 8 to 64 characters
//  - At least 1 uppercase, 1 lowercase, 1 digit, 1 special char
//  - No whitespace
//  - Must not contain the user's name or email local-part (before @)
//  - Must not match common/breached passwords (including Password123!)
// ==============================================================================

const COMMON_PASSWORD_BLOCKLIST = new Set([
  'password',
  'password123',
  'password123!',
  '12345678',
  '123456789',
  '1234567890',
  'qwerty123',
  'qwerty@123',
  'admin123',
  'admin@123',
  'welcome123',
  'welcome@123',
  'pass@123',
  'pass@1234',
  'test@123',
  'test@1234',
  'abcd@1234',
  'karnataka123',
  'karnataka@123',
  'iloveyou123',
  'letmein123',
  'changeme123',
]);

/**
 * Evaluate password rules and return structured checklist + errors.
 */
const evaluatePasswordPolicy = (password = '', { name = '', email = '' } = {}) => {
  const pwd = String(password);
  const lowerPwd = pwd.toLowerCase();

  // Extract email local part (before @) and name tokens (>= 3 chars)
  const emailPrefix = String(email).split('@')[0]?.trim().toLowerCase() || '';
  const nameTokens = String(name)
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.replace(/[^a-z0-9]/g, ''))
    .filter((t) => t.length >= 3);
  const fullCompactName = String(name).toLowerCase().replace(/[^a-z0-9]/g, '');

  const containsName =
    (fullCompactName.length >= 3 && lowerPwd.includes(fullCompactName)) ||
    nameTokens.some((tok) => lowerPwd.includes(tok));

  const containsEmailPrefix =
    emailPrefix.length >= 3 && lowerPwd.includes(emailPrefix);

  const isCommon = COMMON_PASSWORD_BLOCKLIST.has(lowerPwd);

  const checks = {
    length: pwd.length >= 8 && pwd.length <= 64,
    uppercase: /[A-Z]/.test(pwd),
    lowercase: /[a-z]/.test(pwd),
    number: /[0-9]/.test(pwd),
    special: /[^A-Za-z0-9\s]/.test(pwd),
    noSpaces: !/\s/.test(pwd) && pwd.length > 0,
    noPersonalInfo: !containsName && !containsEmailPrefix,
    notCommon: !isCommon,
  };

  const errors = [];
  if (!checks.length) errors.push('Password must be 8 to 64 characters long.');
  if (!checks.uppercase) errors.push('Password must include at least one uppercase letter.');
  if (!checks.lowercase) errors.push('Password must include at least one lowercase letter.');
  if (!checks.number) errors.push('Password must include at least one number.');
  if (!checks.special) errors.push('Password must include at least one special character.');
  if (!checks.noSpaces) errors.push('Password must not contain spaces.');
  if (containsName) errors.push('Password must not contain your name.');
  if (containsEmailPrefix) errors.push('Password must not contain the part of your email before @.');
  if (isCommon) errors.push('This password is too common. Please choose a stronger password.');

  return {
    valid: errors.length === 0,
    checks,
    errors,
  };
};

module.exports = {
  COMMON_PASSWORD_BLOCKLIST,
  evaluatePasswordPolicy,
};
