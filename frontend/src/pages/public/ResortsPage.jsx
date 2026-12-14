// ==============================================================================
// Resorts Listing Page
// Combines Region (All / North Karnataka / South Karnataka), Destination
// selector, Stay Type, Search Text, and Customised INR Budget Filter.
// ==============================================================================
import { useState, useEffect } from 'react';
import api from '../../api/client';
import ResortCard from '../../components/cards/ResortCard';
import CustomBudgetFilter from '../../components/filters/CustomBudgetFilter';
import { formatDisplayName } from '../../utils/formatters';

const REGIONS = ['', 'North Karnataka', 'South Karnataka'];
const STAY_GROUPS = ['', 'Resorts', 'Hotels', 'Homestays', 'Budget stays'];

export default function ResortsPage() {
  const [resorts, setResorts] = useState([]);
  const [destinationsList, setDestinationsList] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [region, setRegion] = useState('');
  const [destinationSlug, setDestinationSlug] = useState('');
  const [stayGroup, setStayGroup] = useState('');
  const [minBudget, setMinBudget] = useState('');
  const [maxBudget, setMaxBudget] = useState('');
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);

  const hasBudgetFilter = minBudget !== '' || maxBudget !== '';

  // Load destinations for the selected region so the Destination filter stays region-accurate
  useEffect(() => {
    const params = new URLSearchParams();
    if (region) params.set('region', region);
    params.set('limit', '300');
    api
      .get(`/destinations?${params.toString()}`)
      .then((res) => {
        const list = (res.data.destinations || []).sort((a, b) => a.name.localeCompare(b.name));
        setDestinationsList(list);
        if (destinationSlug && !list.some((d) => d.slug === destinationSlug)) {
          setDestinationSlug('');
        }
      })
      .catch(() => setDestinationsList([]));
  }, [region]);

  useEffect(() => {
    setPage(1);
  }, [region, destinationSlug, stayGroup, minBudget, maxBudget, q]);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (region) params.set('region', region);
    if (destinationSlug) params.set('destinationSlug', destinationSlug);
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
  }, [region, destinationSlug, stayGroup, minBudget, maxBudget, q, page]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-8">
        <p className="text-xs font-bold uppercase tracking-wider text-ghats-700">Karnataka Stays Directory</p>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold text-hampi-900">
          Resorts, Hotels, Homestays &amp; Guesthouses
        </h1>
        {total > 0 && (
          <p className="mt-1 text-xs text-hampi-700">
            Showing {resorts.length} of {total.toLocaleString('en-IN')} matching stay{total === 1 ? '' : 's'}
            {region ? ` in ${region}` : ' across North & South Karnataka'}.
          </p>
        )}
      </div>

      <div className="mb-8 space-y-4 rounded-2xl border border-hampi-200 bg-white p-4 shadow-sm">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
            value={destinationSlug}
            onChange={(e) => setDestinationSlug(e.target.value)}
            aria-label="Filter stays by destination"
            className="rounded-xl border border-hampi-200 bg-hampi-50 px-3 py-2 text-sm"
          >
            <option value="">All Destinations{region ? ` (${region})` : ''}</option>
            {destinationsList.map((d) => (
              <option key={d.slug} value={d.slug}>
                {formatDisplayName(d.name)} ({d.district})
              </option>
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
          <p className="font-serif text-xl font-bold text-hampi-900">
            {hasBudgetFilter ? 'No stays found within your selected budget' : 'No stays match your filters'}
          </p>
          <p className="mt-1.5 text-xs text-hampi-700">
            {hasBudgetFilter
              ? 'Try widening your minimum or maximum INR budget per night, or clear the budget filter to view public-source listings too.'
              : 'Try selecting another destination, stay type, or region.'}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {hasBudgetFilter && (
              <button
                type="button"
                onClick={() => {
                  setMinBudget('');
                  setMaxBudget('');
                }}
                className="rounded-xl bg-hampi-900 px-4 py-2 text-xs font-bold text-mysore-400 hover:bg-hampi-700"
              >
                Adjust / Clear Budget
              </button>
            )}
            {(region || destinationSlug || stayGroup || q) && (
              <button
                type="button"
                onClick={() => {
                  setRegion('');
                  setDestinationSlug('');
                  setStayGroup('');
                  setQ('');
                  setMinBudget('');
                  setMaxBudget('');
                }}
                className="rounded-xl border border-hampi-300 px-4 py-2 text-xs font-semibold text-hampi-900 hover:bg-hampi-100"
              >
                Reset All Filters
              </button>
            )}
          </div>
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
