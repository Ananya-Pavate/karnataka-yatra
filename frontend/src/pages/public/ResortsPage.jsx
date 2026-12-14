// ==============================================================================
// Resorts Listing Page
// Filter by Region (All / North Karnataka / South Karnataka), Stay Type,
// Custom INR Budget Slider + Min/Max Fields, or Search Text.
// ==============================================================================
import { useState, useEffect } from 'react';
import api from '../../api/client';
import ResortCard from '../../components/cards/ResortCard';
import CustomBudgetFilter from '../../components/filters/CustomBudgetFilter';

const REGIONS = ['', 'North Karnataka', 'South Karnataka'];
const STAY_GROUPS = ['', 'Resorts', 'Hotels', 'Homestays', 'Budget stays'];

export default function ResortsPage() {
  const [resorts, setResorts] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [region, setRegion] = useState('');
  const [stayGroup, setStayGroup] = useState('');
  const [minBudget, setMinBudget] = useState('');
  const [maxBudget, setMaxBudget] = useState('');
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setPage(1);
  }, [region, stayGroup, minBudget, maxBudget, q]);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (region) params.set('region', region);
    if (stayGroup) params.set('stayGroup', stayGroup);
    if (minBudget !== '') params.set('minPrice', minBudget);
    if (maxBudget !== '') params.set('maxPrice', maxBudget);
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
  }, [region, stayGroup, minBudget, maxBudget, q, page]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-8">
        <p className="text-xs font-bold uppercase tracking-wider text-ghats-700">Karnataka Stays Directory</p>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold text-hampi-900">
          Resorts, Hotels, Homestays &amp; Guesthouses
        </h1>
        {total > 0 && (
          <p className="mt-1 text-xs text-hampi-700">
            Showing {resorts.length} of {total.toLocaleString('en-IN')} stays across North &amp; South Karnataka.
          </p>
        )}
      </div>

      <div className="mb-8 space-y-4 rounded-2xl border border-hampi-200 bg-white p-4 shadow-sm">
        <div className="grid gap-3 sm:grid-cols-3">
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search resort, homestay or district..."
            className="rounded-xl border border-hampi-200 bg-hampi-50 px-3 py-2 text-sm"
          />
          <select
            value={region}
            onChange={(e) => setRegion(e.target.value)}
            aria-label="Filter stays by region"
            className="rounded-xl border border-hampi-200 bg-hampi-50 px-3 py-2 text-sm"
          >
            <option value="">All Karnataka</option>
            {REGIONS.filter(Boolean).map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
          <select
            value={stayGroup}
            onChange={(e) => setStayGroup(e.target.value)}
            aria-label="Filter stays by accommodation type"
            className="rounded-xl border border-hampi-200 bg-hampi-50 px-3 py-2 text-sm"
          >
            <option value="">All Stay Types</option>
            {STAY_GROUPS.filter(Boolean).map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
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

      {loading ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => <div key={n} className="h-80 animate-pulse rounded-2xl bg-hampi-200/40" />)}
        </div>
      ) : resorts.length === 0 ? (
        <div className="rounded-2xl border border-hampi-200 bg-white p-10 text-center">
          <p className="font-serif text-xl font-bold text-hampi-900">No stays match your filters</p>
          <p className="mt-1 text-xs text-hampi-700">
            Note: Filtering by a custom INR price shows stays that have a published per-night tariff.
          </p>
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
