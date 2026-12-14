// ==============================================================================
// Destinations Directory Page
// Filterable by Region (All Karnataka / North Karnataka / South Karnataka),
// Category (10 regional themes), Ideal Season, and Offbeat status.
// ==============================================================================
import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowUpDown } from 'lucide-react';
import api from '../../api/client';
import DestinationCard from '../../components/cards/DestinationCard';
import LocationBar from '../../components/location/LocationBar';
import { useUserLocation } from '../../context/LocationContext';
import { REGION_CARDS, REGIONAL_CATEGORIES } from '../../components/home/RegionalExplorer';

const SEASONS = ['', 'Winter', 'Summer', 'Monsoon', 'All Year'];

export default function DestinationsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { userLocation, requestCurrentLocation } = useUserLocation();
  const [region, setRegion] = useState(searchParams.get('region') || 'All Karnataka');
  const [category, setCategory] = useState(searchParams.get('category') || '');
  const [season, setSeason] = useState(searchParams.get('season') || '');
  const [offbeatOnly, setOffbeatOnly] = useState(searchParams.get('offbeat') === 'true');
  const [sortByDistance, setSortByDistance] = useState(false);
  const [destinations, setDestinations] = useState([]);
  const [total, setTotal] = useState(0);
  const [categoryCounts, setCategoryCounts] = useState({});
  const [loading, setLoading] = useState(true);

  // Sync state if URL query params change via Footer / Navbar / RegionalExplorer links
  useEffect(() => {
    setRegion(searchParams.get('region') || 'All Karnataka');
    setCategory(searchParams.get('category') || '');
    setSeason(searchParams.get('season') || '');
    setOffbeatOnly(searchParams.get('offbeat') === 'true');
  }, [searchParams]);

  useEffect(() => {
    const fetchDestinations = async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (region && region !== 'All Karnataka') params.set('region', region);
        if (category) params.set('category', category);
        if (season) params.set('season', season);
        if (offbeatOnly) params.set('offbeat', 'true');
        if (userLocation) {
          params.set('lat', String(userLocation.latitude));
          params.set('lon', String(userLocation.longitude));
          if (sortByDistance) params.set('sort', 'distance');
        }
        params.set('limit', '300');

        const { data } = await api.get(`/destinations?${params.toString()}`);
        setDestinations(data.destinations || []);
        setTotal(data.total || 0);
        setCategoryCounts(data.categoryCounts || {});
      } catch {
        setDestinations([]);
        setTotal(0);
      } finally {
        setLoading(false);
      }
    };
    fetchDestinations();
  }, [region, category, season, offbeatOnly, userLocation, sortByDistance]);

  const updateFilter = (key, val, setter) => {
    setter(val);
    const next = new URLSearchParams(searchParams);
    if (val && val !== 'All Karnataka') next.set(key, val);
    else next.delete(key);
    setSearchParams(next);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-6">
        <p className="text-xs font-bold uppercase tracking-wider text-ghats-700">199 Curated Destinations</p>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold text-hampi-900">
          Explore Karnataka Places
        </h1>
        <p className="mt-2 text-sm text-hampi-700">
          Choose North Karnataka, South Karnataka, or All Karnataka, then combine with category or travel season filters.
        </p>
      </div>

      {/* Current Location & Manual City/PIN Selector */}
      <LocationBar compact className="mb-5" />

      {/* Prominent Region Selector */}
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        {REGION_CARDS.map((card) => {
          const active = region === card.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => updateFilter('region', card.id, setRegion)}
              className={`rounded-2xl border p-4 text-left transition ${
                active
                  ? 'border-hampi-900 bg-hampi-900 text-white shadow-md'
                  : 'border-hampi-200 bg-white text-hampi-900 hover:bg-hampi-50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-serif text-lg font-bold">{card.title}</span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    active ? 'bg-mysore-400 text-hampi-900' : 'bg-hampi-100 text-hampi-800'
                  }`}
                >
                  {card.badge}
                </span>
              </div>
              <p className={`mt-1 text-xs ${active ? 'text-hampi-100/90' : 'text-hampi-700'}`}>
                {card.subtitle}
              </p>
            </button>
          );
        })}
      </div>

      {/* Category & Season Filter Bar */}
      <div className="mb-8 rounded-2xl border border-hampi-200 bg-white p-4 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-hampi-700 mr-1">
            Category in {region}:
          </span>
          <button
            type="button"
            onClick={() => updateFilter('category', '', setCategory)}
            className={`rounded-full px-3 py-1 text-xs font-semibold border transition ${
              category === ''
                ? 'bg-ghats-700 text-white border-ghats-700'
                : 'bg-hampi-50 text-hampi-800 border-hampi-200 hover:bg-hampi-100'
            }`}
          >
            All Categories
          </button>
          {REGIONAL_CATEGORIES.map((c) => {
            const cnt = categoryCounts[c];
            return (
              <button
                key={c}
                type="button"
                onClick={() => updateFilter('category', category === c ? '' : c, setCategory)}
                className={`rounded-full px-3 py-1 text-xs font-semibold border transition ${
                  category === c
                    ? 'bg-ghats-700 text-white border-ghats-700'
                    : 'bg-white text-hampi-800 border-hampi-200 hover:bg-hampi-100'
                }`}
              >
                {c}
                {typeof cnt === 'number' ? ` (${cnt})` : ''}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-hampi-100">
          <select
            value={season}
            onChange={(e) => updateFilter('season', e.target.value, setSeason)}
            aria-label="Filter by season"
            className="rounded-xl border border-hampi-200 bg-hampi-50 px-3 py-2 text-xs font-semibold text-hampi-900"
          >
            <option value="">Any Season</option>
            {SEASONS.filter(Boolean).map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <button
            type="button"
            onClick={() =>
              updateFilter('offbeat', offbeatOnly ? '' : 'true', (v) => setOffbeatOnly(Boolean(v)))
            }
            className={`rounded-xl px-3.5 py-2 text-xs font-bold border transition ${
              offbeatOnly
                ? 'bg-ghats-700 text-white border-ghats-700'
                : 'bg-hampi-50 text-hampi-900 border-hampi-200 hover:bg-hampi-100'
            }`}
          >
            Offbeat Only
          </button>

          <button
            type="button"
            onClick={() => {
              if (!userLocation) {
                requestCurrentLocation();
                setSortByDistance(true);
              } else {
                setSortByDistance((v) => !v);
              }
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold border transition ${
              sortByDistance && userLocation
                ? 'bg-ghats-700 text-white border-ghats-700'
                : 'bg-hampi-50 text-hampi-900 border-hampi-200 hover:bg-hampi-100'
            }`}
          >
            <ArrowUpDown className="h-3.5 w-3.5" />
            {sortByDistance && userLocation ? 'Sorted: Nearest First' : 'Sort by Distance'}
          </button>

          <button
            type="button"
            onClick={() => {
              setRegion('All Karnataka');
              setCategory('');
              setSeason('');
              setOffbeatOnly(false);
              setSortByDistance(false);
              setSearchParams({});
            }}
            className="ml-auto rounded-xl border border-hampi-300 px-3.5 py-2 text-xs font-semibold text-hampi-900 hover:bg-hampi-100"
          >
            Reset Filters ({total})
          </button>
        </div>
      </div>

      {loading ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-80 animate-pulse rounded-2xl bg-hampi-200/50" />
          ))}
        </div>
      ) : destinations.length === 0 ? (
        <div className="rounded-2xl border border-hampi-200 bg-white p-10 text-center">
          <p className="font-serif text-xl font-bold text-hampi-900">No destinations match those filters</p>
          <p className="mt-1 text-sm text-hampi-700">Try clearing one or more filter chips.</p>
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {destinations.map((dest) => (
            <DestinationCard key={dest._id} destination={dest} />
          ))}
        </div>
      )}
    </div>
  );
}
