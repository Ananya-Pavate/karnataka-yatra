// ==============================================================================
// Strict Email Format & Disposable Domain Validator (Backend)
// Rules:
//  - Trim leading/trailing spaces & lowercase
//  - Max 254 characters
//  - No internal spaces, no double dots ("..")
//  - Exactly one "@", valid domain with dot, valid ending (.com, .in, .co.in, .org, etc.)
//  - Optional disposable-domain rejection for signup
// ==============================================================================

const ALLOWED_EMAIL_ENDINGS = [
  'co.in',
  'org.in',
  'ac.in',
  'gov.in',
  'net.in',
  'com',
  'in',
  'org',
  'net',
  'edu',
  'gov',
  'io',
  'co',
  'info',
  'biz',
  'me',
  'app',
  'dev',
];

const DISPOSABLE_DOMAINS = new Set([
  'mailinator.com',
  'tempmail.com',
  'temp-mail.org',
  '10minutemail.com',
  'guerrillamail.com',
  'guerrillamail.org',
  'yopmail.com',
  'throwawaymail.com',
  'trashmail.com',
  'fakeinbox.com',
  'getnada.com',
  'sharklasers.com',
  'dispostable.com',
  'mintemail.com',
  'maildrop.cc',
  'mohmal.com',
  'emailondeck.com',
]);

/**
 * Validate and normalize an email string.
 * Returns { valid, email, message }.
 */
const validateEmailAddress = (rawEmail = '', { rejectDisposable = false } = {}) => {
  const email = String(rawEmail).trim().toLowerCase();

  if (!email || email.length > 254) {
    return { valid: false, email, message: 'Enter a valid email address' };
  }

  // Reject any whitespace inside the email
  if (/\s/.test(email)) {
    return { valid: false, email, message: 'Enter a valid email address' };
  }

  // Reject consecutive dots anywhere
  if (email.includes('..')) {
    return { valid: false, email, message: 'Enter a valid email address' };
  }

  const parts = email.split('@');
  if (parts.length !== 2) {
    return { valid: false, email, message: 'Enter a valid email address' };
  }

  const [localPart, domain] = parts;
  if (
    !localPart ||
    localPart.length > 64 ||
    localPart.startsWith('.') ||
    localPart.endsWith('.') ||
    !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(localPart)
  ) {
    return { valid: false, email, message: 'Enter a valid email address' };
  }

  if (
    !domain ||
    !domain.includes('.') ||
    domain.startsWith('.') ||
    domain.endsWith('.') ||
    domain.startsWith('-') ||
    domain.endsWith('-') ||
    !/^[a-z0-9.-]+$/.test(domain)
  ) {
    return { valid: false, email, message: 'Enter a valid email address' };
  }

  const labels = domain.split('.');
  if (labels.some((lbl) => !lbl || lbl.startsWith('-') || lbl.endsWith('-'))) {
    return { valid: false, email, message: 'Enter a valid email address' };
  }

  const hasValidEnding = ALLOWED_EMAIL_ENDINGS.some((tld) => domain.endsWith(`.${tld}`));
  if (!hasValidEnding) {
    return { valid: false, email, message: 'Enter a valid email address' };
  }

  if (rejectDisposable && DISPOSABLE_DOMAINS.has(domain)) {
    return {
      valid: false,
      email,
      message: 'Disposable email addresses are not allowed. Please use a permanent email.',
    };
  }

  return { valid: true, email, message: '' };
};

module.exports = {
  ALLOWED_EMAIL_ENDINGS,
  DISPOSABLE_DOMAINS,
  validateEmailAddress,
};
