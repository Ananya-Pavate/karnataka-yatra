// ==============================================================================
// Karnataka Cultural Festival Calendar Page
// Mysuru Dasara, Hampi Utsav, Bengaluru Karaga, Kadalekai Parishe, Kambala, etc.
// ==============================================================================
import { useState, useEffect } from 'react';
import { Calendar, Sparkles } from 'lucide-react';
import api from '../../api/client';
import ImageWithFallback from '../../components/common/ImageWithFallback';

export default function FestivalsPage() {
  const [festivals, setFestivals] = useState([]);
  const [region, setRegion] = useState('');

  useEffect(() => {
    const query = region ? `?region=${encodeURIComponent(region)}` : '';
    api
      .get(`/content/festivals${query}`)
      .then((res) => setFestivals(res.data.festivals || []))
      .catch(() => setFestivals([]));
  }, [region]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-ghats-700">Living Heritage</p>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-hampi-900">
            Karnataka Festival Calendar
          </h1>
          <p className="mt-2 text-sm text-hampi-700">
            Time your visit around royal Dasara processions, stone-temple dance festivals, and coastal folk races.
          </p>
        </div>

        <select
          value={region}
          onChange={(e) => setRegion(e.target.value)}
          className="rounded-xl border border-hampi-200 bg-white px-4 py-2 text-sm font-semibold text-hampi-900"
        >
          <option value="">All Regions</option>
          {['Coastal', 'Malnad', 'North Karnataka', 'Old Mysore', 'Bengaluru region'].map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {festivals.map((fest) => (
          <div key={fest._id} className="overflow-hidden rounded-3xl border border-hampi-200 bg-white shadow-sm flex flex-col">
            <div className="relative h-48">
              <ImageWithFallback
                src={fest.image}
                title={fest.name}
                subtitle={fest.cityOrDistrict}
                region={fest.region}
                alt={`${fest.name} festival in ${fest.cityOrDistrict}, Karnataka`}
                className="h-full w-full object-cover"
              />
              <span className="absolute left-3 top-3 flex items-center gap-1 rounded-full bg-hampi-900/90 px-3 py-1 text-xs font-bold text-mysore-400">
                <Calendar className="h-3.5 w-3.5" /> {fest.month}
              </span>
            </div>
            <div className="p-5 flex-1 flex flex-col">
              <span className="text-[11px] font-bold uppercase text-ghats-700">
                {fest.cityOrDistrict} • {fest.region}
              </span>
              <h2 className="mt-1 font-serif text-xl font-bold text-hampi-900">
                {fest.name} {fest.name_kn && <span className="text-sm font-normal text-hampi-700">({fest.name_kn})</span>}
              </h2>
              <p className="mt-1 text-xs font-semibold text-mysore-700">{fest.typicalDates}</p>
              <p className="mt-2 text-xs text-hampi-700 leading-relaxed">{fest.description}</p>
              <div className="mt-auto pt-4 flex flex-wrap gap-1.5">
                {(fest.highlights || []).map((hl) => (
                  <span key={hl} className="flex items-center gap-1 rounded-full bg-mysore-100/70 px-2.5 py-0.5 text-[10px] font-semibold text-hampi-900">
                    <Sparkles className="h-2.5 w-2.5 text-mysore-700" /> {hl}
                  </span>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
