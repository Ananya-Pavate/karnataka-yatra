// ==============================================================================
// Simple Abusive Word Filter for Guest Reviews & Owner Replies
// Flags abusive/profane terms for admin moderation instead of auto-publishing.
// ==============================================================================

const BLOCKED_WORDS = [
  'fuck',
  'fucking',
  'shit',
  'bitch',
  'bastard',
  'asshole',
  'dick',
  'cunt',
  'motherfucker',
  'bullshit',
  'slut',
  'whore',
  'dumbass',
  'idiot',
  'moron',
  'scam',
  'fraud',
  'bloody',
  'crap',
];

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const WORD_REGEX = new RegExp(`\\b(${BLOCKED_WORDS.map(escapeRegex).join('|')})\\b`, 'gi');

/**
 * Returns unique matched abusive words (lowercase) found in the provided text.
 */
const findAbusiveWords = (...texts) => {
  const combined = texts.filter(Boolean).join(' ');
  if (!combined) return [];
  const matches = combined.match(WORD_REGEX) || [];
  return Array.from(new Set(matches.map((m) => m.toLowerCase())));
};

module.exports = {
  BLOCKED_WORDS,
  findAbusiveWords,
};
