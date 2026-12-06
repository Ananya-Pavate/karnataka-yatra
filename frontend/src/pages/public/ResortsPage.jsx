// ==============================================================================
// Resorts Listing Page
// Filter by Region, Budget, Property Type, or Search Text.
// ==============================================================================
import { useState, useEffect } from 'react';
import api from '../../api/client';
import ResortCard from '../../components/cards/ResortCard';

const REGIONS = ['', 'Coastal', 'Malnad', 'North Karnataka', 'Old Mysore', 'Bengaluru region'];
const STAY_GROUPS = ['', 'Resorts', 'Hotels', 'Homestays', 'Budget stays'];

export default function ResortsPage() {
  const [resorts, setResorts] = useState([]);
  const [region, setRegion] = useState('');
  const [stayGroup, setStayGroup] = useState('');
  const [budget, setBudget] = useState('');
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (region) params.set('region', region);
    if (stayGroup) params.set('stayGroup', stayGroup);
    if (budget) params.set('budget', budget);
    if (q) params.set('q', q);
    params.set('limit', '60');

    api
      .get(`/resorts?${params.toString()}`)
      .then((res) => setResorts(res.data.resorts || []))
      .catch(() => setResorts([]))
      .finally(() => setLoading(false));
  }, [region, stayGroup, budget, q]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-8">
        <p className="text-xs font-bold uppercase tracking-wider text-ghats-700">Verified Karnataka Stays</p>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold text-hampi-900">
          Resorts, Heritage Palaces & Estate Homestays
        </h1>
      </div>

      <div className="mb-8 grid gap-3 rounded-2xl border border-hampi-200 bg-white p-4 shadow-sm sm:grid-cols-4">
        <input
          type="text"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search resort or district..."
          className="rounded-xl border border-hampi-200 bg-hampi-50 px-3 py-2 text-sm"
        />
        <select
          value={region}
          onChange={(e) => setRegion(e.target.value)}
          className="rounded-xl border border-hampi-200 bg-hampi-50 px-3 py-2 text-sm"
        >
          <option value="">All Regions</option>
          {REGIONS.filter(Boolean).map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>
        <select
          value={stayGroup}
          onChange={(e) => setStayGroup(e.target.value)}
          className="rounded-xl border border-hampi-200 bg-hampi-50 px-3 py-2 text-sm"
        >
          <option value="">All Stay Types</option>
          {STAY_GROUPS.filter(Boolean).map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
        <select
          value={budget}
          onChange={(e) => setBudget(e.target.value)}
          className="rounded-xl border border-hampi-200 bg-hampi-50 px-3 py-2 text-sm capitalize"
        >
          <option value="">Any Budget</option>
          <option value="budget">Budget</option>
          <option value="mid-range">Mid-Range</option>
          <option value="luxury">Luxury</option>
        </select>
      </div>

      {loading ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => <div key={n} className="h-80 animate-pulse rounded-2xl bg-hampi-200/40" />)}
        </div>
      ) : resorts.length === 0 ? (
        <div className="rounded-2xl border border-hampi-200 bg-white p-10 text-center">
          <p className="font-serif text-xl font-bold text-hampi-900">No resorts found</p>
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {resorts.map((r) => (
            <ResortCard key={r._id} resort={r} />
          ))}
        </div>
      )}
    </div>
  );
}
