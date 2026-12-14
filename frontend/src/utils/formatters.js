// ==============================================================================
// Display Name & Formatting Utilities
// Ensures technical slugs / lowercase names render in clean readable Title Case
// without altering underlying DB identifiers or route slugs.
// ==============================================================================

const LOWERCASE_WORDS = new Set(['and', 'or', 'of', 'the', 'in', 'at', 'to', 'by', 'for', 'on', 'with']);

/**
 * Formats a destination/stay/slug string into clean, properly capitalized display text.
 */
export function formatDisplayName(raw) {
  const input = String(raw || '').trim();
  if (!input) return '';

  // Clean underscores / excessive whitespace while preserving existing curated uppercase/parenthetical parts
  const cleaned = input.replace(/_/g, ' ').replace(/\s+/g, ' ');
  const looksSlugOrAllLower = /^[a-z0-9\s\-().,/]+$/.test(cleaned);

  if (!looksSlugOrAllLower && !/-/.test(cleaned)) {
    return cleaned;
  }

  return cleaned
    .replace(/-/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map((word, index) => {
      if (/^\(.*\)$/.test(word)) {
        const inner = word.slice(1, -1);
        return `(${formatDisplayName(inner)})`;
      }
      const lower = word.toLowerCase();
      if (index > 0 && LOWERCASE_WORDS.has(lower)) {
        return lower;
      }
      if (/^[A-Z]{2,}$/.test(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

export function formatInr(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num) || num <= 0) return '';
  return `₹${Math.round(num).toLocaleString('en-IN')}`;
}
