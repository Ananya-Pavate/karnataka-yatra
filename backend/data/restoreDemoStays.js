// ==============================================================================
// Restore Up to 10 Archived Sample Stays as Generic Bookable Demo Listings
// Safely updates only the selected 10 sample slugs in place (or creates them if
// missing), preserves existing Room and Booking records, renames them to generic
// "Demo ..." titles, links them to the approved resort_owner account, and keeps
// all other sample stays archived (isActive: false). Never deletes any records.
// ==============================================================================
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const Destination = require('../models/Destination');
const User = require('../models/User');
const Resort = require('../models/Resort');
const Room = require('../models/Room');
const {
  ROLES,
  OWNER_APPROVAL_STATUS,
  RESORT_APPROVAL_STATUS,
  getMainRegionForDistrict,
} = require('../config/constants');
const RESORTS_SEED = require('./resorts.seed');

const DEMO_RESTORE_CONFIG = [
  { slug: 'vijayanagara-heritage-stone-resort', name: 'Demo Heritage Stone Resort' },
  { slug: 'wadiyar-courtyard-palace-stay', name: 'Demo Courtyard Palace Stay' },
  { slug: 'kodagu-mist-coffee-estate-lodge', name: 'Demo Coffee Estate Lodge' },
  { slug: 'mullayanagiri-cloudline-retreat', name: 'Demo Hilltop Eco Retreat' },
  { slug: 'gokarna-om-cliffside-sanctuary', name: 'Demo Coastal Cliffside Resort' },
  { slug: 'malpe-shores-backwater-haven', name: 'Demo Coastal Backwater Homestay' },
  { slug: 'bandipur-wilderness-safari-camp', name: 'Demo Wilderness Safari Camp' },
  { slug: 'agastya-lake-homestay', name: 'Demo Heritage Homestay' },
  { slug: 'kali-river-rapids-resort', name: 'Demo River Rapids Eco Lodge' },
  { slug: 'cubbon-garden-hotel', name: 'Demo City Boutique Hotel' },
];

const DEMO_RESTORE_SLUGS = DEMO_RESTORE_CONFIG.map((item) => item.slug);
const DEMO_LABEL = 'Demo listing - sample data';

const resolveDemoOwner = async (explicitOwner) => {
  if (explicitOwner?._id) return explicitOwner;

  const approvedOwner = await User.findOne({
    role: ROLES.RESORT_OWNER,
    'ownerProfile.approvalStatus': OWNER_APPROVAL_STATUS.APPROVED,
    isActive: true,
  })
    .sort({ createdAt: 1 })
    .lean();

  if (approvedOwner) return approvedOwner;

  const fallbackOwner = await User.findOne({
    role: ROLES.RESORT_OWNER,
    isActive: true,
  })
    .sort({ createdAt: 1 })
    .lean();

  if (!fallbackOwner) {
    throw new Error(
      'Cannot restore demo stays: no resort_owner account found. Create or seed a resort owner first.'
    );
  }
  return fallbackOwner;
};

const restoreDemoSampleStays = async ({ ownerUser } = {}) => {
  const owner = await resolveDemoOwner(ownerUser);

  // Keep every non-demo sample stay archived (never delete)
  const archivedOthers = await Resort.updateMany(
    { isSampleListing: true, slug: { $nin: DEMO_RESTORE_SLUGS }, isActive: true },
    { $set: { isActive: false, bookable: false, sampleLabel: 'Archived sample listing' } }
  );

  const [destinations, existingSampleResorts] = await Promise.all([
    Destination.find().select('_id slug district region subRegion').lean(),
    Resort.find({ slug: { $in: DEMO_RESTORE_SLUGS } }),
  ]);

  const destBySlug = new Map(destinations.map((d) => [d.slug, d]));
  const existingBySlug = new Map(existingSampleResorts.map((r) => [r.slug, r]));
  const seedBySlug = new Map(RESORTS_SEED.map((s) => [s.slug, s]));

  let restoredCount = 0;
  let createdCount = 0;

  for (const { slug, name } of DEMO_RESTORE_CONFIG) {
    const seedItem = seedBySlug.get(slug);
    const dest = seedItem?.destinationSlug ? destBySlug.get(seedItem.destinationSlug) : null;
    const existing = existingBySlug.get(slug);

    if (existing) {
      existing.name = name;
      existing.region = getMainRegionForDistrict(existing.district || dest?.district);
      existing.subRegion = existing.subRegion || dest?.subRegion || seedItem?.subRegion || '';
      existing.isActive = true;
      existing.bookable = true;
      existing.listingStatus = 'partnered';
      existing.approvalStatus = RESORT_APPROVAL_STATUS.APPROVED;
      existing.isSampleListing = true;
      existing.sampleLabel = DEMO_LABEL;
      existing.owner = owner._id;
      if (!existing.destination && dest?._id) {
        existing.destination = dest._id;
      }
      if (Array.isArray(existing.images) && existing.images.length > 0) {
        existing.images[0].alt = `${name} (${existing.propertyType}) in ${existing.district}, Karnataka`;
      }

      const existingRooms = await Room.find({ resort: existing._id, isActive: true })
        .select('pricePerNight')
        .lean();

      if (existingRooms.length > 0) {
        existing.startingPricePerNight = Math.min(...existingRooms.map((r) => r.pricePerNight));
      } else if (seedItem?.rooms?.length) {
        const createdRooms = await Room.insertMany(
          seedItem.rooms.map((rm) => ({ ...rm, resort: existing._id, isActive: true }))
        );
        existing.startingPricePerNight = Math.min(...createdRooms.map((r) => r.pricePerNight));
      }

      await existing.save();
      restoredCount += 1;
    } else if (seedItem) {
      const { rooms: seedRooms = [], destinationSlug: _ds, ...resortFields } = seedItem;
      const startingPrice = seedRooms.length
        ? Math.min(...seedRooms.map((r) => r.pricePerNight))
        : 2500;

      const created = await Resort.create({
        ...resortFields,
        name,
        owner: owner._id,
        destination: dest?._id || undefined,
        district: dest?.district || resortFields.district,
        region: getMainRegionForDistrict(dest?.district || resortFields.district),
        subRegion: dest?.subRegion || resortFields.subRegion || '',
        listingStatus: 'partnered',
        bookable: true,
        isSampleListing: true,
        sampleLabel: DEMO_LABEL,
        approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
        isActive: true,
        startingPricePerNight: startingPrice,
        images: (resortFields.images || []).map((img) => ({
          ...img,
          alt: `${name} (${resortFields.propertyType}) in ${resortFields.district}, Karnataka`,
        })),
      });

      if (seedRooms.length > 0) {
        await Room.insertMany(seedRooms.map((rm) => ({ ...rm, resort: created._id, isActive: true })));
      }
      createdCount += 1;
    }
  }

  console.log(
    `[DemoStays] Restored ${restoredCount} archived stay(s) and created ${createdCount} missing stay(s) as "${DEMO_LABEL}" linked to owner ${owner.email}. Kept ${archivedOthers.modifiedCount || 0} other sample stay(s) archived.`
  );

  return { restoredCount, createdCount, ownerEmail: owner.email };
};

if (require.main === module) {
  (async () => {
    try {
      await connectDB();
      await restoreDemoSampleStays();
      await mongoose.connection.close();
      process.exit(0);
    } catch (err) {
      console.error('[DemoStays] Failed:', err.message);
      process.exit(1);
    }
  })();
}

module.exports = {
  DEMO_RESTORE_CONFIG,
  DEMO_RESTORE_SLUGS,
  DEMO_LABEL,
  restoreDemoSampleStays,
};
