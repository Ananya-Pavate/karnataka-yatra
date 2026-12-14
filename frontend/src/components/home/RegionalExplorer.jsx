// ==============================================================================
// Integrated Regional & Category Explorer Component
// Organises destinations into North Karnataka, South Karnataka, and All Karnataka,
// with category filters integrated into the selected regional experience.
// ==============================================================================
import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Compass, ArrowRight, Sparkles, MapPin, ArrowUpDown } from 'lucide-react';
import api from '../../api/client';
import DestinationCard from '../cards/DestinationCard';
import LocationBar from '../location/LocationBar';
import { useUserLocation } from '../../context/LocationContext';

export const REGION_CARDS = [
  {
    id: 'All Karnataka',
    title: 'All Karnataka',
    subtitle: 'All 31 districts across North & South Karnataka',
    badge: 'Statewide',
  },
  {
    id: 'North Karnataka',
    title: 'North Karnataka',
    subtitle: 'Hampi, Badami, Gokarna, Karwar, Dandeli, Vijayapura, Bidar & Belagavi',
    badge: '15 Districts',
  },
  {
    id: 'South Karnataka',
    title: 'South Karnataka',
    subtitle: 'Mysuru, Coorg, Chikkamagaluru, Malpe, Udupi, Bandipur & Bengaluru',
    badge: '16 Districts',
  },
];

export const REGIONAL_CATEGORIES = [
  'Heritage',
  'Temples and Pilgrimage',
  'Beaches',
  'Hill Stations',
  'Waterfalls',
  'Nature and Wildlife',
  'Historical Places and Forts',
  'Adventure',
  'Culture and Festivals',
  'Lakes and Backwaters',
  'Offbeat Destinations',
];

export default function RegionalExplorer({ useThemeVars = false }) {
  const { userLocation, requestCurrentLocation } = useUserLocation();
  const [selectedRegion, setSelectedRegion] = useState('North Karnataka');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [sortByDistance, setSortByDistance] = useState(false);
  const [destinations, setDestinations] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [categoryCounts, setCategoryCounts] = useState({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const fetchDestinations = async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (selectedRegion && selectedRegion !== 'All Karnataka') {
          params.set('region', selectedRegion);
        }
        if (selectedCategory) {
          params.set('category', selectedCategory);
        }
        if (userLocation) {
          params.set('lat', String(userLocation.latitude));
          params.set('lon', String(userLocation.longitude));
          if (sortByDistance) params.set('sort', 'distance');
        }
        params.set('limit', '9');
        const { data } = await api.get(`/destinations?${params.toString()}`);
        if (!active) return;
        setDestinations(data.destinations || []);
        setTotalCount(data.total || 0);
        setCategoryCounts(data.categoryCounts || {});
      } catch {
        if (active) {
          setDestinations([]);
          setTotalCount(0);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchDestinations();
    return () => {
      active = false;
    };
  }, [selectedRegion, selectedCategory, userLocation, sortByDistance]);

  const handleToggleSortDistance = () => {
    if (!userLocation) {
      requestCurrentLocation();
      setSortByDistance(true);
      return;
    }
    setSortByDistance((v) => !v);
  };

  const browseUrl = (() => {
    const p = new URLSearchParams();
    if (selectedRegion && selectedRegion !== 'All Karnataka') p.set('region', selectedRegion);
    if (selectedCategory) p.set('category', selectedCategory);
    const qs = p.toString();
    return qs ? `/destinations?${qs}` : '/destinations';
  })();

  return (
    <section
      id="regional-explorer"
      className={useThemeVars ? 'py-14' : 'mx-auto max-w-7xl px-4 py-12 sm:px-6'}
      style={useThemeVars ? { backgroundColor: '#F2EEE6' } : undefined}
    >
      <div className={useThemeVars ? 'mx-auto max-w-7xl px-4 sm:px-6' : ''}>
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-ghats-700">
              Explore by Region
            </p>
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-hampi-900">
              North Karnataka &amp; South Karnataka
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-hampi-700">
              Select a region below to browse destinations and filter by category within that region.
            </p>
          </div>
          <Link
            to={browseUrl}
            className="flex items-center gap-1 text-sm font-semibold text-ghats-800 hover:underline"
          >
            View all ({totalCount}) <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {/* Current Location & Manual City/PIN Selector */}
        <LocationBar compact className="mb-5" />

        {/* Prominent Region Selectors: North Karnataka | South Karnataka | All Karnataka */}
        <div className="grid gap-4 sm:grid-cols-3">
          {REGION_CARDS.map((card) => {
            const active = selectedRegion === card.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => setSelectedRegion(card.id)}
                className={`rounded-2xl border p-4 sm:p-5 text-left transition ${
                  active
                    ? 'border-hampi-900 bg-hampi-900 text-white shadow-md'
                    : 'border-hampi-200 bg-white text-hampi-900 hover:border-hampi-500 hover:bg-hampi-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-serif text-lg sm:text-xl font-bold">
                    <Compass className={`h-5 w-5 ${active ? 'text-mysore-400' : 'text-ghats-700'}`} />
                    {card.title}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      active
                        ? 'bg-mysore-400 text-hampi-900'
                        : 'bg-hampi-100 text-hampi-800'
                    }`}
                  >
                    {card.badge}
                  </span>
                </div>
                <p
                  className={`mt-2 text-xs leading-relaxed ${
                    active ? 'text-hampi-100/90' : 'text-hampi-700'
                  }`}
                >
                  {card.subtitle}
                </p>
              </button>
            );
          })}
        </div>

        {/* Integrated Regional Category Filters */}
        <div className="mt-5 rounded-2xl border border-hampi-200 bg-white p-4">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-hampi-800">
              <Sparkles className="h-3.5 w-3.5 text-ghats-700" />
              Categories in {selectedRegion}
            </span>
            {selectedCategory && (
              <button
                type="button"
                onClick={() => setSelectedCategory('')}
                className="text-xs font-semibold text-ghats-700 underline hover:text-ghats-900"
              >
                Show all categories
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedCategory('')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold border transition ${
                selectedCategory === ''
                  ? 'border-ghats-700 bg-ghats-700 text-white'
                  : 'border-hampi-200 bg-hampi-50 text-hampi-800 hover:bg-hampi-100'
              }`}
            >
              All Categories
            </button>
            {REGIONAL_CATEGORIES.map((cat) => {
              const active = selectedCategory === cat;
              const cnt = categoryCounts[cat];
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(active ? '' : cat)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold border transition ${
                    active
                      ? 'border-ghats-700 bg-ghats-700 text-white'
                      : 'border-hampi-200 bg-white text-hampi-800 hover:bg-hampi-100'
                  }`}
                >
                  {cat}
                  {typeof cnt === 'number' ? ` (${cnt})` : ''}
                </button>
              );
            })}
          </div>
        </div>

        {/* Matching Destinations */}
        <div className="mt-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-hampi-700">
            <span className="flex items-center gap-1 font-semibold">
              <MapPin className="h-3.5 w-3.5 text-ghats-700" />
              Showing {destinations.length} of {totalCount} destination{totalCount === 1 ? '' : 's'} in{' '}
              <strong>{selectedRegion}</strong>
              {selectedCategory ? (
                <>
                  {' '}• <strong>{selectedCategory}</strong>
                </>
              ) : null}
            </span>
            <button
              type="button"
              onClick={handleToggleSortDistance}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                sortByDistance && userLocation
                  ? 'border-ghats-700 bg-ghats-700 text-white'
                  : 'border-hampi-200 bg-white text-hampi-800 hover:bg-hampi-100'
              }`}
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
              {sortByDistance && userLocation ? 'Sorted: Nearest First' : 'Sort by Distance'}
            </button>
          </div>

          {loading ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-72 animate-pulse rounded-2xl bg-hampi-200/50" />
              ))}
            </div>
          ) : destinations.length === 0 ? (
            <div className="rounded-2xl border border-hampi-200 bg-white p-8 text-center">
              <p className="font-serif text-lg font-bold text-hampi-900">
                No {selectedCategory || 'matching'} destinations found in {selectedRegion}
              </p>
              <p className="mt-1 text-xs text-hampi-700">
                Try choosing another category or switch to All Karnataka.
              </p>
              <div className="mt-4 flex justify-center gap-2">
                {selectedCategory && (
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('')}
                    className="rounded-xl border border-hampi-300 px-3 py-1.5 text-xs font-semibold text-hampi-900 hover:bg-hampi-100"
                  >
                    Clear Category
                  </button>
                )}
                {selectedRegion !== 'All Karnataka' && (
                  <button
                    type="button"
                    onClick={() => setSelectedRegion('All Karnataka')}
                    className="rounded-xl bg-hampi-900 px-3 py-1.5 text-xs font-bold text-mysore-400"
                  >
                    Switch to All Karnataka
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {destinations.map((dest) => (
                <DestinationCard key={dest._id} destination={dest} />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
