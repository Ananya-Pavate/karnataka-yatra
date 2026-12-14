// ==============================================================================
// Master Database Seeder
// Idempotently upserts:
//  - Karnataka Destinations (all regional + offbeat JSON batches, by slug)
//  - Packages, Travel Stories & Festivals (by slug)
//  - Admin user from ADMIN_EMAIL & ADMIN_PASSWORD (by email)
//  - Sample Stays, Rooms & Owner/Customer accounts in non-production OR when
//    ALLOW_SAMPLE_DATA=true in production (never deletes users, bookings, or payments).
// ==============================================================================
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const Destination = require('../models/Destination');
const User = require('../models/User');
const Resort = require('../models/Resort');
const Room = require('../models/Room');
const Booking = require('../models/Booking');
const PlatformSettings = require('../models/PlatformSettings');
const Package = require('../models/Package');
const Blog = require('../models/Blog');
const Festival = require('../models/Festival');
const {
  ROLES,
  OWNER_APPROVAL_STATUS,
  RESORT_APPROVAL_STATUS,
  getMainRegionForDistrict,
} = require('../config/constants');
const { DEMO_RESTORE_SLUGS, restoreDemoSampleStays } = require('./restoreDemoStays');
const { PACKAGES_SEED, BLOGS_SEED, FESTIVALS_SEED } = require('./content.seed');
const env = require('../config/env');
const { computeStayPriceEstimate } = require('../config/priceEstimates');
const { getRepresentativeImageForStay } = require('../utils/stayRepresentativeImages');

const BATCH_FILES = [
  'destinations-north-karnataka.json',
  'destinations-old-mysore.json',
  'destinations-malnad.json',
  'destinations-coastal.json',
  'destinations-bengaluru.json',
  'destinations-offbeat.json',
];

const loadAllDestinationBatches = () => {
  const all = [];
  const seenSlugs = new Set();

  for (const filename of BATCH_FILES) {
    const filePath = path.join(__dirname, filename);
    const items = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    for (const item of items) {
      if (seenSlugs.has(item.slug)) {
        throw new Error(`Duplicate destination slug detected: ${item.slug}`);
      }
      seenSlugs.add(item.slug);
      all.push({
        ...item,
        location: {
          type: 'Point',
          coordinates: [item.longitude, item.latitude],
        },
        imageAlt: `${item.name} (${item.name_kn}) in ${item.district}, Karnataka`,
      });
    }
  }
  return all;
};

const seedDestinations = async () => {
  const destinations = loadAllDestinationBatches();
  const operations = destinations.map((dest) => ({
    updateOne: {
      filter: { slug: dest.slug },
      update: { $set: dest },
      upsert: true,
    },
  }));

  await Destination.bulkWrite(operations);
  const total = await Destination.countDocuments();
  console.log(`[Seed] Upserted ${destinations.length} destinations (total in DB: ${total})`);
};

const DEV_FALLBACK_PASSWORD =
  process.env.SEED_DEMO_PASSWORD || `Ky${crypto.randomBytes(12).toString('base64url')}1!`;

const upsertSeedUser = async (payload) => {
  const email = String(payload.email || '').trim().toLowerCase();
  let user = await User.findOne({ email });
  if (!user) {
    user = new User({
      ...payload,
      email,
      isActive: true,
      failedLoginAttempts: 0,
      acceptedTermsAt: new Date(),
    });
  } else {
    if (payload.role === ROLES.ADMIN && payload.name) {
      user.name = payload.name;
    }
    user.role = payload.role;
    user.isActive = true;
    user.password = payload.password;
    user.failedLoginAttempts = 0;
    user.lockUntil = undefined;
    user.acceptedTermsAt = user.acceptedTermsAt || new Date();
    if (payload.ownerProfile) {
      user.ownerProfile = {
        ...(user.ownerProfile?.toObject ? user.ownerProfile.toObject() : user.ownerProfile || {}),
        ...payload.ownerProfile,
      };
    }
  }
  await user.save();
  return user;
};

const seedDemoUsersAndResorts = async () => {
  await PlatformSettings.getSettings();

  if (
    !env.adminEmail ||
    !env.adminPassword ||
    env.isPlaceholderValue(env.adminEmail) ||
    env.isPlaceholderValue(env.adminPassword)
  ) {
    throw new Error(
      'ADMIN_EMAIL and ADMIN_PASSWORD must be set to non-placeholder values before running seed.'
    );
  }

  const admin = await upsertSeedUser({
    name: 'One State Many Worlds Admin',
    email: env.adminEmail,
    phone: '9845000001',
    password: env.adminPassword,
    role: ROLES.ADMIN,
  });
  console.log(`[Seed] Verified admin account (${admin.email}).`);

  const isProd = env.nodeEnv === 'production';
  const shouldSeedSampleData = !isProd || env.allowSampleData;

  if (!shouldSeedSampleData) {
    console.log(
      '[Seed] Production mode without ALLOW_SAMPLE_DATA=true: skipped sample stays and demo owner/customer accounts.'
    );
    return;
  }

  let ownerEmail = String(env.ownerEmail || '').trim().toLowerCase();
  let ownerPassword = String(env.ownerPassword || '');

  if (isProd) {
    if (
      !ownerEmail ||
      !ownerPassword ||
      env.isPlaceholderValue(ownerEmail) ||
      env.isPlaceholderValue(ownerPassword)
    ) {
      throw new Error(
        'ALLOW_SAMPLE_DATA=true in production requires valid non-placeholder OWNER_EMAIL and OWNER_PASSWORD so sample stays link to an approved owner.'
      );
    }
  } else {
    ownerEmail = ownerEmail && !env.isPlaceholderValue(ownerEmail) ? ownerEmail : 'owner@example.com';
    ownerPassword =
      ownerPassword && !env.isPlaceholderValue(ownerPassword) ? ownerPassword : DEV_FALLBACK_PASSWORD;
  }

  const stayOwner = await upsertSeedUser({
    name: 'Raghavendra Rao',
    email: ownerEmail,
    phone: '9845000002',
    password: ownerPassword,
    role: ROLES.RESORT_OWNER,
    ownerProfile: {
      businessName: 'Heritage & Ghats Hospitality Pvt Ltd',
      gstNumber: '29AABCH1234F1Z5',
      district: 'Mysuru',
      address: 'Nazarbad, Mysuru, Karnataka',
      approvalStatus: OWNER_APPROVAL_STATUS.APPROVED,
      rejectionReason: '',
      reviewedBy: admin._id,
      reviewedAt: new Date(),
    },
  });

  if (
    !stayOwner ||
    stayOwner.role !== ROLES.RESORT_OWNER ||
    stayOwner.ownerProfile?.approvalStatus !== OWNER_APPROVAL_STATUS.APPROVED
  ) {
    throw new Error('Seed failed: could not verify an approved resort_owner account.');
  }

  // Optional / dev customer account
  const hasExplicitCustomer =
    env.customerEmail &&
    env.customerPassword &&
    !env.isPlaceholderValue(env.customerEmail) &&
    !env.isPlaceholderValue(env.customerPassword);

  if (hasExplicitCustomer || !isProd) {
    const custEmail = hasExplicitCustomer
      ? String(env.customerEmail).trim().toLowerCase()
      : 'traveler@example.com';
    const custPassword = hasExplicitCustomer ? String(env.customerPassword) : DEV_FALLBACK_PASSWORD;

    await upsertSeedUser({
      name: 'Ananya Kulkarni',
      email: custEmail,
      phone: '9845000003',
      password: custPassword,
      role: ROLES.CUSTOMER,
    });
  }

  await restoreDemoSampleStays({ ownerUser: stayOwner });
};

const OSM_TYPE_MAP = {
  hotel: { propertyType: 'Hotel', stayGroup: 'Hotels' },
  resort: { propertyType: 'Resort', stayGroup: 'Resorts' },
  guest_house: { propertyType: 'Guest House', stayGroup: 'Homestays' },
  hostel: { propertyType: 'Hostel', stayGroup: 'Budget stays' },
  motel: { propertyType: 'Motel', stayGroup: 'Hotels' },
  chalet: { propertyType: 'Chalet', stayGroup: 'Homestays' },
  apartment: { propertyType: 'Apartment', stayGroup: 'Homestays' },
  camp_site: { propertyType: 'Camp Site', stayGroup: 'Budget stays' },
};

const slugifyStay = (value) =>
  String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '') || 'stay';

const seedRealStays = async () => {
  const realStaysPath = path.join(__dirname, 'real-stays.json');
  if (!fs.existsSync(realStaysPath)) {
    console.warn('[Seed] real-stays.json not found; skipping real stays seed.');
    return;
  }

  // Ensure legacy non-demo sample stays remain archived (never deleted)
  await Resort.updateMany(
    { isSampleListing: true, slug: { $nin: DEMO_RESTORE_SLUGS }, isActive: true },
    { $set: { isActive: false, bookable: false, sampleLabel: 'Archived sample listing' } }
  );

  const rawStays = JSON.parse(fs.readFileSync(realStaysPath, 'utf8'));
  const hiddenStaysPath = path.join(__dirname, 'hidden-stays.json');
  const hiddenBlocklist = fs.existsSync(hiddenStaysPath)
    ? JSON.parse(fs.readFileSync(hiddenStaysPath, 'utf8'))
    : [];
  const hiddenBySourceId = new Map(
    (Array.isArray(hiddenBlocklist) ? hiddenBlocklist : [])
      .filter((h) => h && h.sourceId)
      .map((h) => [String(h.sourceId), h])
  );

  const [destinations, existingResorts] = await Promise.all([
    Destination.find().select('_id slug district region subRegion').lean(),
    Resort.find().select('_id slug sourceId listingStatus hiddenByAdmin hiddenReason isActive imageTier').lean(),
  ]);

  const destBySlug = new Map(destinations.map((d) => [d.slug, d]));
  const existingBySourceId = new Map();
  const usedSlugs = new Set();
  for (const r of existingResorts) {
    if (r.slug) usedSlugs.add(r.slug);
    if (r.sourceId) existingBySourceId.set(r.sourceId, r);
  }

  const operations = [];
  let skippedPartnered = 0;

  // Build verified reference pool (official published tariffs only) for 50 km median estimation
  const verifiedSeedReference = rawStays
    .filter((item) => Number.isFinite(Number(item.startingPricePerNight)) && Number(item.startingPricePerNight) > 0)
    .map((item) => ({
      propertyType: (OSM_TYPE_MAP[item.type] || { propertyType: 'Hotel' }).propertyType,
      latitude: item.latitude,
      longitude: item.longitude,
      startingPricePerNight: Number(item.startingPricePerNight),
    }));

  for (const item of rawStays) {
    const existing = existingBySourceId.get(item.sourceId);
    if (existing && existing.listingStatus === 'partnered') {
      // Never overwrite claimed/partnered stays, owner, verified price, or rooms
      skippedPartnered += 1;
      continue;
    }

    const dest = destBySlug.get(item.nearestDestination?.slug);
    const typeInfo = OSM_TYPE_MAP[item.type] || { propertyType: 'Hotel', stayGroup: 'Hotels' };
    const districtName = dest?.district || item.nearestDestination?.district || 'Bengaluru Urban';
    const subRegionName =
      dest?.subRegion || item.subRegion || item.nearestDestination?.subRegion || item.nearestDestination?.region || '';

    let slug = existing?.slug;
    if (!slug) {
      const baseSlug = `${slugifyStay(item.name)}-${slugifyStay(
        item.nearestDestination?.district || 'karnataka'
      )}`;
      slug = baseSlug;
      if (usedSlugs.has(slug)) {
        const suffix = String(item.osmId || Date.now()).replace(/[^a-zA-Z0-9]/g, '').slice(-6);
        slug = `${baseSlug}-${suffix}`;
      }
      let counter = 2;
      while (usedSlugs.has(slug)) {
        slug = `${baseSlug}-${counter}`;
        counter += 1;
      }
      usedSlugs.add(slug);
    }

    const parsedPrice =
      Number.isFinite(Number(item.startingPricePerNight)) && Number(item.startingPricePerNight) > 0
        ? Number(item.startingPricePerNight)
        : null;
    const isVerifiedPrice = parsedPrice !== null;
    const estimateInfo = isVerifiedPrice
      ? {
          priceSource: 'verified',
          estimated: false,
          priceMin: null,
          priceMax: null,
          priceBasis: '',
        }
      : computeStayPriceEstimate(
          {
            propertyType: typeInfo.propertyType,
            latitude: item.latitude,
            longitude: item.longitude,
          },
          verifiedSeedReference
        );
    const derivedBudgetLevel = parsedPrice
      ? parsedPrice <= 2000
        ? 'budget'
        : parsedPrice <= 5000
        ? 'mid-range'
        : 'luxury'
      : null;
    const isExistingOwnerPhotos = existing && existing.imageTier === 'owner';
    const isRealPhoto = !isExistingOwnerPhotos && item.imageTier === 'real' && Boolean(item.imageUrl);
    const repUrl =
      !isExistingOwnerPhotos && !isRealPhoto
        ? getRepresentativeImageForStay({
            sourceId: item.sourceId,
            slug,
            name: item.name,
            propertyType: typeInfo.propertyType,
          })
        : '';

    const resolvedImageTier = isRealPhoto ? 'real' : repUrl ? 'stock' : 'none';
    const resolvedImageUrl = isRealPhoto ? item.imageUrl : repUrl;
    const stayImages = isRealPhoto
      ? [
          {
            url: item.imageUrl,
            alt: `${item.name} — ${typeInfo.propertyType}`,
            credit: item.imageCredit || '',
            license: item.imageLicense || '',
            sourceUrl: item.imageSourceUrl || '',
          },
        ]
      : repUrl
      ? [
          {
            url: repUrl,
            alt: `${item.name} — ${typeInfo.propertyType} (representative image)`,
          },
        ]
      : [];

    const blockEntry = hiddenBySourceId.get(String(item.sourceId));
    const preserveAdminHidden = Boolean(existing && existing.hiddenByAdmin === true);

    const doc = {
      name: item.name,
      slug,
      destination: dest?._id || undefined,
      district: districtName,
      region: getMainRegionForDistrict(districtName),
      subRegion: subRegionName,
      address: item.address || '',
      latitude: item.latitude,
      longitude: item.longitude,
      shortDescription: '',
      description: '',
      propertyType: typeInfo.propertyType,
      stayGroup: typeInfo.stayGroup,
      listingStatus: 'listed',
      bookable: false,
      isSampleListing: false,
      sampleLabel: '',
      budgetLevel: derivedBudgetLevel,
      startingPricePerNight: parsedPrice,
      priceSource: estimateInfo.priceSource,
      estimated: estimateInfo.estimated,
      priceMin: estimateInfo.priceMin,
      priceMax: estimateInfo.priceMax,
      priceBasis: estimateInfo.priceBasis,
      priceCheckedAt: isVerifiedPrice ? (item.lastVerified ? new Date(item.lastVerified) : new Date()) : null,
      priceSourceUrl: isVerifiedPrice ? item.priceSourceUrl || item.verifiedUrl || item.website || '' : '',
      priceSourceNote: isVerifiedPrice ? item.priceSourceNote || '' : '',
      amenities: [],
      contactPhone: item.phone || '',
      contactEmail: '',
      website: item.website || '',
      verifiedUrl: item.verifiedUrl || '',
      source: item.source || 'OpenStreetMap',
      sourceId: item.sourceId,
      osmId: String(item.osmId || ''),
      osmType: item.osmType || '',
      lastVerified: item.lastVerified ? new Date(item.lastVerified) : new Date(),
      checkInTime: '',
      checkOutTime: '',
      supportsPayAtProperty: false,
      approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
      isFeatured: false,
      averageRating: null,
      reviewCount: 0,
    };

    if (!isExistingOwnerPhotos) {
      doc.images = stayImages;
      doc.imageTier = resolvedImageTier;
      doc.imageUrl = resolvedImageUrl;
      doc.imageCredit = isRealPhoto ? item.imageCredit || '' : '';
      doc.imageLicense = isRealPhoto ? item.imageLicense || '' : '';
      doc.imageSourceUrl = isRealPhoto ? item.imageSourceUrl || '' : '';
    }

    // Never unhide a stay that was hidden by admin or is on the persistent blocklist
    if (blockEntry) {
      doc.hiddenByAdmin = true;
      doc.hiddenReason = blockEntry.reason || 'Not a public stay';
      doc.isActive = false;
    } else if (!preserveAdminHidden) {
      doc.isActive = true;
    }

    operations.push({
      updateOne: {
        filter: { sourceId: item.sourceId },
        update: {
          $set: doc,
          $setOnInsert: { owner: null, claimRequest: { status: 'none' } },
        },
        upsert: true,
      },
    });
  }

  if (operations.length > 0) {
    await Resort.bulkWrite(operations, { ordered: false });
  }

  const activeTotal = await Resort.countDocuments({ isActive: true, isSampleListing: { $ne: true } });
  console.log(
    `[Seed] Upserted ${operations.length} real OpenStreetMap stays (preserved ${skippedPartnered} partnered stay(s); active real stays in DB: ${activeTotal}).`
  );
};

const seedPublicContent = async () => {
  for (const pkg of PACKAGES_SEED) {
    await Package.updateOne({ slug: pkg.slug }, { $set: pkg }, { upsert: true });
  }
  for (const blog of BLOGS_SEED) {
    await Blog.updateOne({ slug: blog.slug }, { $set: blog }, { upsert: true });
  }
  for (const fest of FESTIVALS_SEED) {
    await Festival.updateOne({ slug: fest.slug }, { $set: fest }, { upsert: true });
  }
  console.log(
    `[Seed] Upserted ${PACKAGES_SEED.length} packages, ${BLOGS_SEED.length} blogs, ${FESTIVALS_SEED.length} festivals.`
  );
};

const runSeed = async () => {
  try {
    await connectDB();
    await seedDestinations();
    await seedDemoUsersAndResorts();
    await seedRealStays();
    await seedPublicContent();
    console.log('[Seed] Completed successfully.');
    await mongoose.connection.close();
    process.exit(0);
  } catch (error) {
    console.error('[Seed] Failed:', error.message);
    process.exit(1);
  }
};

if (require.main === module) {
  runSeed();
}

module.exports = {
  loadAllDestinationBatches,
  seedDestinations,
  seedDemoUsersAndResorts,
  seedRealStays,
  seedPublicContent,
};
