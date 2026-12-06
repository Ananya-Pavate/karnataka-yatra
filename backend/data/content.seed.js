// ==============================================================================
// Tour Packages, Blogs & Festival Calendar Seed Data
// ==============================================================================

const PACKAGES_SEED = [
  {
    title: '3 Days in Hampi & Anegundi Heritage Trail',
    slug: '3-days-in-hampi',
    region: 'North Karnataka',
    durationDays: 3,
    durationNights: 2,
    budgetLevel: 'mid-range',
    pricePerPersonInr: 11500,
    highlights: ['Virupaksha & Vittala Temple', 'Tungabhadra Coracle Ride', 'Anjanadri Sunset', 'Daroji Bear Sanctuary'],
    inclusions: ['2 Nights Heritage Resort Stay', 'Breakfast & Dinner', 'Guided ASI Monument Walk', 'Bicycle Rental'],
    image: '/images/packages/3-days-in-hampi.jpg',
    summary: 'Explore the UNESCO granite wonderland of Vijayanagara across sacred riverbanks, royal enclosures, and Anegundi village.',
    isFeatured: true,
    itinerary: [
      { day: 1, title: 'Sacred Center & Hemakuta Sunset', activities: ['Arrive at Hosapete & check in', 'Virupaksha Temple & Hampi Bazaar walk', 'Sunset atop Hemakuta Hill'] },
      { day: 2, title: 'Royal Enclosure & Vittala Stone Chariot', activities: ['Vittala Temple musical pillars', 'Lotus Mahal & Elephant Stables', 'Coracle crossing to Anegundi & Anjanadri'] },
      { day: 3, title: 'Sanapur Lake & Daroji Sloth Bears', activities: ['Morning boulder trail around Sanapur', 'Afternoon wildlife watch at Daroji Bear Sanctuary', 'Departure'] }
    ]
  },
  {
    title: 'Coorg Misty Coffee & Waterfall Weekend',
    slug: 'coorg-weekend',
    region: 'Malnad',
    durationDays: 3,
    durationNights: 2,
    budgetLevel: 'mid-range',
    pricePerPersonInr: 12900,
    highlights: ['Coffee Plantation Walk', 'Abbey Falls', 'Dubare Elephant Camp', 'Raja’s Seat Sunset'],
    inclusions: ['2 Nights Coffee Estate Stay', 'Kodava Breakfasts', 'Estate Spice Tour', 'Private Transfers from Mysuru'],
    image: '/images/packages/coorg-weekend.jpg',
    summary: 'Unwind amidst aromatic Arabica plantations, misty Western Ghats ridges, and roaring waterfalls in Kodagu.',
    isFeatured: true,
    itinerary: [
      { day: 1, title: 'Bylakuppe & Dubare Riverbanks', activities: ['Visit Namdroling Golden Temple', 'Afternoon by the Kaveri at Dubare', 'Evening bonfire at estate'] },
      { day: 2, title: 'Abbey Falls, Mandalpatti & Raja’s Seat', activities: ['Morning jeep ride to Mandalpatti', 'Abbey Falls spice walk', 'Madikeri Fort & Raja’s Seat sunset'] },
      { day: 3, title: 'Talacauvery & Estate Coffee Tasting', activities: ['Sacred Kaveri origin at Talacauvery', 'Fresh roasted estate coffee tasting', 'Departure'] }
    ]
  },
  {
    title: 'Coastal Karnataka Temple & Beach Odyssey',
    slug: 'coastal-temple-beach-trail',
    region: 'Coastal',
    durationDays: 4,
    durationNights: 3,
    budgetLevel: 'mid-range',
    pricePerPersonInr: 15800,
    highlights: ['Udupi Sri Krishna Matha', 'St. Mary’s Island Basalt Pillars', 'Maravanthe Drive', 'Gokarna Om Beach'],
    inclusions: ['3 Nights Coastal Stays', 'Malpe Ferry Tickets', 'Udupi & Karavali Meals', 'Coastal Highway SUV'],
    image: '/images/packages/coastal-temple-beach-trail.jpg',
    summary: 'Journey along NH-66 from Udupi’s sacred mathas and Malpe islands to Murudeshwar’s cliffside Shiva and Gokarna.',
    isFeatured: true,
    itinerary: [
      { day: 1, title: 'Udupi & Kapu Lighthouse', activities: ['Darshan at Udupi Sri Krishna Matha', 'Evening sunset climb at Kapu Lighthouse'] },
      { day: 2, title: 'St. Mary’s Island & Maravanthe', activities: ['Morning boat to St. Mary’s Island', 'Scenic NH-66 drive past Maravanthe backwaters'] },
      { day: 3, title: 'Murudeshwar & Honnavar Mangroves', activities: ['Murudeshwar Gopura ocean view', 'Sharavathi mangrove boardwalk in Honnavar'] },
      { day: 4, title: 'Gokarna Beaches & Cliff Trek', activities: ['Mahabaleshwara Temple visit', 'Kudle to Om Beach cliff trail'] }
    ]
  },
  {
    title: 'Mysuru Royal Palaces & Bandipur Safari',
    slug: 'mysuru-bandipur-royal-safari',
    region: 'Old Mysore',
    durationDays: 3,
    durationNights: 2,
    budgetLevel: 'luxury',
    pricePerPersonInr: 18500,
    highlights: ['Amba Vilas Mysore Palace', 'Somanathapura Hoysala Art', 'Bandipur Jeep Safari', 'Chamundi Hills'],
    inclusions: ['1 Night Mysuru Heritage Stay + 1 Night Bandipur Lodge', '2 Jungle Safaris', 'All Meals at Bandipur'],
    image: '/images/packages/mysuru-bandipur-royal-safari.jpg',
    summary: 'Combine Old Mysore’s regal palace heritage and Hoysala temple carvings with thrilling tiger-country safaris.',
    isFeatured: true,
    itinerary: [
      { day: 1, title: 'Mysuru Palaces & Devaraja Market', activities: ['Guided Mysore Palace tour', 'Chamundi Hills & Nandi', 'Evening Palace illumination'] },
      { day: 2, title: 'Srirangapatna to Bandipur Forests', activities: ['Morning stop at Ranganathittu Bird Sanctuary', 'Drive to Bandipur & evening safari'] },
      { day: 3, title: 'Dawn Safari & Departure', activities: ['Sunrise jeep safari through Nilgiri Biosphere', 'Return via Gundlupet flower fields'] }
    ]
  }
];

const BLOGS_SEED = [
  {
    title: 'Tracing Vijayanagara Stone Chariots & Coracles in Hampi',
    slug: 'tracing-stone-chariots-hampi',
    authorName: 'Meera Deshpande',
    region: 'North Karnataka',
    tags: ['Hampi', 'UNESCO', 'Architecture'],
    excerpt: 'Why waking up at 5:30 AM on Matanga Hill reveals a golden stone empire frozen across granite boulders.',
    content: 'As first light spills over the Tungabhadra river, the monolithic boulders of Hampi glow warm copper. From the haunting acoustics of Vittala Temple’s musical pillars to a circular bamboo coracle ride across to Anegundi, Hampi rewards travelers who slow down and cycle its ancient bazaar roads.',
    coverImage: '/images/blogs/tracing-stone-chariots-hampi.jpg',
    readTimeMinutes: 6
  },
  {
    title: 'Monsoon Magic in the Western Ghats: Agumbe to Jog Falls',
    slug: 'monsoon-magic-agumbe-jog-falls',
    region: 'Malnad',
    authorName: 'Karthik Shetty',
    tags: ['Monsoon', 'Waterfalls', 'Malnad'],
    excerpt: 'When rain clouds wrap the Sahyadris, Malnad transforms into an emerald sanctuary of roaring cascades and hot filter coffee.',
    content: 'Between July and October, Karnataka’s Malnad belt comes alive. Stand at Agumbe’s misty ghats watching rainforest streams swell, dine on hot Akki Rotti and Kashaya, and witness the Sharavathi plunge 253 meters at Jog Falls.',
    coverImage: '/images/blogs/monsoon-magic-agumbe-jog-falls.jpg',
    readTimeMinutes: 5
  },
  {
    title: 'A Foodie’s Coastal Trail: Udupi Dosas to Karwar Fish Thalis',
    slug: 'coastal-karnataka-foodie-trail',
    authorName: 'Shruti Kamath',
    region: 'Coastal',
    tags: ['Food', 'Beaches', 'Udupi', 'Karwar'],
    excerpt: 'Explore Karnataka’s 320-km Arabian Sea coastline one Neer Dosa, Mangalore Bun, and Kokum Solkadhi at a time.',
    content: 'Coastal Karnataka is a paradise where temple culinary heritage meets vibrant Karavali seafood. Start in Udupi with crisp masala dosas and Gadbad ice cream, stop by Kundapura, and finish at Karwar’s Kali estuary with fresh tisryo clams and solkadhi.',
    coverImage: '/images/blogs/coastal-karnataka-foodie-trail.jpg',
    readTimeMinutes: 7
  },
  {
    title: 'Hoysala Masterpieces: Deciphering Star-Shaped Temples of Belur & Halebidu',
    slug: 'hoysala-masterpieces-belur-halebidu',
    authorName: 'Prof. Arvind Murthy',
    region: 'Old Mysore',
    tags: ['Hoysala', 'Heritage', 'UNESCO'],
    excerpt: 'How 12th-century artisans carved soft chloritic schist into swirling bracelets, celestial dancers, and epic friezes.',
    content: 'Unlike granite monuments, Hoysala temples at Belur, Halebidu, and Somanathapura were sculpted in fine soapstone that hardened over centuries. Look closely at the Madanika brackets and lathe-turned pillars to spot miniature signatures left by master sculptors.',
    coverImage: '/images/blogs/hoysala-masterpieces-belur-halebidu.jpg',
    readTimeMinutes: 6
  }
];

const FESTIVALS_SEED = [
  {
    name: 'Mysuru Dasara (Nada Habba)',
    name_kn: 'ಮೈಸೂರು ದಸರಾ',
    slug: 'mysuru-dasara',
    cityOrDistrict: 'Mysuru',
    region: 'Old Mysore',
    month: 'October',
    monthOrder: 10,
    typicalDates: 'Ashwayuja Shukla Paksha (9–10 days in Sept/Oct)',
    description: 'Karnataka’s state festival featuring 100,000 golden bulbs illuminating Mysore Palace, classical music concerts, wrestling, and the grand Vijayadashami Jumboo Savari procession.',
    highlights: ['Palace Illumination', 'Jumboo Savari Elephant Procession', 'Torchlight Parade at Bannimantap'],
    image: '/images/festivals/mysuru-dasara.jpg'
  },
  {
    name: 'Hampi Utsav (Vijaya Utsav)',
    name_kn: 'ಹಂಪಿ ಉತ್ಸವ',
    slug: 'hampi-utsav',
    cityOrDistrict: 'Vijayanagara (Hampi)',
    region: 'North Karnataka',
    month: 'November',
    monthOrder: 11,
    typicalDates: '3 Days in November / January',
    description: 'Cultural extravaganza amidst floodlit Vijayanagara stone monuments showcasing folk dances, classical music, puppetry, and granite heritage walks.',
    highlights: ['Floodlit Vittala & Virupaksha Stages', 'Janapada Folk Procession', 'Sound & Light Show'],
    image: '/images/festivals/hampi-utsav.jpg'
  },
  {
    name: 'Bengaluru Karaga',
    name_kn: 'ಬೆಂಗಳೂರು ಕರಗ',
    slug: 'bengaluru-karaga',
    cityOrDistrict: 'Bengaluru Urban',
    region: 'Bengaluru region',
    month: 'April',
    monthOrder: 4,
    typicalDates: 'Chaitra Purnima (March/April)',
    description: 'Centuries-old midnight floral procession starting from Dharmaraya Swamy Temple in Old Bengaluru, honoring Draupadi and the Thigala community heritage.',
    highlights: ['All-night Floral Karaga Procession', 'Dharmaraya Swamy Temple Rituals', 'Old Pete Heritage Walk'],
    image: '/images/festivals/bengaluru-karaga.jpg'
  },
  {
    name: 'Kadalekai Parishe (Groundnut Fair)',
    name_kn: 'ಕಡಲೆಕಾಯಿ ಪರಿಷೆ',
    slug: 'kadalekai-parishe',
    cityOrDistrict: 'Basavanagudi, Bengaluru',
    region: 'Bengaluru region',
    month: 'November',
    monthOrder: 11,
    typicalDates: 'Last Monday of Kartika Masa (Nov/Dec)',
    description: 'Joyful 500-year-old harvest fair along Bull Temple Road celebrating farmers offering their first groundnut harvest to Doddabasavanna (Big Bull).',
    highlights: ['Mountain of Fresh Groundnuts', 'Bull Temple Darshan', 'Traditional Toy & Craft Stalls'],
    image: '/images/festivals/kadalekai-parishe.jpg'
  },
  {
    name: 'Kambala Buffalo Race',
    name_kn: 'ಕಂಬಳ',
    slug: 'kambala-coastal',
    cityOrDistrict: 'Dakshina Kannada & Udupi',
    region: 'Coastal',
    month: 'December',
    monthOrder: 12,
    typicalDates: 'November to March weekends',
    description: 'Traditional Tuluva harvest-season slush-track buffalo sprint celebrated across coastal paddy fields with folk music and vibrant village fairs.',
    highlights: ['Slush-Track Sprint Races', 'Tuluva Folk Drums', 'Coastal Harvest Feast'],
    image: '/images/festivals/kambala-coastal.jpg'
  },
  {
    name: 'Pattadakal Dance Festival (Chalukya Utsav)',
    name_kn: 'ಪಟ್ಟದಕಲ್ಲು ಚಾಲುಕ್ಯ ಉತ್ಸವ',
    slug: 'pattadakal-dance-festival',
    cityOrDistrict: 'Bagalkot (Pattadakal)',
    region: 'North Karnataka',
    month: 'January',
    monthOrder: 1,
    typicalDates: 'Mid-January',
    description: 'Classical Bharatanatyam, Kuchipudi, and Odissi recitals performed against the UNESCO sandstone backdrop of Virupaksha Temple.',
    highlights: ['Classical Dance Under the Stars', 'Sandstone Craft Fair', 'Badami-Aihole Circuit'],
    image: '/images/festivals/pattadakal-dance-festival.jpg'
  },
  {
    name: 'Tula Sankramana (Cauvery Festival)',
    name_kn: 'ತುಲಾ ಸಂಕ್ರಮಣ',
    slug: 'tula-sankramana-talacauvery',
    cityOrDistrict: 'Kodagu (Talacauvery)',
    region: 'Malnad',
    month: 'October',
    monthOrder: 10,
    typicalDates: 'Mid-October',
    description: 'Auspicious moment when the sacred Teertha spring surges at Talacauvery in Kodagu, drawing pilgrims dressed in traditional Kodava attire.',
    highlights: ['Sacred Spring Surge', 'Bhagamandala Triveni Sangama', 'Kodava Cultural Traditions'],
    image: '/images/festivals/tula-sankramana-talacauvery.jpg'
  }
];

module.exports = {
  PACKAGES_SEED,
  BLOGS_SEED,
  FESTIVALS_SEED,
};
