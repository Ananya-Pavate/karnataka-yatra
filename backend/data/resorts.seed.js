// ==============================================================================
// Seed Sample Stays & Rooms Across All Karnataka Regions
// IMPORTANT: All entries below are sample data ("Sample listing") for testing
// and must be replaced with real owners' verified listings before launch.
// ==============================================================================

const { getMainRegionForDistrict } = require('../config/constants');

const formatSlugWords = (slug = '') =>
  String(slug)
    .split('-')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

const CORE_FLAGSHIP_STAYS = [
  {
    name: 'Vijayanagara Heritage Stone Resort',
    slug: 'vijayanagara-heritage-stone-resort',
    destinationSlug: 'hampi',
    district: 'Vijayanagara',
    region: 'North Karnataka',
    address: 'Kamalapura-Hampi Road, Near Queen’s Bath, Hosapete, Vijayanagara',
    latitude: 15.3189,
    longitude: 76.4721,
    propertyType: 'Heritage Resort',
    stayGroup: 'Resorts',
    budgetLevel: 'luxury',
    shortDescription: 'Boulder-framed stone cottages steps away from Hampi’s royal ruins with sunset courtyard dining.',
    description: 'Built using local granite inspired by Vijayanagara mandapas, featuring pool villas, guided heritage cycling tours, and North Karnataka thalis.',
    amenities: ['Swimming Pool', 'Free Wi-Fi', 'Heritage Cycling', 'Restaurant', 'Parking', 'AC'],
    contactPhone: '9845011223',
    contactEmail: 'stay@example.com',
    supportsPayAtProperty: true,
    isFeatured: true,
    averageRating: 4.8,
    reviewCount: 24,
    rooms: [
      { name: 'Krishnadevaraya Granite Cottage', roomType: 'Cottage', maxGuests: 3, totalUnits: 6, pricePerNight: 6500, taxPercent: 12, bedType: 'King Bed', sizeSqFt: 450, amenities: ['AC', 'Garden Patio', 'Breakfast Included'] },
      { name: 'Royal Mandapa Pool Villa', roomType: 'Villa', maxGuests: 4, totalUnits: 3, pricePerNight: 11200, taxPercent: 18, bedType: 'King Bed + Sofa', sizeSqFt: 720, amenities: ['Private Plunge Pool', 'AC', 'Breakfast Included'] },
    ],
  },
  {
    name: 'Wadiyar Courtyard Palace Stay',
    slug: 'wadiyar-courtyard-palace-stay',
    destinationSlug: 'mysuru',
    district: 'Mysuru',
    region: 'Old Mysore',
    address: 'Nazarbad Main Road, Near Mysore Palace, Mysuru',
    latitude: 12.3075,
    longitude: 76.6621,
    propertyType: 'Luxury Palace',
    stayGroup: 'Resorts',
    budgetLevel: 'luxury',
    shortDescription: 'Restored heritage bungalow near Amba Vilas Palace with teakwood verandas and Mysore filter coffee service.',
    description: 'Walkable from Mysore Palace and Karanji Lake, offering classical Carnatic evenings, spa therapies, and royal Old Mysore hospitality.',
    amenities: ['Spa', 'Free Wi-Fi', 'Restaurant', 'Heritage Walk', 'Valet Parking', 'AC'],
    contactPhone: '9845022334',
    contactEmail: 'reservations@example.com',
    supportsPayAtProperty: true,
    isFeatured: true,
    averageRating: 4.7,
    reviewCount: 31,
    rooms: [
      { name: 'Chamundi Heritage Deluxe', roomType: 'Deluxe', maxGuests: 2, totalUnits: 8, pricePerNight: 5200, taxPercent: 12, bedType: 'Queen Bed', sizeSqFt: 360, amenities: ['AC', 'Veranda', 'Breakfast Included'] },
      { name: 'Maharaja Durbar Suite', roomType: 'Suite', maxGuests: 4, totalUnits: 4, pricePerNight: 9800, taxPercent: 18, bedType: 'Four-Poster King', sizeSqFt: 650, amenities: ['AC', 'Bathtub', 'Palace View'] },
    ],
  },
  {
    name: 'Kodagu Mist Coffee Estate Lodge',
    slug: 'kodagu-mist-coffee-estate-lodge',
    destinationSlug: 'madikeri-coorg',
    district: 'Kodagu',
    region: 'Malnad',
    address: 'Galibeedu Road, 6 km from Madikeri, Kodagu',
    latitude: 12.4412,
    longitude: 75.7105,
    propertyType: 'Coffee Estate Stay',
    stayGroup: 'Homestays',
    budgetLevel: 'mid-range',
    shortDescription: 'Private 40-acre Arabica coffee & cardamom plantation stay with misty valley balconies and bonfire nights.',
    description: 'Wake up to Malabar whistling thrushes and fresh Kodava filter coffee inside a lush hillside coffee plantation.',
    amenities: ['Plantation Walk', 'Bonfire', 'Free Wi-Fi', 'Kodava Kitchen', 'Parking'],
    contactPhone: '9845033445',
    contactEmail: 'hello@example.com',
    supportsPayAtProperty: true,
    isFeatured: true,
    averageRating: 4.9,
    reviewCount: 42,
    rooms: [
      { name: 'Arabica Plantation Room', roomType: 'Deluxe', maxGuests: 2, totalUnits: 6, pricePerNight: 3800, taxPercent: 12, bedType: 'King Bed', sizeSqFt: 340, amenities: ['Valley Balcony', 'Coffee Maker', 'Breakfast Included'] },
      { name: 'Cardamom Ridge Cottage', roomType: 'Cottage', maxGuests: 4, totalUnits: 4, pricePerNight: 5900, taxPercent: 12, bedType: 'King + Twin', sizeSqFt: 520, amenities: ['Fireplace', 'Private Deck', 'Breakfast Included'] },
    ],
  },
  {
    name: 'Mullayanagiri Cloudline Retreat',
    slug: 'mullayanagiri-cloudline-retreat',
    destinationSlug: 'chikmagaluru',
    district: 'Chikkamagaluru',
    region: 'Malnad',
    address: 'Kaimara-Mullayanagiri Road, Chikkamagaluru',
    latitude: 13.3562,
    longitude: 75.7458,
    propertyType: 'Eco Lodge',
    stayGroup: 'Resorts',
    budgetLevel: 'mid-range',
    shortDescription: 'Hillside timber villas overlooking Western Ghats coffee valleys en route to Mullayanagiri Peak.',
    description: 'Ideal base for Mullayanagiri sunrise treks, Hebbe Falls jeep safaris, and lazy afternoons with Malnad snacks.',
    amenities: ['Infinity View Deck', 'Trekking Guide', 'Restaurant', 'Free Wi-Fi', 'Parking'],
    contactPhone: '9845044556',
    contactEmail: 'stay@example.com',
    supportsPayAtProperty: true,
    isFeatured: true,
    averageRating: 4.6,
    reviewCount: 19,
    rooms: [
      { name: 'Coffee Valley Standard', roomType: 'Standard', maxGuests: 2, totalUnits: 5, pricePerNight: 3400, taxPercent: 12, bedType: 'Queen Bed', sizeSqFt: 300, amenities: ['Hot Water', 'Mountain View'] },
      { name: 'Shola Horizon Villa', roomType: 'Villa', maxGuests: 4, totalUnits: 3, pricePerNight: 6400, taxPercent: 12, bedType: 'King Bed', sizeSqFt: 580, amenities: ['Private Veranda', 'Bonfire Access', 'Breakfast Included'] },
    ],
  },
  {
    name: 'Gokarna Om Cliffside Sanctuary',
    slug: 'gokarna-om-cliffside-sanctuary',
    destinationSlug: 'gokarna',
    district: 'Uttara Kannada',
    region: 'Coastal',
    address: 'Kudle-Om Beach Cliff Trail, Gokarna, Uttara Kannada',
    latitude: 14.5256,
    longitude: 74.3198,
    propertyType: 'Beach Resort',
    stayGroup: 'Resorts',
    budgetLevel: 'mid-range',
    shortDescription: 'Ocean-breeze laterite cabanas overlooking the Arabian Sea between Kudle and Om beaches.',
    description: 'Fall asleep to crashing Arabian Sea waves, enjoy yoga decks at dawn, and dine on fresh Karavali coastal cuisine.',
    amenities: ['Sea View', 'Yoga Deck', 'Beach Access', 'Restaurant', 'Free Wi-Fi'],
    contactPhone: '9845055667',
    contactEmail: 'book@example.com',
    supportsPayAtProperty: true,
    isFeatured: true,
    averageRating: 4.7,
    reviewCount: 28,
    rooms: [
      { name: 'Palm Grove Sea Hut', roomType: 'Cottage', maxGuests: 2, totalUnits: 7, pricePerNight: 3900, taxPercent: 12, bedType: 'Queen Bed', sizeSqFt: 310, amenities: ['Hammock', 'AC', 'Sea Breeze'] },
      { name: 'Arabian Horizon Suite', roomType: 'Suite', maxGuests: 3, totalUnits: 3, pricePerNight: 6800, taxPercent: 12, bedType: 'King Bed', sizeSqFt: 480, amenities: ['Ocean Sunset Balcony', 'AC', 'Breakfast Included'] },
    ],
  },
  {
    name: 'Bandipur Wilderness Safari Camp',
    slug: 'bandipur-wilderness-safari-camp',
    destinationSlug: 'bandipur',
    district: 'Chamarajanagar',
    region: 'Old Mysore',
    address: 'Melkamanahalli Buffer Zone, Bandipur, Chamarajanagar',
    latitude: 11.6812,
    longitude: 76.6251,
    propertyType: 'Forest Camp',
    stayGroup: 'Resorts',
    budgetLevel: 'luxury',
    shortDescription: 'Eco-certified luxury safari tents and naturalist-led jungle trails on the edge of Bandipur Tiger Reserve.',
    description: 'Experience Nilgiri Biosphere wildlife, guided birding walks, and open-air campfire dinners under starlit skies.',
    amenities: ['Safari Desk', 'Naturalist Walks', 'Campfire', 'All Meals Option', 'Parking'],
    contactPhone: '9845066778',
    contactEmail: 'safari@example.com',
    supportsPayAtProperty: false,
    isFeatured: true,
    averageRating: 4.8,
    reviewCount: 22,
    rooms: [
      { name: 'Teak Forest Luxury Tent', roomType: 'Tent', maxGuests: 2, totalUnits: 6, pricePerNight: 7800, taxPercent: 18, bedType: 'King Bed', sizeSqFt: 460, amenities: ['AC', 'Guided Nature Walk', 'All Meals'] },
      { name: 'Nilgiri Canopy Cottage', roomType: 'Cottage', maxGuests: 4, totalUnits: 3, pricePerNight: 10500, taxPercent: 18, bedType: 'King + Twin', sizeSqFt: 620, amenities: ['Private Veranda', 'AC', 'All Meals'] },
    ],
  },
  {
    name: 'Malpe Shores & Backwater Haven',
    slug: 'malpe-shores-backwater-haven',
    destinationSlug: 'udupi',
    district: 'Udupi',
    region: 'Coastal',
    address: 'Malpe-Padukere Coastal Road, Udupi',
    latitude: 13.3461,
    longitude: 74.7068,
    propertyType: 'Boutique Homestay',
    stayGroup: 'Homestays',
    budgetLevel: 'budget',
    shortDescription: 'Breezy coastal rooms minutes from Sri Krishna Matha and Malpe St. Mary’s Island ferry jetty.',
    description: 'Authentic Udupi hospitality with homemade Neer Dosa breakfasts, bicycle rentals, and quick access to Kapu Lighthouse.',
    amenities: ['Free Wi-Fi', 'Breakfast Included', 'AC', 'Parking', 'Bicycle Rental'],
    contactPhone: '9845077889',
    contactEmail: 'stay@example.com',
    supportsPayAtProperty: true,
    isFeatured: false,
    averageRating: 4.5,
    reviewCount: 15,
    rooms: [
      { name: 'Coastal Breeze Standard', roomType: 'Standard', maxGuests: 2, totalUnits: 6, pricePerNight: 2200, taxPercent: 12, bedType: 'Double Bed', sizeSqFt: 260, amenities: ['AC', 'Wi-Fi'] },
      { name: 'Udupi Family Suite', roomType: 'Suite', maxGuests: 4, totalUnits: 2, pricePerNight: 3900, taxPercent: 12, bedType: '2 Queen Beds', sizeSqFt: 440, amenities: ['AC', 'Balcony', 'Breakfast Included'] },
    ],
  },
  {
    name: 'Nandi Foothills Vineyard Resort',
    slug: 'nandi-foothills-vineyard-resort',
    destinationSlug: 'nandi-hills',
    district: 'Chikkaballapur',
    region: 'Bengaluru region',
    address: 'Nandi Valley Road, Near Bhoga Nandeeshwara, Chikkaballapur',
    latitude: 13.3812,
    longitude: 77.7042,
    propertyType: 'Heritage Resort',
    stayGroup: 'Resorts',
    budgetLevel: 'mid-range',
    shortDescription: 'Weekend getaway just 60 km from Bengaluru with Nandi Hills views, swimming pool, and cycling trails.',
    description: 'Perfect escape from Bengaluru city bustle featuring sunrise Nandi rides, outdoor pool, and farm-to-table Karnataka dining.',
    amenities: ['Swimming Pool', 'Cycling', 'Restaurant', 'Free Wi-Fi', 'AC', 'Parking'],
    contactPhone: '9845088990',
    contactEmail: 'hello@example.com',
    supportsPayAtProperty: true,
    isFeatured: true,
    averageRating: 4.6,
    reviewCount: 20,
    rooms: [
      { name: 'Nandi View Deluxe', roomType: 'Deluxe', maxGuests: 2, totalUnits: 8, pricePerNight: 4200, taxPercent: 12, bedType: 'King Bed', sizeSqFt: 350, amenities: ['Hill View', 'AC', 'Breakfast Included'] },
      { name: 'Skandagiri Pool Cottage', roomType: 'Cottage', maxGuests: 4, totalUnits: 4, pricePerNight: 6900, taxPercent: 12, bedType: 'King + Sofa', sizeSqFt: 540, amenities: ['Pool Access', 'AC', 'Patio'] },
    ],
  },
];

// Regional stays covering Resorts, Hotels, Homestays & Budget stays across all clusters
// including remote North Karnataka & every offbeat destination.
const REGIONAL_STAYS_COMPACT = [
  // Hampi / Anegundi / Koppal / Daroji cluster (supplements Flagship Resort)
  ['Tungabhadra Boulder Hotel', 'tungabhadra-boulder-hotel', 'hampi', 'Vijayanagara', 'North Karnataka', 15.2742, 76.3941, 'Boutique Hotel', 'Hotels', 'mid-range', 3200, 4.4, ['AC', 'Restaurant', 'Free Wi-Fi', 'Parking']],
  ['Anegundi Village Heritage Homestay', 'anegundi-village-homestay', 'anegundi', 'Koppal', 'North Karnataka', 15.3522, 76.491, 'Homestay', 'Homestays', 'budget', 1900, 4.7, ['Home Cooked Meals', 'Coracle Info', 'Free Wi-Fi']],
  ['Hippie Island Backpacker Hostel', 'hampi-backpacker-hostel', 'hampi', 'Vijayanagara', 'North Karnataka', 15.3375, 76.4622, 'Hostel', 'Budget stays', 'budget', 950, 4.5, ['Free Wi-Fi', 'Cafe', 'Bicycle Rental', 'Lockers']],

  // Badami / Mahakuta / Pattadakal / Aihole / Gajendragad / Gadag cluster
  ['Chalukya Sandstone Hotel Badami', 'chalukya-sandstone-hotel-badami', 'badami', 'Bagalkot', 'North Karnataka', 15.9182, 75.6791, 'Hotel', 'Hotels', 'mid-range', 2900, 4.3, ['AC', 'Restaurant', 'Parking', 'Free Wi-Fi']],
  ['Agastya Lake Heritage Homestay', 'agastya-lake-homestay', 'badami', 'Bagalkot', 'North Karnataka', 15.9135, 75.6815, 'Homestay', 'Homestays', 'budget', 1850, 4.6, ['Jolada Rotti Meals', 'Lake View', 'Parking']],
  ['Mahakuta Pilgrim Rest Lodge', 'mahakuta-pilgrim-lodge', 'mahakuta', 'Bagalkot', 'North Karnataka', 15.938, 75.734, 'Lodge', 'Budget stays', 'budget', 1100, 4.2, ['Hot Water', 'Parking', '24x7 Desk']],
  ['Gajendragad Fort View Hotel', 'gajendragad-fort-view-hotel', 'gajendragad', 'Gadag', 'North Karnataka', 15.736, 75.974, 'Hotel', 'Hotels', 'budget', 2100, 4.1, ['AC', 'Restaurant', 'Parking']],
  ['Lakkundi Heritage Courtyard Stay', 'lakkundi-courtyard-stay', 'lakkundi', 'Gadag', 'North Karnataka', 15.391, 75.714, 'Homestay', 'Homestays', 'budget', 1650, 4.4, ['Breakfast Included', 'Free Wi-Fi', 'Heritage Guide']],

  // Vijayapura / Almatti / Kudala Sangama cluster
  ['Gol Gumbaz Grand Hotel', 'gol-gumbaz-grand-hotel', 'vijayapura', 'Vijayapura', 'North Karnataka', 16.8315, 75.728, 'Boutique Hotel', 'Hotels', 'mid-range', 3100, 4.4, ['AC', 'Restaurant', 'Free Wi-Fi', 'Parking']],
  ['Adil Shahi Courtyard Resort', 'adil-shahi-courtyard-resort', 'vijayapura', 'Vijayapura', 'North Karnataka', 16.819, 75.702, 'Heritage Resort', 'Resorts', 'luxury', 5600, 4.6, ['Swimming Pool', 'Spa', 'Restaurant', 'AC']],
  ['Vijayapura Traveler Lodge', 'vijayapura-traveler-lodge', 'vijayapura', 'Vijayapura', 'North Karnataka', 16.829, 75.715, 'Lodge', 'Budget stays', 'budget', 1050, 4.0, ['Free Wi-Fi', 'Near Station', 'Parking']],

  // Kalaburagi & Sannati cluster
  ['Bahmani Citadel Hotel Kalaburagi', 'bahmani-citadel-hotel', 'kalaburagi', 'Kalaburagi', 'North Karnataka', 17.331, 76.836, 'Hotel', 'Hotels', 'mid-range', 2800, 4.3, ['AC', 'Restaurant', 'Free Wi-Fi', 'Parking']],
  ['Bhima Riverside Homestay Sannati', 'bhima-riverside-homestay-sannati', 'sannati', 'Kalaburagi', 'North Karnataka', 17.139, 76.902, 'Homestay', 'Homestays', 'budget', 1600, 4.5, ['Home Meals', 'Parking', 'River Walk']],
  ['Gulbarga Station Budget Lodge', 'gulbarga-budget-lodge', 'kalaburagi', 'Kalaburagi', 'North Karnataka', 17.326, 76.829, 'Lodge', 'Budget stays', 'budget', 980, 4.1, ['Wi-Fi', '24x7 Check-in', 'Parking']],

  // Bidar & Basavakalyan cluster
  ['Bidar Laterite Heritage Resort', 'bidar-laterite-resort', 'bidar', 'Bidar', 'North Karnataka', 17.914, 77.523, 'Heritage Resort', 'Resorts', 'mid-range', 4100, 4.5, ['Garden', 'Restaurant', 'AC', 'Parking']],
  ['Nanak Jhira Pilgrim Hotel', 'nanak-jhira-pilgrim-hotel', 'bidar', 'Bidar', 'North Karnataka', 17.908, 77.515, 'Hotel', 'Hotels', 'budget', 2200, 4.3, ['AC', 'Free Wi-Fi', 'Parking']],
  ['Basavakalyan Fort Budget Lodge', 'basavakalyan-budget-lodge', 'basavakalyan', 'Bidar', 'North Karnataka', 17.872, 76.953, 'Lodge', 'Budget stays', 'budget', 1150, 4.1, ['Hot Water', 'Parking']],

  // Raichur cluster
  ['Doab Heritage Hotel Raichur', 'doab-heritage-hotel-raichur', 'raichur', 'Raichur', 'North Karnataka', 16.209, 77.349, 'Hotel', 'Hotels', 'mid-range', 2700, 4.2, ['AC', 'Restaurant', 'Free Wi-Fi', 'Parking']],
  ['Krishna Tungabhadra Farm Homestay', 'krishna-tungabhadra-homestay', 'raichur', 'Raichur', 'North Karnataka', 16.198, 77.338, 'Homestay', 'Homestays', 'budget', 1700, 4.4, ['Home Cooked Meals', 'Garden', 'Parking']],
  ['Raichur Fort Backpacker Lodge', 'raichur-fort-lodge', 'raichur', 'Raichur', 'North Karnataka', 16.205, 77.342, 'Lodge', 'Budget stays', 'budget', 950, 4.0, ['Wi-Fi', 'Parking']],

  // Belagavi / Kittur / Gokak / Bhimgad / Dharwad / Hubballi cluster
  ['Sahyadri Greens Resort Belagavi', 'sahyadri-greens-resort-belagavi', 'belagavi', 'Belagavi', 'North Karnataka', 15.842, 74.485, 'Resort', 'Resorts', 'mid-range', 4400, 4.5, ['Swimming Pool', 'Restaurant', 'AC', 'Parking']],
  ['Bhimgad Rainforest Eco Homestay', 'bhimgad-eco-homestay', 'bhimgad', 'Belagavi', 'North Karnataka', 15.592, 74.301, 'Homestay', 'Homestays', 'mid-range', 2600, 4.7, ['Guided Nature Walk', 'Konkani Meals', 'Bonfire']],
  ['Belgaum Fort Business Hotel', 'belgaum-fort-hotel', 'belagavi', 'Belagavi', 'North Karnataka', 15.853, 74.502, 'Hotel', 'Hotels', 'mid-range', 2900, 4.3, ['AC', 'Free Wi-Fi', 'Restaurant', 'Parking']],
  ['Hubballi Unkal Lake Hostel & Lodge', 'hubballi-unkal-lodge', 'hubballi', 'Dharwad', 'North Karnataka', 15.371, 75.118, 'Lodge', 'Budget stays', 'budget', 1100, 4.2, ['Free Wi-Fi', 'Near Airport', 'AC Option']],
  ['Dharwad Sangeet Heritage Homestay', 'dharwad-sangeet-homestay', 'dharwad', 'Dharwad', 'North Karnataka', 15.462, 75.011, 'Homestay', 'Homestays', 'budget', 1950, 4.6, ['Breakfast Included', 'Garden', 'Free Wi-Fi']],

  // Dandeli / Magod / Yana / Banavasi / Gudavi cluster
  ['Kali River Rapids Jungle Resort', 'kali-river-rapids-resort', 'dandeli', 'Uttara Kannada', 'Malnad', 15.239, 74.611, 'Eco Lodge', 'Resorts', 'mid-range', 4500, 4.6, ['Rafting Desk', 'Kayaking', 'All Meals', 'Bonfire']],
  ['Magod Canyon Forest Homestay', 'magod-canyon-homestay', 'magod-falls', 'Uttara Kannada', 'Malnad', 14.855, 74.752, 'Homestay', 'Homestays', 'budget', 2100, 4.5, ['Malnad Meals', 'Waterfall Trek', 'Parking']],
  ['Banavasi Kadamba Heritage Hotel', 'banavasi-kadamba-hotel', 'banavasi', 'Uttara Kannada', 'Malnad', 14.539, 75.019, 'Hotel', 'Hotels', 'budget', 2000, 4.3, ['Restaurant', 'AC', 'Free Wi-Fi']],
  ['Sirsi Rainforest Budget Lodge', 'sirsi-rainforest-lodge', 'yana', 'Uttara Kannada', 'Malnad', 14.618, 74.832, 'Lodge', 'Budget stays', 'budget', 1050, 4.1, ['Hot Water', 'Parking', 'Wi-Fi']],

  // Coastal: Karwar / Gokarna / Mirjan / Honnavar / Murudeshwar / Netrani
  ['Karwar Kali Estuary Beach Hotel', 'karwar-estuary-hotel', 'karwar', 'Uttara Kannada', 'Coastal', 14.815, 74.132, 'Boutique Hotel', 'Hotels', 'mid-range', 3400, 4.4, ['Sea View', 'Seafood Kitchen', 'AC', 'Parking']],
  ['Kudle Sunset Backpacker Hostel', 'kudle-sunset-hostel', 'gokarna', 'Uttara Kannada', 'Coastal', 14.536, 74.316, 'Hostel', 'Budget stays', 'budget', 850, 4.6, ['Beach Access', 'Free Wi-Fi', 'Cafe', 'Lockers']],
  ['Mirjan Spice Coast Homestay', 'mirjan-spice-homestay', 'mirjan-fort', 'Uttara Kannada', 'Coastal', 14.489, 74.419, 'Homestay', 'Homestays', 'budget', 2100, 4.5, ['Home Meals', 'Bicycle Rental', 'Parking']],
  ['Murudeshwar Oceanfront Hotel', 'murudeshwar-oceanfront-hotel', 'murudeshwar', 'Uttara Kannada', 'Coastal', 14.095, 74.486, 'Hotel', 'Hotels', 'mid-range', 3300, 4.4, ['Sea View', 'Scuba Desk', 'AC', 'Restaurant']],

  // Coastal & Ghat: Udupi / Kundapura / Kollur / Kudlu / Kukke / Kumara Parvatha / Mangaluru
  ['Udupi Car Street Heritage Hotel', 'udupi-car-street-hotel', 'udupi', 'Udupi', 'Coastal', 13.3415, 74.749, 'Hotel', 'Hotels', 'mid-range', 2800, 4.5, ['Pure Veg Restaurant', 'AC', 'Parking', 'Wi-Fi']],
  ['Maravanthe Sea & River Resort', 'maravanthe-sea-river-resort', 'maravanthe', 'Udupi', 'Coastal', 13.704, 74.644, 'Beach Resort', 'Resorts', 'mid-range', 4300, 4.6, ['Beachfront', 'Restaurant', 'AC', 'Parking']],
  ['Kollur Souparnika Budget Lodge', 'kollur-souparnika-lodge', 'kollur', 'Udupi', 'Coastal', 13.863, 74.812, 'Lodge', 'Budget stays', 'budget', 1100, 4.2, ['Near Temple', 'Hot Water', 'Parking']],
  ['Mangaluru Kudla Boutique Hotel', 'mangaluru-kudla-hotel', 'mangaluru', 'Dakshina Kannada', 'Coastal', 12.912, 74.859, 'Boutique Hotel', 'Hotels', 'mid-range', 3500, 4.5, ['AC', 'Seafood Restaurant', 'Airport Shuttle', 'Wi-Fi']],
  ['Kukke Rainforest Base Homestay', 'kukke-rainforest-homestay', 'kumara-parvatha', 'Dakshina Kannada', 'Coastal', 12.664, 75.618, 'Homestay', 'Homestays', 'budget', 1800, 4.6, ['Trekker Breakfast', 'Hot Water', 'Parking']],
  ['Subramanya Pilgrim Hostel & Lodge', 'subramanya-pilgrim-lodge', 'kukke-subramanya', 'Dakshina Kannada', 'Coastal', 12.661, 75.613, 'Lodge', 'Budget stays', 'budget', 950, 4.2, ['Walk to Temple', 'Lockers', 'Hot Water']],

  // Malnad: Agumbe / Barkana / Onake / Kudlu / Kigga / Jog / Kodachadri / Shivamogga / Chikmagaluru / Sakleshpur / Kodagu
  ['Agumbe Rainforest Research Homestay', 'agumbe-rainforest-homestay', 'agumbe', 'Shivamogga', 'Malnad', 13.509, 75.094, 'Homestay', 'Homestays', 'budget', 1950, 4.8, ['Rainforest Trail', 'Malnad Meals', 'Kashaya']],
  ['Sharavathi Mist Resort Jog Falls', 'sharavathi-mist-resort-jog', 'jog-falls', 'Shivamogga', 'Malnad', 14.224, 74.815, 'Eco Lodge', 'Resorts', 'mid-range', 3900, 4.5, ['Waterfall View', 'Restaurant', 'Parking']],
  ['Kodachadri Trailhead Dorm & Lodge', 'kodachadri-trailhead-lodge', 'kodachadri', 'Shivamogga', 'Malnad', 13.861, 74.889, 'Lodge', 'Budget stays', 'budget', 950, 4.4, ['Jeep Assistance', 'Campfire', 'Hot Water']],
  ['Tunga River Boutique Hotel Shivamogga', 'tunga-river-hotel-shivamogga', 'shivamogga', 'Shivamogga', 'Malnad', 13.932, 75.571, 'Hotel', 'Hotels', 'mid-range', 2900, 4.3, ['AC', 'Restaurant', 'Free Wi-Fi', 'Parking']],
  ['Chikmagalur Estate Heritage Homestay', 'chikmagalur-estate-homestay', 'chikmagaluru', 'Chikkamagaluru', 'Malnad', 13.321, 75.768, 'Coffee Estate Stay', 'Homestays', 'mid-range', 3200, 4.7, ['Coffee Walk', 'Bonfire', 'Breakfast Included']],
  ['Chikmagalur Backpacker Hostel', 'chikmagalur-backpacker-hostel', 'chikmagaluru', 'Chikkamagaluru', 'Malnad', 13.314, 75.775, 'Hostel', 'Budget stays', 'budget', 899, 4.5, ['Free Wi-Fi', 'Cafe', 'Trek Desk']],
  ['Sakleshpur Cardamom Valley Resort', 'sakleshpur-cardamom-resort', 'sakleshpur', 'Hassan', 'Malnad', 12.939, 75.782, 'Resort', 'Resorts', 'mid-range', 4400, 4.6, ['Infinity Pool', 'Estate Walk', 'Restaurant']],
  ['Manjarabad Misty Homestay', 'manjarabad-misty-homestay', 'manjarabad-fort', 'Hassan', 'Malnad', 12.921, 75.765, 'Homestay', 'Homestays', 'budget', 2200, 4.5, ['Malnad Meals', 'Bonfire', 'Parking']],
  ['Madikeri Town Heritage Hotel', 'madikeri-town-hotel', 'madikeri-coorg', 'Kodagu', 'Malnad', 12.423, 75.74, 'Hotel', 'Hotels', 'mid-range', 3100, 4.4, ['AC', 'Restaurant', 'Free Wi-Fi', 'Parking']],
  ['Tadiandamol Kakkabe Valley Hostel', 'tadiandamol-kakkabe-hostel', 'tadiandamol', 'Kodagu', 'Malnad', 12.228, 75.629, 'Hostel', 'Budget stays', 'budget', 990, 4.6, ['Trek Guide', 'Bonfire', 'Free Wi-Fi']],

  // Old Mysore: Mysuru / Hassan / Belur / Chitradurga / Tumakuru
  ['Mysuru Royal Residency Hotel', 'mysuru-royal-residency-hotel', 'mysuru', 'Mysuru', 'Old Mysore', 12.301, 76.645, 'Boutique Hotel', 'Hotels', 'mid-range', 3100, 4.5, ['AC', 'Restaurant', 'Free Wi-Fi', 'Parking']],
  ['Gokulam Yoga & Heritage Homestay', 'gokulam-heritage-homestay', 'mysuru', 'Mysuru', 'Old Mysore', 12.326, 76.625, 'Homestay', 'Homestays', 'budget', 2100, 4.7, ['Home Breakfast', 'Quiet Garden', 'Wi-Fi']],
  ['Mysuru Zostel Backpacker Stay', 'mysuru-backpacker-stay', 'mysuru', 'Mysuru', 'Old Mysore', 12.312, 76.652, 'Hostel', 'Budget stays', 'budget', 799, 4.5, ['Free Wi-Fi', 'Rooftop Lounge', 'Lockers']],
  ['Hoysala Heritage Hotel Hassan', 'hoysala-heritage-hotel-hassan', 'hassan', 'Hassan', 'Old Mysore', 13.006, 76.103, 'Hotel', 'Hotels', 'mid-range', 2800, 4.3, ['AC', 'Restaurant', 'Parking', 'Wi-Fi']],
  ['Chitradurga Nayaka Fort Hotel', 'chitradurga-nayaka-hotel', 'chitradurga-fort', 'Chitradurga', 'Old Mysore', 14.222, 76.399, 'Hotel', 'Hotels', 'budget', 2300, 4.2, ['AC', 'Restaurant', 'Parking']],
  ['Vani Vilas Lake Eco Homestay', 'vani-vilas-eco-homestay', 'chitradurga-fort', 'Chitradurga', 'Old Mysore', 14.185, 76.412, 'Homestay', 'Homestays', 'budget', 1800, 4.5, ['Home Cooked Meals', 'Garden', 'Parking']],
  ['Chitradurga Fort Backpacker Lodge', 'chitradurga-backpacker-lodge', 'chitradurga-fort', 'Chitradurga', 'Old Mysore', 14.226, 76.394, 'Lodge', 'Budget stays', 'budget', 950, 4.1, ['Wi-Fi', 'Near Fort Gate', 'Hot Water']],
  ['Tumakuru Hillview Budget Lodge', 'tumakuru-hillview-lodge', 'tumakuru', 'Tumakuru', 'Old Mysore', 13.341, 77.12, 'Lodge', 'Budget stays', 'budget', 1100, 4.1, ['Wi-Fi', 'Parking', '24x7 Desk']],
  ['MM Hills Forest View Homestay', 'mm-hills-forest-homestay', 'male-mahadeshwara-hills', 'Chamarajanagar', 'Old Mysore', 12.039, 77.591, 'Homestay', 'Homestays', 'budget', 1900, 4.3, ['Forest View', 'Parking', 'Hot Water']],
  ['MM Hills Pilgrims Budget Lodge', 'mm-hills-pilgrims-lodge', 'male-mahadeshwara-hills', 'Chamarajanagar', 'Old Mysore', 12.035, 77.595, 'Lodge', 'Budget stays', 'budget', 950, 4.1, ['Near Temple', 'Hot Water', '24x7 Desk']],

  // Bengaluru Region: Bengaluru / Nandi / Ramanagara / Mekedatu / Kabbaladurga / Kolar
  ['Cubbon Garden Boutique Hotel', 'cubbon-garden-hotel', 'cubbon-park', 'Bengaluru Urban', 'Bengaluru region', 12.974, 77.599, 'Boutique Hotel', 'Hotels', 'luxury', 5800, 4.7, ['AC', 'Gym', 'Restaurant', 'Metro Access']],
  ['Indiranagar Urban Homestay', 'indiranagar-urban-homestay', 'lalbagh', 'Bengaluru Urban', 'Bengaluru region', 12.968, 77.638, 'Homestay', 'Homestays', 'mid-range', 2600, 4.6, ['Kitchenette', 'High-Speed Wi-Fi', 'Balcony']],
  ['Bengaluru Backpacker Hostel', 'bengaluru-backpacker-hostel', 'cubbon-park', 'Bengaluru Urban', 'Bengaluru region', 12.971, 77.608, 'Hostel', 'Budget stays', 'budget', 850, 4.5, ['Co-working Space', 'Wi-Fi', 'Lockers']],
  ['Kanakapura Kaveri Nature Camp', 'kanakapura-kaveri-camp', 'mekedatu-sangama', 'Ramanagara', 'Bengaluru region', 12.295, 77.432, 'Forest Camp', 'Resorts', 'mid-range', 3600, 4.5, ['River Walk', 'Bonfire', 'Meals Included']],
  ['Ramanagara Boulders Base Lodge', 'ramanagara-boulders-lodge', 'ramanagara', 'Ramanagara', 'Bengaluru region', 12.718, 77.285, 'Lodge', 'Budget stays', 'budget', 1200, 4.2, ['Trekking Info', 'Parking', 'Hot Water']],
  ['Kolar Heritage Stop Hotel', 'kolar-heritage-hotel', 'anthargange', 'Kolar', 'Bengaluru region', 13.138, 78.125, 'Hotel', 'Hotels', 'budget', 2100, 4.1, ['AC', 'Restaurant', 'Parking']],
];

const expandedRegionalStays = REGIONAL_STAYS_COMPACT.map(
  ([
    name,
    slug,
    destinationSlug,
    district,
    region,
    latitude,
    longitude,
    propertyType,
    stayGroup,
    budgetLevel,
    pricePerNight,
    averageRating,
    amenities,
  ]) => ({
    name,
    slug,
    destinationSlug,
    district,
    region,
    address: `${name} Road, ${district}, Karnataka`,
    latitude,
    longitude,
    propertyType,
    stayGroup,
    budgetLevel,
    shortDescription: `${propertyType} in ${district} offering convenient access to ${formatSlugWords(destinationSlug)} and nearby Karnataka attractions.`,
    description: `Sample ${propertyType.toLowerCase()} stay located in ${district} (${region}) with comfortable rooms, verified amenities, and easy check-in.`,
    amenities,
    contactPhone: '9845090000',
    contactEmail: 'stays@example.com',
    supportsPayAtProperty: true,
    isFeatured: false,
    averageRating,
    reviewCount: 12,
    rooms: [
      {
        name: stayGroup === 'Budget stays' ? 'Standard Dorm / Private Room' : 'Standard Comfort Room',
        roomType: stayGroup === 'Budget stays' ? 'Standard' : stayGroup === 'Homestays' ? 'Cottage' : 'Deluxe',
        maxGuests: 2,
        totalUnits: 6,
        pricePerNight,
        taxPercent: 12,
        bedType: 'Queen Bed',
        sizeSqFt: 260,
        amenities: amenities.slice(0, 3),
      },
      {
        name: 'Family Deluxe Suite',
        roomType: 'Suite',
        maxGuests: 4,
        totalUnits: 3,
        pricePerNight: Math.round(pricePerNight * 1.45),
        taxPercent: 12,
        bedType: 'King + Twin',
        sizeSqFt: 420,
        amenities,
      },
    ],
  })
);

const RESORTS_SEED = [...CORE_FLAGSHIP_STAYS, ...expandedRegionalStays].map((stay) => ({
  ...stay,
  subRegion: stay.subRegion || stay.region,
  region: getMainRegionForDistrict(stay.district),
  isSampleListing: true,
  sampleLabel: 'Sample listing',
  images: [
    {
      url: `/images/resorts/${stay.slug}.jpg`,
      alt: `${stay.name} (${stay.propertyType}) in ${stay.district}, Karnataka`,
    },
  ],
}));

module.exports = RESORTS_SEED;
