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
const { ROLES, OWNER_APPROVAL_STATUS, RESORT_APPROVAL_STATUS } = require('../config/constants');
const RESORTS_SEED = require('./resorts.seed');
const { PACKAGES_SEED, BLOGS_SEED, FESTIVALS_SEED } = require('./content.seed');
const env = require('../config/env');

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

  let resortCount = 0;
  let roomCount = 0;

  for (const item of RESORTS_SEED) {
    const dest = await Destination.findOne({ slug: item.destinationSlug }).select('_id');
    const prices = item.rooms.map((r) => r.pricePerNight);
    const startingPricePerNight = Math.min(...prices);

    let resort = await Resort.findOne({ slug: item.slug });
    if (!resort) {
      resort = await Resort.create({
        owner: stayOwner._id,
        name: item.name,
        slug: item.slug,
        destination: dest?._id,
        district: item.district,
        region: item.region,
        address: item.address,
        latitude: item.latitude,
        longitude: item.longitude,
        propertyType: item.propertyType,
        stayGroup: item.stayGroup || 'Resorts',
        isSampleListing: Boolean(item.isSampleListing),
        sampleLabel: item.sampleLabel || '',
        budgetLevel: item.budgetLevel,
        shortDescription: item.shortDescription,
        description: item.description,
        amenities: item.amenities,
        images: item.images,
        contactPhone: item.contactPhone,
        contactEmail: item.contactEmail,
        supportsPayAtProperty: item.supportsPayAtProperty,
        isFeatured: item.isFeatured,
        averageRating: item.averageRating,
        reviewCount: item.reviewCount,
        startingPricePerNight,
        approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
        approvedBy: admin._id,
        approvedAt: new Date(),
      });
    } else {
      const currentOwner = resort.owner
        ? await User.findById(resort.owner).select('role ownerProfile.approvalStatus').lean()
        : null;
      const hasValidOwner = Boolean(
        currentOwner &&
          currentOwner.role === ROLES.RESORT_OWNER &&
          currentOwner.ownerProfile?.approvalStatus === OWNER_APPROVAL_STATUS.APPROVED
      );
      if (!hasValidOwner) {
        resort.owner = stayOwner._id;
        await Booking.updateMany({ resort: resort._id }, { $set: { owner: stayOwner._id } });
      }
      resort.destination = dest?._id || resort.destination;
      resort.images = item.images;
      resort.stayGroup = item.stayGroup || resort.stayGroup;
      resort.isSampleListing = Boolean(item.isSampleListing);
      resort.sampleLabel = item.sampleLabel || '';
      await resort.save();
    }
    resortCount += 1;

    for (const roomItem of item.rooms) {
      await Room.updateOne(
        { resort: resort._id, name: roomItem.name },
        {
          $setOnInsert: {
            resort: resort._id,
            ...roomItem,
            images: item.images.map((i) => i.url),
          },
        },
        { upsert: true }
      );
      roomCount += 1;
    }
  }

  console.log(
    `[Seed] Upserted ${resortCount} stays and ${roomCount} room types linked to approved owner (${stayOwner.email}).`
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
  seedPublicContent,
};
