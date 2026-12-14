// ==============================================================================
// Stay / Resort Identifier Resolver
// Safely resolves internal Mongo ObjectIds, slugs, and public-source OpenStreetMap
// composite identifiers (e.g. "osm:node/1446853912" or "node/1446853912").
// Materializes read-only public OSM stays on demand when a booking request is created.
// ==============================================================================
const Resort = require('../models/Resort');
const osmDiscoveryService = require('./osmDiscoveryService');
const { RESORT_APPROVAL_STATUS } = require('../config/constants');

const isValidObjectId = (val) => /^[0-9a-fA-F]{24}$/.test(String(val || '').trim());

const decodeStayIdentifier = (raw) => {
  const str = String(raw || '').trim();
  if (!str) return '';
  try {
    return decodeURIComponent(str).trim();
  } catch {
    return str;
  }
};

const extractSourceId = (key) => {
  if (!key) return '';
  if (key.startsWith('osm:')) return key.slice(4);
  if (/^(node|way|relation)\/\d+$/.test(key)) return key;
  return '';
};

const slugifyStay = (value) =>
  String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '') || 'stay';

/**
 * Look up a stay without writing to MongoDB.
 * Returns { resort, isPersisted } or { resort: null, isPersisted: false }.
 */
const resolveStayReadOnly = async (stayIdentifier, slugHint = '') => {
  const key = decodeStayIdentifier(stayIdentifier);
  const hint = decodeStayIdentifier(slugHint);

  if (!key && !hint) {
    return { resort: null, isPersisted: false };
  }

  // 1. Direct MongoDB ObjectId lookup
  if (isValidObjectId(key)) {
    const dbResort = await Resort.findById(key).lean();
    return { resort: dbResort || null, isPersisted: Boolean(dbResort) };
  }

  // 2. Public-source OSM composite ID ("osm:node/1446853912") or raw sourceId ("node/1446853912")
  const sourceId = extractSourceId(key);
  const orConditions = [];
  if (sourceId) orConditions.push({ sourceId });
  if (hint) orConditions.push({ slug: hint });
  if (key && !sourceId) orConditions.push({ slug: key });

  if (orConditions.length > 0) {
    const dbResort = await Resort.findOne({ $or: orConditions }).lean();
    if (dbResort) {
      return { resort: dbResort, isPersisted: true };
    }
  }

  // 3. Fallback to OSM snapshot / Overpass in-memory index
  const osmMatch =
    (key ? osmDiscoveryService.findBySlugOrId(key) : null) ||
    (sourceId ? osmDiscoveryService.findBySlugOrId(sourceId) : null) ||
    (hint ? osmDiscoveryService.findBySlugOrId(hint) : null);

  if (osmMatch) {
    return { resort: osmMatch, isPersisted: false };
  }

  return { resort: null, isPersisted: false };
};

/**
 * Resolve an existing MongoDB Resort document or safely upsert a public-source
 * OSM listing so booking requests and date holds always attach to a persisted record.
 */
const ensureResortPersistedForRequest = async (stayIdentifier, { slugHint = '', snapshot = null } = {}) => {
  const key = decodeStayIdentifier(stayIdentifier);
  const { resort: resolved, isPersisted } = await resolveStayReadOnly(key, slugHint);

  if (resolved && isPersisted) {
    return Resort.findById(resolved._id).populate('owner', 'name email phone');
  }

  const osmData = resolved || snapshot;
  if (!osmData) {
    return null;
  }

  const sourceId = osmData.sourceId || extractSourceId(key);
  const lat = Number(osmData.latitude);
  const lon = Number(osmData.longitude);
  if (!osmData.name || !Number.isFinite(lat) || !Number.isFinite(lon)) {
    return null;
  }

  const baseSlug =
    osmData.slug ||
    slugHint ||
    `${slugifyStay(osmData.name)}-${slugifyStay(osmData.district || 'karnataka')}-${String(
      osmData.osmId || sourceId || Date.now()
    )
      .replace(/[^a-zA-Z0-9]/g, '')
      .slice(-6)}`;

  let uniqueSlug = baseSlug;
  const slugConflict = await Resort.findOne({ slug: uniqueSlug }).select('_id sourceId').lean();
  if (slugConflict && (!sourceId || slugConflict.sourceId !== sourceId)) {
    uniqueSlug = `${baseSlug}-${Date.now().toString(36).slice(-4)}`;
  }

  const filter = sourceId ? { sourceId } : { slug: uniqueSlug };
  const doc = await Resort.findOneAndUpdate(
    filter,
    {
      $setOnInsert: {
        name: String(osmData.name).trim(),
        slug: uniqueSlug,
        owner: null,
        district: osmData.district || 'Karnataka',
        region: osmData.region || 'Bengaluru region',
        address: osmData.address || '',
        latitude: lat,
        longitude: lon,
        shortDescription: '',
        description: '',
        propertyType: osmData.propertyType || 'Hotel',
        stayGroup: osmData.stayGroup || 'Hotels',
        listingStatus: 'listed',
        bookable: false,
        isSampleListing: false,
        sampleLabel: '',
        budgetLevel: null,
        startingPricePerNight: null,
        priceSourceUrl: '',
        amenities: [],
        images: [],
        contactPhone: osmData.contactPhone || osmData.phone || '',
        contactEmail: '',
        website: osmData.website || '',
        verifiedUrl: osmData.verifiedUrl || '',
        source: osmData.source || 'OpenStreetMap',
        sourceId: sourceId || undefined,
        osmId: String(osmData.osmId || (sourceId ? sourceId.split('/')[1] || '' : '')),
        osmType: osmData.osmType || (sourceId ? sourceId.split('/')[0] || 'node' : 'node'),
        lastVerified: osmData.lastVerified ? new Date(osmData.lastVerified) : new Date(),
        supportsPayAtProperty: false,
        approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
        isFeatured: false,
        isActive: true,
        averageRating: null,
        reviewCount: 0,
      },
    },
    { upsert: true, new: true }
  ).populate('owner', 'name email phone');

  return doc;
};

module.exports = {
  isValidObjectId,
  decodeStayIdentifier,
  extractSourceId,
  resolveStayReadOnly,
  ensureResortPersistedForRequest,
};
