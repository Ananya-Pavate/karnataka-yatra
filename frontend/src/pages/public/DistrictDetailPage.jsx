// ==============================================================================
// District Detail Page
// Shows district destinations, resorts, and nearby attractions within 100 km.
// ==============================================================================
import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../../api/client';
import DestinationCard from '../../components/cards/DestinationCard';
import ResortCard from '../../components/cards/ResortCard';
import SearchMap from '../../components/search/SearchMap';

export default function DistrictDetailPage() {
  const { name } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .get(`/districts/${encodeURIComponent(name)}`)
      .then((res) => setData(res.data))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [name]);

  if (loading) return <div className="mx-auto max-w-7xl px-4 py-16 text-center">Loading district...</div>;
  if (!data?.district) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center">
        <h1 className="font-serif text-2xl font-bold">District not found</h1>
        <Link to="/districts" className="mt-3 inline-block text-sm text-ghats-700 underline">
          Back to Karnataka Districts
        </Link>
      </div>
    );
  }

  const { district, destinations = [], resorts = [], nearbyDestinations = [] } = data;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-8 rounded-3xl bg-hampi-900 p-6 sm:p-8 text-white">
        <span className="rounded-full bg-mysore-400 px-3 py-0.5 text-xs font-bold text-hampi-900">
          {district.region}
        </span>
        <h1 className="mt-3 font-serif text-3xl sm:text-4xl font-bold">
          {district.district} District{' '}
          <span className="text-xl font-normal text-mysore-400">({district.name_kn})</span>
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-hampi-100">{district.description}</p>
      </div>

      <div className="mb-10">
        <SearchMap
          centerPoint={{
            name: district.district,
            name_kn: district.name_kn,
            district: district.district,
            region: district.region,
            latitude: district.latitude,
            longitude: district.longitude,
          }}
          destinations={[...destinations, ...nearbyDestinations]}
          resorts={resorts}
          heightClass="h-72"
        />
      </div>

      <section className="mb-10">
        <h2 className="font-serif text-2xl font-bold text-hampi-900 mb-4">
          Destinations in {district.district} ({destinations.length})
        </h2>
        {destinations.length === 0 ? (
          <p className="rounded-2xl border border-hampi-200 bg-white p-5 text-sm text-hampi-700">
            No seeded attractions directly inside {district.district} yet — explore nearby attractions within 100 km below!
          </p>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {destinations.map((d) => (
              <DestinationCard key={d._id} destination={d} />
            ))}
          </div>
        )}
      </section>

      {resorts.length > 0 && (
        <section className="mb-10">
          <h2 className="font-serif text-2xl font-bold text-hampi-900 mb-4">
            Resorts & Homestays in {district.district}
          </h2>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {resorts.map((r) => (
              <ResortCard key={r._id} resort={r} />
            ))}
          </div>
        </section>
      )}

      {nearbyDestinations.length > 0 && (
        <section>
          <h2 className="font-serif text-2xl font-bold text-hampi-900 mb-4">
            Nearby Karnataka Attractions (Within 100 km)
          </h2>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {nearbyDestinations.map((d) => (
              <DestinationCard key={d._id} destination={d} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
