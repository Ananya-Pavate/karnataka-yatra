// ==============================================================================
// Four-Tier Stay Image Resolver (Frontend)
// Priority: owner > real (Wikimedia Commons) > stock (Representative) > none
// ==============================================================================

const TYPE_IMAGE_COUNTS = {
  resort: 8,
  hotel: 8,
  homestay: 8,
  'guest-house': 8,
  hostel: 8,
  camp: 8,
  heritage: 8,
  'government-bungalow': 8,
};

export function mapPropertyTypeToFolder(propertyType = '') {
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

export function hashStayKey(key = '') {
  const str = String(key || 'stay');
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

export function getRepresentativeImageUrl(stay) {
  const folder = mapPropertyTypeToFolder(stay?.propertyType || stay?.type);
  const count = TYPE_IMAGE_COUNTS[folder] || 8;
  const key = stay?._id || stay?.sourceId || stay?.slug || stay?.name || 'stay';
  const idx = (hashStayKey(key) % count) + 1;
  return `/images/stays/${folder}/${folder}-${idx}.jpg`;
}

/**
 * Resolves the best available tier for a stay:
 *   1. owner  -> Owner/admin uploaded photos (replaces all other tiers)
 *   2. real   -> Open-licensed Wikimedia Commons photo with author & license credit
 *   3. stock  -> Licensed local representative image, clearly labelled "Representative image"
 *   4. none   -> Fallback gradient card with stay name
 */
export function resolveStayImagery(stay) {
  const alt = `${stay?.name || 'Karnataka Stay'} — ${stay?.propertyType || 'Stay'}`;
  const rawImages = Array.isArray(stay?.images) ? stay.images.filter((img) => img && img.url) : [];

  if (stay?.imageTier === 'owner' && (rawImages.length > 0 || stay?.imageUrl)) {
    const gallery =
      rawImages.length > 0
        ? rawImages.map((img, i) => ({ ...img, alt: img.alt || `${alt} (photo ${i + 1})` }))
        : [{ url: stay.imageUrl, alt }];
    return {
      tier: 'owner',
      primaryUrl: gallery[0].url,
      gallery,
      alt,
      credit: '',
      license: '',
      sourceUrl: '',
      isRepresentative: false,
    };
  }

  if (stay?.imageTier === 'real' && (stay?.imageUrl || rawImages.length > 0)) {
    const primaryUrl = stay.imageUrl || rawImages[0].url;
    const gallery =
      rawImages.length > 0
        ? rawImages
        : [
            {
              url: primaryUrl,
              alt,
              credit: stay.imageCredit || '',
              license: stay.imageLicense || '',
              sourceUrl: stay.imageSourceUrl || '',
            },
          ];
    return {
      tier: 'real',
      primaryUrl,
      gallery,
      alt,
      credit: stay.imageCredit || gallery[0]?.credit || '',
      license: stay.imageLicense || gallery[0]?.license || '',
      sourceUrl: stay.imageSourceUrl || gallery[0]?.sourceUrl || '',
      isRepresentative: false,
    };
  }

  const stockUrl =
    (stay?.imageTier === 'stock' && stay?.imageUrl && stay.imageUrl.startsWith('/images/stays/')
      ? stay.imageUrl
      : '') ||
    (rawImages[0]?.url && rawImages[0].url.startsWith('/images/stays/') ? rawImages[0].url : '') ||
    getRepresentativeImageUrl(stay);

  if (stockUrl) {
    return {
      tier: 'stock',
      primaryUrl: stockUrl,
      gallery: [{ url: stockUrl, alt: `${alt} (representative image)` }],
      alt,
      credit: '',
      license: '',
      sourceUrl: '',
      isRepresentative: true,
    };
  }

  return {
    tier: 'none',
    primaryUrl: '',
    gallery: [],
    alt,
    credit: '',
    license: '',
    sourceUrl: '',
    isRepresentative: false,
  };
}
