// ==============================================================================
// Client-Side Password Policy Mirror (Enforced identically on backend)
// ==============================================================================

export const COMMON_PASSWORD_BLOCKLIST = new Set([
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

export function evaluatePasswordPolicy(password = '', { name = '', email = '' } = {}) {
  const pwd = String(password);
  const lowerPwd = pwd.toLowerCase();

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
  const containsEmailPrefix = emailPrefix.length >= 3 && lowerPwd.includes(emailPrefix);
  const isCommon = COMMON_PASSWORD_BLOCKLIST.has(lowerPwd);

  const checks = {
    length: pwd.length >= 8 && pwd.length <= 64,
    uppercase: /[A-Z]/.test(pwd),
    lowercase: /[a-z]/.test(pwd),
    number: /[0-9]/.test(pwd),
    special: /[^A-Za-z0-9\s]/.test(pwd),
    noSpaces: !/\s/.test(pwd) && pwd.length > 0,
    noPersonalInfo: !containsName && !containsEmailPrefix,
    notCommon: !isCommon && pwd.length > 0,
  };

  const passedCount = Object.values(checks).filter(Boolean).length;
  let strength = 'Weak';
  if (passedCount === 8 && pwd.length >= 12) strength = 'Strong';
  else if (passedCount >= 6) strength = 'Medium';

  return {
    valid: passedCount === 8,
    checks,
    strength,
    passedCount,
  };
}
