// ==============================================================================
// Stay Image Tier Audit & Broken URL Checker
// Lists stays by imageTier (owner, real, stock, none), verifies local files and
// remote URLs load cleanly, reports tier counts for the 10 most popular
// destinations, and lists all stays with a real Wikimedia Commons photo.
// ==============================================================================
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const Resort = require('../models/Resort');
const Destination = require('../models/Destination');
const { haversineDistanceKm, hasValidCoordinates } = require('../utils/haversine');

const POPULAR_SLUGS = [
  'hampi',
  'mysore-palace',
  'madikeri-coorg',
  'gokarna',
  'jog-falls',
  'badami',
  'chikmagalur',
  'dandeli',
  'udupi',
  'dharwad',
];

async function checkRemoteUrl(url) {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 7000);
    const res = await fetch(url, {
      method: 'HEAD',
      signal: ctrl.signal,
      headers: { 'User-Agent': 'OneStateManyWorlds/1.0' },
    });
    clearTimeout(t);
    return res.ok;
  } catch {
    return false;
  }
}

(async () => {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/karnataka_yatra');
  const stays = await Resort.find({ isActive: true, hiddenByAdmin: { $ne: true }, approvalStatus: 'approved' }).lean();
  const publicRoot = path.join(__dirname, '..', '..', 'frontend', 'public');

  const counts = { owner: 0, real: 0, stock: 0, none: 0 };
  const broken = [];
  const realStays = [];
  const checkedRemote = new Map();

  for (const s of stays) {
    const tier = s.imageTier || (s.images?.[0]?.url ? 'stock' : 'none');
    counts[tier] = (counts[tier] || 0) + 1;
    const url = s.imageUrl || s.images?.[0]?.url || '';

    if (tier === 'real') {
      realStays.push({
        name: s.name,
        district: s.district,
        url,
        credit: s.imageCredit || '',
        license: s.imageLicense || '',
        sourceUrl: s.imageSourceUrl || '',
      });
    }

    if (url.startsWith('/images/')) {
      const diskPath = path.join(publicRoot, url);
      if (!fs.existsSync(diskPath)) {
        broken.push({ name: s.name, tier, url, reason: 'missing local file' });
      }
    } else if (/^https?:\/\//i.test(url)) {
      if (!checkedRemote.has(url)) {
        checkedRemote.set(url, await checkRemoteUrl(url));
      }
      if (!checkedRemote.get(url)) {
        broken.push({ name: s.name, tier, url, reason: 'remote HTTP check failed' });
      }
    }
  }

  console.log('=== STAY IMAGE TIER SUMMARY ===');
  console.log('Total visible active stays:', stays.length);
  console.log('Tier counts:', counts);
  console.log('Broken URLs found:', broken.length);
  if (broken.length > 0) console.log(broken.slice(0, 15));

  console.log('\n=== STAYS WITH REAL WIKIMEDIA COMMONS PHOTOS ===');
  for (const r of realStays) {
    console.log(`- ${r.name} (${r.district}) | ${r.license} | ${r.credit} | ${r.sourceUrl}`);
  }

  console.log('\n=== TIER COUNTS FOR 10 POPULAR DESTINATIONS (<= 25 KM) ===');
  const dests = await Destination.find().lean();
  for (const slug of POPULAR_SLUGS) {
    const dest = dests.find((d) => d.slug === slug || d.name.toLowerCase().includes(slug.replace(/-/g, ' ')));
    if (!dest || !hasValidCoordinates(dest.latitude, dest.longitude)) continue;
    const near = stays.filter(
      (s) =>
        hasValidCoordinates(s.latitude, s.longitude) &&
        haversineDistanceKm(dest.latitude, dest.longitude, s.latitude, s.longitude) <= 25
    );
    const tc = { owner: 0, real: 0, stock: 0, none: 0 };
    for (const n of near) {
      const t = n.imageTier || (n.images?.[0]?.url ? 'stock' : 'none');
      tc[t] = (tc[t] || 0) + 1;
    }
    console.log(`${dest.name}: total=${near.length} | owner=${tc.owner}, real=${tc.real}, stock=${tc.stock}, none=${tc.none}`);
  }

  await mongoose.disconnect();
})();
