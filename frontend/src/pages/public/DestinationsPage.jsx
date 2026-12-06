// ==============================================================================
// Destinations Directory Page
// Filterable grid by Category, Budget, Best Season, and Offbeat.
// ==============================================================================
import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../../api/client';
import DestinationCard from '../../components/cards/DestinationCard';

const CATEGORIES = ['', 'Heritage', 'Wildlife', 'Beaches', 'Hill Stations', 'Temples', 'Adventure', 'Offbeat'];
const BUDGETS = ['', 'budget', 'mid-range', 'luxury'];
const SEASONS = ['', 'Winter', 'Summer', 'Monsoon', 'All Year'];

export default function DestinationsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [category, setCategory] = useState(searchParams.get('category') || '');
  const [budget, setBudget] = useState(searchParams.get('budget') || '');
  const [season, setSeason] = useState(searchParams.get('season') || '');
  const [offbeatOnly, setOffbeatOnly] = useState(searchParams.get('offbeat') === 'true');
  const [destinations, setDestinations] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchDestinations = async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (category) params.set('category', category);
        if (budget) params.set('budget', budget);
        if (season) params.set('season', season);
        if (offbeatOnly) params.set('offbeat', 'true');
        params.set('limit', '300');

        const { data } = await api.get(`/destinations?${params.toString()}`);
        setDestinations(data.destinations || []);
        setTotal(data.total || 0);
      } catch {
        setDestinations([]);
      } finally {
        setLoading(false);
      }
    };
    fetchDestinations();
  }, [category, budget, season, offbeatOnly]);

  const updateFilter = (key, val, setter) => {
    setter(val);
    const next = new URLSearchParams(searchParams);
    next.delete('region');
    if (val) next.set(key, val);
    else next.delete(key);
    setSearchParams(next);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-8">
        <p className="text-xs font-bold uppercase tracking-wider text-ghats-700">100+ Curated Places</p>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold text-hampi-900">
          Explore Karnataka Places
        </h1>
        <p className="mt-2 text-sm text-hampi-700">
          Filter by experience category, budget tier, and ideal travel season.
        </p>
      </div>

      {/* Filter Bar */}
      <div className="mb-8 grid gap-3 rounded-2xl border border-hampi-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4">

        <select
          value={category}
          onChange={(e) => updateFilter('category', e.target.value, setCategory)}
          className="rounded-xl border border-hampi-200 bg-hampi-50 px-3 py-2 text-sm text-hampi-900"
        >
          <option value="">All Categories</option>
          {CATEGORIES.filter(Boolean).map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        <select
          value={budget}
          onChange={(e) => updateFilter('budget', e.target.value, setBudget)}
          className="rounded-xl border border-hampi-200 bg-hampi-50 px-3 py-2 text-sm text-hampi-900 capitalize"
        >
          <option value="">Any Budget</option>
          {BUDGETS.filter(Boolean).map((b) => (
            <option key={b} value={b}>{b}</option>
          ))}
        </select>

        <select
          value={season}
          onChange={(e) => updateFilter('season', e.target.value, setSeason)}
          className="rounded-xl border border-hampi-200 bg-hampi-50 px-3 py-2 text-sm text-hampi-900"
        >
          <option value="">Any Season</option>
          {SEASONS.filter(Boolean).map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => updateFilter('offbeat', offbeatOnly ? '' : 'true', (v) => setOffbeatOnly(Boolean(v)))}
            className={`rounded-xl px-3 py-2 text-xs font-bold border transition ${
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
              setCategory('');
              setBudget('');
              setSeason('');
              setOffbeatOnly(false);
              setSearchParams({});
            }}
            className="flex-1 rounded-xl border border-hampi-300 px-3 py-2 text-xs font-semibold text-hampi-900 hover:bg-hampi-100"
          >
            Reset ({total})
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
