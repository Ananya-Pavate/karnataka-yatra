// ==============================================================================
// Browse by District Page (All 31 Karnataka Districts)
// ==============================================================================
import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Building2, Compass } from 'lucide-react';
import api from '../../api/client';

const REGIONS = ['All', 'Coastal', 'Malnad', 'North Karnataka', 'Old Mysore', 'Bengaluru region'];

export default function DistrictsPage() {
  const [districts, setDistricts] = useState([]);
  const [regionFilter, setRegionFilter] = useState('All');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/districts')
      .then((res) => setDistricts(res.data.districts || []))
      .catch(() => setDistricts([]))
      .finally(() => setLoading(false));
  }, []);

  const filtered =
    regionFilter === 'All'
      ? districts
      : districts.filter((d) => d.region === regionFilter);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-8">
        <p className="text-xs font-bold uppercase tracking-wider text-ghats-700">Complete State Coverage</p>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold text-hampi-900">
          Browse Karnataka by District
        </h1>
        <p className="mt-2 text-sm text-hampi-700">
          Select any district to explore its attractions, resorts, and nearby places within 100 km.
        </p>
      </div>

      {/* Region Chips */}
      <div className="mb-6 flex flex-wrap gap-2">
        {REGIONS.map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setRegionFilter(r)}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold border transition ${
              regionFilter === r
                ? 'bg-hampi-900 text-mysore-400 border-hampi-900'
                : 'bg-white text-hampi-700 border-hampi-200 hover:bg-hampi-100'
            }`}
          >
            {r}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-36 animate-pulse rounded-2xl bg-hampi-200/40" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((dist) => (
            <Link
              key={dist.district}
              to={`/districts/${encodeURIComponent(dist.district)}`}
              className="group rounded-2xl border border-hampi-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-mysore-500 hover:shadow-md"
            >
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="font-serif text-xl font-bold text-hampi-900 group-hover:text-hampi-700">
                    {dist.district}
                  </h2>
                  <p className="text-xs font-medium text-ghats-700">{dist.name_kn}</p>
                </div>
                <span className="rounded-full bg-hampi-100 px-2.5 py-0.5 text-[11px] font-semibold text-hampi-900">
                  {dist.region}
                </span>
              </div>

              <p className="mt-2.5 line-clamp-2 text-xs text-hampi-700">{dist.description}</p>

              <div className="mt-4 flex items-center gap-4 border-t border-hampi-100 pt-3 text-xs font-semibold text-hampi-700">
                <span className="flex items-center gap-1">
                  <Compass className="h-3.5 w-3.5 text-ghats-500" /> {dist.destinationCount} Destinations
                </span>
                <span className="flex items-center gap-1">
                  <Building2 className="h-3.5 w-3.5 text-mysore-700" /> {dist.resortCount} Resorts
                </span>
                <span className="ml-auto flex items-center gap-1 text-hampi-900">
                  <MapPin className="h-3.5 w-3.5" /> Open →
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
