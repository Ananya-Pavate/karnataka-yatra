// ==============================================================================
// Smart Region Search Results Page
// Shows: (a) Exact match, (b) Same District attractions, (c) Nearby within 50-100km
// sorted by Haversine distance, plus approved resorts & interactive Leaflet map.
// ==============================================================================
import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertCircle, MapPin } from 'lucide-react';
import api from '../../api/client';
import SmartSearchBar from '../../components/search/SmartSearchBar';
import SearchMap from '../../components/search/SearchMap';
import DestinationCard from '../../components/cards/DestinationCard';
import ResortCard from '../../components/cards/ResortCard';
import CustomBudgetFilter from '../../components/filters/CustomBudgetFilter';
import { REGIONAL_CATEGORIES } from '../../components/home/RegionalExplorer';

const REGIONS = ['', 'North Karnataka', 'South Karnataka'];
const DISTANCES = [50, 100, 150];
const SEASONS = ['Winter', 'Summer', 'Monsoon', 'All Year'];

export default function SearchResultsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const q = searchParams.get('q') || '';
  const [region, setRegion] = useState(searchParams.get('region') || '');
  const [category, setCategory] = useState(searchParams.get('category') || '');
  const [distance, setDistance] = useState(Number(searchParams.get('distance')) || 100);
  const [minBudget, setMinBudget] = useState('');
  const [maxBudget, setMaxBudget] = useState('');
  const [season, setSeason] = useState(searchParams.get('season') || '');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const runSearch = async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (q) params.set('q', q);
        if (region) params.set('region', region);
        if (category) params.set('category', category);
        if (distance) params.set('distance', String(distance));
        if (minBudget !== '') params.set('minPrice', minBudget);
        if (maxBudget !== '') params.set('maxPrice', maxBudget);
        if (season) params.set('season', season);

        const res = await api.get(`/search?${params.toString()}`);
        setData(res.data);
      } catch {
        setData(null);
      } finally {
        setLoading(false);
      }
    };
    runSearch();
  }, [q, region, category, distance, minBudget, maxBudget, season]);

  const handleNewSearch = (newQuery) => {
    const next = new URLSearchParams(searchParams);
    if (newQuery) next.set('q', newQuery);
    else next.delete('q');
    setSearchParams(next);
  };

  const allDestinationsOnMap = [
    ...(data?.exactMatches || []),
    ...(data?.sameDistrict || []),
    ...(data?.nearby || []),
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="mb-6">
        <SmartSearchBar initialQuery={q} onSearchSubmit={handleNewSearch} compact />

        {/* Filter Chips */}
        <div className="mt-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-hampi-700 mr-1">Region:</span>
            <button
              type="button"
              onClick={() => setRegion('')}
              className={`rounded-full px-3 py-1 font-semibold border transition ${
                region === ''
                  ? 'bg-hampi-900 text-mysore-400 border-hampi-900'
                  : 'bg-white text-hampi-700 border-hampi-200 hover:bg-hampi-100'
              }`}
            >
              All Karnataka
            </button>
            {REGIONS.filter(Boolean).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRegion(region === r ? '' : r)}
                className={`rounded-full px-3 py-1 font-semibold border transition ${
                  region === r
                    ? 'bg-hampi-900 text-mysore-400 border-hampi-900'
                    : 'bg-white text-hampi-700 border-hampi-200 hover:bg-hampi-100'
                }`}
              >
                {r}
              </button>
            ))}

            <span className="ml-2 font-bold text-hampi-700">Radius:</span>
            {DISTANCES.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDistance(d)}
                className={`rounded-full px-3 py-1 font-semibold border transition ${
                  distance === d
                    ? 'bg-ghats-700 text-white border-ghats-700'
                    : 'bg-white text-hampi-700 border-hampi-200'
                }`}
              >
                {d} km
              </button>
            ))}

            <select
              value={season}
              onChange={(e) => setSeason(e.target.value)}
              className="ml-auto rounded-full border border-hampi-200 bg-white px-3 py-1 font-semibold text-hampi-900"
            >
              <option value="">Season: Any</option>
              {SEASONS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-hampi-700 mr-1">Category:</span>
            {REGIONAL_CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(category === c ? '' : c)}
                className={`rounded-full px-3 py-1 font-semibold border transition ${
                  category === c
                    ? 'bg-ghats-700 text-white border-ghats-700'
                    : 'bg-white text-hampi-700 border-hampi-200 hover:bg-hampi-100'
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          <CustomBudgetFilter
            minBudget={minBudget}
            maxBudget={maxBudget}
            onChange={({ minBudget: nextMin, maxBudget: nextMax }) => {
              setMinBudget(nextMin);
              setMaxBudget(nextMax);
            }}
            compact
          />
        </div>
      </div>

      {/* Fallback Banner */}
      {data?.fallbackMessage && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-mysore-500/40 bg-mysore-100/60 p-4 text-sm text-hampi-900">
          <AlertCircle className="h-5 w-5 shrink-0 text-mysore-700 mt-0.5" />
          <div>
            <p className="font-bold">{data.fallbackMessage}</p>
            {data.centerPoint && (
              <p className="text-xs text-hampi-700 mt-0.5">
                Resolved region: <strong>{data.centerPoint.region}</strong> • District:{' '}
                <strong>{data.centerPoint.district}</strong>
              </p>
            )}
          </div>
        </div>
      )}

      {/* Interactive Leaflet Map */}
      {data && (
        <div className="mb-8">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-hampi-700">
            <span className="flex items-center gap-1.5 font-semibold">
              <MapPin className="h-4 w-4 text-hampi-900" />
              Interactive Map — Gold: Searched Place • Green: Attractions • Terracotta: Resorts
            </span>
            <span>Showing {data.totalCount || 0} attractions & {data.resorts?.length || 0} resorts</span>
          </div>
          <SearchMap
            centerPoint={data.centerPoint}
            destinations={allDestinationsOnMap}
            resorts={data.resorts || []}
          />
        </div>
      )}

      {loading ? (
        <div className="h-64 animate-pulse rounded-2xl bg-hampi-200/40" />
      ) : (
        <div className="space-y-10">
          {/* (a) Exact Match */}
          {data?.exactMatches?.length > 0 && (
            <section>
              <h2 className="font-serif text-2xl font-bold text-hampi-900 mb-4">
                {q ? `Exact Match for “${q}”` : 'Filtered Destinations'}
              </h2>
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {data.exactMatches.map((dest) => (
                  <DestinationCard key={dest._id} destination={dest} />
                ))}
              </div>
            </section>
          )}

          {/* (b) Same District */}
          {data?.sameDistrict?.length > 0 && (
            <section>
              <h2 className="font-serif text-2xl font-bold text-hampi-900 mb-4">
                More Attractions in {data.centerPoint?.district} District
              </h2>
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {data.sameDistrict.map((dest) => (
                  <DestinationCard key={dest._id} destination={dest} />
                ))}
              </div>
            </section>
          )}

          {/* (c) Nearby within 50-100km sorted by Haversine distance */}
          {data?.nearby?.length > 0 && (
            <section>
              <h2 className="font-serif text-2xl font-bold text-hampi-900 mb-4">
                {data.noExactMatch
                  ? `Popular & Nearby Places (${data.centerPoint?.region || 'Karnataka'})`
                  : `Nearby Attractions within ${distance} km (Sorted by Distance)`}
              </h2>
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {data.nearby.map((dest) => (
                  <DestinationCard key={dest._id} destination={dest} />
                ))}
              </div>
            </section>
          )}

          {/* Nearby Approved Resorts */}
          {data?.resorts?.length > 0 && (
            <section>
              <h2 className="font-serif text-2xl font-bold text-hampi-900 mb-4">
                Resorts & Homestays Nearby
              </h2>
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {data.resorts.map((resort) => (
                  <ResortCard key={resort._id} resort={resort} />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
