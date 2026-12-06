// ==============================================================================
// Duplicate Image URL Audit Script
// Scans all Destinations, Resorts, and Packages and lists every image URL
// shared by more than one item.
// Run: node scripts/checkDuplicateImages.js
// ==============================================================================
const fs = require('fs');
const path = require('path');
const RESORTS_SEED = require('../data/resorts.seed');
const { PACKAGES_SEED } = require('../data/content.seed');

const BATCH_FILES = [
  'destinations-north-karnataka.json',
  'destinations-old-mysore.json',
  'destinations-malnad.json',
  'destinations-coastal.json',
  'destinations-bengaluru.json',
  'destinations-offbeat.json',
];

const urlMap = new Map();

const record = (url, label) => {
  if (!url) return;
  if (!urlMap.has(url)) urlMap.set(url, []);
  urlMap.get(url).push(label);
};

for (const file of BATCH_FILES) {
  const filePath = path.join(__dirname, '../data', file);
  if (!fs.existsSync(filePath)) continue;
  const items = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  for (const item of items) {
    record(item.image, `Destination: ${item.name} (${item.slug})`);
  }
}

for (const r of RESORTS_SEED) {
  record(r.images?.[0]?.url, `Resort: ${r.name} (${r.slug})`);
}

for (const p of PACKAGES_SEED) {
  record(p.image, `Package: ${p.title} (${p.slug})`);
}

const duplicates = Array.from(urlMap.entries()).filter(([, items]) => items.length > 1);

console.log(`Total distinct image URLs checked: ${urlMap.size}`);
console.log(`Shared image URLs found: ${duplicates.length}\n`);

for (const [url, items] of duplicates) {
  console.log(`URL: ${url}`);
  console.log(`Shared by (${items.length}): ${items.join(', ')}\n`);
}
