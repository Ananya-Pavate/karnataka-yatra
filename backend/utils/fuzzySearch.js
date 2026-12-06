// ==============================================================================
// Fuzzy Search & Kannada/English Normalization Utility
// Handles typos ("Mysoor", "Chikmagalur", "Banglore"), Kannada script names,
// and alternate historical spellings (Mysore/Mysuru, Hubli/Hubballi, etc.).
// ==============================================================================

// Common alternate spelling normalization map for Karnataka places
const ALIAS_CANONICAL_MAP = {
  mysore: 'mysuru',
  mysoor: 'mysuru',
  bangalore: 'bengaluru',
  banglore: 'bengaluru',
  bengalooru: 'bengaluru',
  hubli: 'hubballi',
  belgaum: 'belagavi',
  mangalore: 'mangaluru',
  bijapur: 'vijayapura',
  gulbarga: 'kalaburagi',
  bellary: 'ballari',
  shimoga: 'shivamogga',
  chikmagalur: 'chikkamagaluru',
  chikmagaluru: 'chikkamagaluru',
  tumkur: 'tumakuru',
  hospet: 'hosapete',
  coorg: 'madikeri',
  mercara: 'madikeri',
  udipi: 'udupi',
  kaup: 'kapu',
  halebid: 'halebidu',
  seringapatam: 'srirangapatna',
};

/**
 * Normalize text for comparison (supports Unicode Kannada & Latin strings).
 */
const normalizeText = (text = '') => {
  return String(text)
    .toLowerCase()
    .trim()
    .replace(/[().,'’"-]/g, ' ')
    .replace(/\s+/g, ' ');
};

/**
 * Collapse repeated characters & normalize Indian transliteration quirks (oo->u, ee->i, etc.)
 * so typos like "Mysoor" or "Chikmagalur" match closely.
 */
const phoneticNormalize = (text = '') => {
  let s = normalizeText(text);
  if (ALIAS_CANONICAL_MAP[s]) {
    s = ALIAS_CANONICAL_MAP[s];
  }
  return s
    .replace(/oo/g, 'u')
    .replace(/ee/g, 'i')
    .replace(/([a-z])\1+/g, '$1')
    .replace(/y\b/g, 'i');
};

/**
 * Standard Levenshtein edit distance.
 */
const levenshtein = (a, b) => {
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const matrix = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 0; j <= b.length; j += 1) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }
  return matrix[a.length][b.length];
};

/**
 * Score how well `query` matches an array of candidate strings (English, Kannada, aliases).
 * Returns a score between 0 (no match) and 100 (exact match).
 */
const scoreCandidateMatch = (query, candidates = []) => {
  const qNorm = normalizeText(query);
  const qPhonetic = phoneticNormalize(query);
  if (!qNorm) return 0;

  let bestScore = 0;

  for (const rawCandidate of candidates) {
    if (!rawCandidate) continue;
    const cNorm = normalizeText(rawCandidate);
    const cPhonetic = phoneticNormalize(rawCandidate);

    if (cNorm === qNorm || cPhonetic === qPhonetic) {
      return 100;
    }

    if (cNorm.startsWith(qNorm) || cPhonetic.startsWith(qPhonetic)) {
      bestScore = Math.max(bestScore, 90);
      continue;
    }

    if (cNorm.includes(qNorm) || cPhonetic.includes(qPhonetic)) {
      bestScore = Math.max(bestScore, 80);
      continue;
    }

    // Token-level and full-string fuzzy Levenshtein checks
    const maxLen = Math.max(qPhonetic.length, cPhonetic.length);
    const dist = levenshtein(qPhonetic, cPhonetic);
    const similarity = maxLen > 0 ? 1 - dist / maxLen : 0;

    if (similarity >= 0.68) {
      bestScore = Math.max(bestScore, Math.round(similarity * 78));
    }

    // Check individual words inside multi-word names (e.g. "Falls", "Madikeri", "Coorg")
    const words = cPhonetic.split(' ');
    for (const word of words) {
      if (word.length < 3) continue;
      if (word.startsWith(qPhonetic)) {
        bestScore = Math.max(bestScore, 82);
      } else {
        const wordDist = levenshtein(qPhonetic, word);
        const wordSim = 1 - wordDist / Math.max(qPhonetic.length, word.length);
        if (wordSim >= 0.7) {
          bestScore = Math.max(bestScore, Math.round(wordSim * 75));
        }
      }
    }
  }

  return bestScore;
};

module.exports = {
  normalizeText,
  phoneticNormalize,
  levenshtein,
  scoreCandidateMatch,
};
