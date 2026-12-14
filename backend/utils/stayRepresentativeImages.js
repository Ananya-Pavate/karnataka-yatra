// ==============================================================================
// Deterministic Representative Stay Image Resolver (Backend)
// Maps propertyType -> one of 8 licensed folders under /images/stays/<type>/
// and picks a photo by hashing the stay's stable ID so neighbouring cards differ.
// ==============================================================================
const fs = require('fs');
const path = require('path');

const DEFAULT_COUNTS = {
  resort: 8,
  hotel: 8,
  homestay: 8,
  'guest-house': 8,
  hostel: 8,
  camp: 8,
  heritage: 8,
  'government-bungalow': 8,
};

let cachedManifest = null;
function getManifest() {
  if (cachedManifest) return cachedManifest;
  const manifestPath = path.join(__dirname, '..', 'data', 'representative-stay-images.json');
  if (fs.existsSync(manifestPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      if (parsed && parsed.manifest) {
        cachedManifest = parsed.manifest;
        return cachedManifest;
      }
    } catch {
      // fall through
    }
  }
  const fallback = {};
  for (const [slug, count] of Object.entries(DEFAULT_COUNTS)) {
    fallback[slug] = Array.from({ length: count }, (_, i) => `/images/stays/${slug}/${slug}-${i + 1}.jpg`);
  }
  cachedManifest = fallback;
  return cachedManifest;
}

function mapPropertyTypeToFolder(propertyType = '') {
  const t = String(propertyType).trim().toLowerCase();
  if (t.includes('government') || t.includes('bungalow')) return 'government-bungalow';
  if (t.includes('heritage') || t.includes('palace')) return 'heritage';
  if (t.includes('resort')) return 'resort';
  if (t.includes('homestay') || t.includes('coffee estate') || t.includes('chalet')) return 'homestay';
  if (t.includes('guest house') || t.includes('guesthouse') || t.includes('lodge')) return 'guest-house';
  if (t.includes('hostel') || t.includes('budget')) return 'hostel';
  if (t.includes('camp') || t.includes('eco lodge')) return 'camp';
  return 'hotel';
}

function hashStayKey(key = '') {
  const str = String(key || 'stay');
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

function getRepresentativeImageForStay(stay) {
  const folder = mapPropertyTypeToFolder(stay?.propertyType || stay?.type);
  const manifest = getManifest();
  const list = Array.isArray(manifest[folder]) && manifest[folder].length > 0 ? manifest[folder] : manifest.hotel || [];
  if (list.length === 0) return '';
  const key = stay?._id || stay?.sourceId || stay?.slug || stay?.name || 'stay';
  const idx = hashStayKey(key) % list.length;
  return list[idx];
}

module.exports = {
  mapPropertyTypeToFolder,
  hashStayKey,
  getRepresentativeImageForStay,
};
