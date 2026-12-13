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
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [region, setRegion] = useState('');
  const [stayGroup, setStayGroup] = useState('');
  const [budget, setBudget] = useState('');
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setPage(1);
  }, [region, stayGroup, budget, q]);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (region) params.set('region', region);
    if (stayGroup) params.set('stayGroup', stayGroup);
    if (budget) params.set('budget', budget);
    if (q) params.set('q', q);
    params.set('page', String(page));
    params.set('limit', '36');

    api
      .get(`/resorts?${params.toString()}`)
      .then((res) => {
        setResorts(res.data.resorts || []);
        setTotal(res.data.total || 0);
        setTotalPages(res.data.totalPages || 1);
      })
      .catch(() => {
        setResorts([]);
        setTotal(0);
        setTotalPages(1);
      })
      .finally(() => setLoading(false));
  }, [region, stayGroup, budget, q, page]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-8">
        <p className="text-xs font-bold uppercase tracking-wider text-ghats-700">Karnataka Stays Directory</p>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold text-hampi-900">
          Hotels, Resorts, Homestays & Guesthouses
        </h1>
        {total > 0 && (
          <p className="mt-1 text-xs text-hampi-700">
            Showing {resorts.length} of {total.toLocaleString('en-IN')} stays across Karnataka.
          </p>
        )}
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
        <>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {resorts.map((r) => (
              <ResortCard key={r._id} resort={r} />
            ))}
          </div>
          {totalPages > 1 && (
            <div className="mt-8 flex items-center justify-center gap-3 text-xs font-bold">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-xl border border-hampi-200 bg-white px-4 py-2 text-hampi-900 disabled:opacity-40"
              >
                Previous
              </button>
              <span className="text-hampi-700">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-xl border border-hampi-200 bg-white px-4 py-2 text-hampi-900 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
