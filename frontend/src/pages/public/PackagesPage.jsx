// ==============================================================================
// Tour Packages & Day-by-Day Itineraries Page
// ==============================================================================
import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Check } from 'lucide-react';
import api from '../../api/client';
import ImageWithFallback from '../../components/common/ImageWithFallback';
import BudgetEstimator from '../../components/common/BudgetEstimator';

export default function PackagesPage() {
  const [packages, setPackages] = useState([]);
  const [selectedPkg, setSelectedPkg] = useState(null);

  useEffect(() => {
    api
      .get('/content/packages')
      .then((res) => {
        const list = res.data.packages || [];
        setPackages(list);
        if (list.length > 0) setSelectedPkg(list[0]);
      })
      .catch(() => setPackages([]));
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-8">
        <p className="text-xs font-bold uppercase tracking-wider text-ghats-700">Curated Journeys</p>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold text-hampi-900">
          Karnataka Tour Packages & Itineraries
        </h1>
      </div>

      <div className="grid gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          {packages.map((pkg) => (
            <div
              key={pkg._id}
              onClick={() => setSelectedPkg(pkg)}
              className={`cursor-pointer overflow-hidden rounded-3xl border bg-white shadow-sm transition ${
                selectedPkg?._id === pkg._id ? 'border-hampi-900 ring-2 ring-mysore-400/50' : 'border-hampi-200'
              }`}
            >
              <div className="grid sm:grid-cols-5">
                <div className="sm:col-span-2 h-52 sm:h-auto">
                  <ImageWithFallback
                    src={pkg.image}
                    title={pkg.title}
                    subtitle={pkg.region}
                    region={pkg.region}
                    alt={`${pkg.title} itinerary in Karnataka`}
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="sm:col-span-3 p-5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between text-xs font-semibold text-ghats-700">
                      <span>{pkg.region}</span>
                      <span className="flex items-center gap-1"><Calendar className="h-3.5 w-3.5" /> {pkg.durationDays}D / {pkg.durationNights}N</span>
                    </div>
                    <h2 className="mt-1 font-serif text-xl font-bold text-hampi-900">{pkg.title}</h2>
                    <p className="mt-2 text-xs text-hampi-700">{pkg.summary}</p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {(pkg.inclusions || []).map((inc) => (
                        <span key={inc} className="flex items-center gap-1 rounded-full bg-ghats-50 px-2.5 py-0.5 text-[11px] font-medium text-ghats-900">
                          <Check className="h-3 w-3 text-ghats-500" /> {inc}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-hampi-100 pt-3">
                    <p className="text-lg font-bold text-hampi-900">
                      ₹{pkg.pricePerPersonInr.toLocaleString('en-IN')}{' '}
                      <span className="text-xs font-normal text-hampi-700">/ person</span>
                    </p>
                    <Link
                      to="/contact"
                      className="rounded-xl bg-hampi-900 px-4 py-2 text-xs font-bold text-mysore-400"
                    >
                      Enquire / Customize
                    </Link>
                  </div>
                </div>
              </div>

              {selectedPkg?._id === pkg._id && pkg.itinerary?.length > 0 && (
                <div className="border-t border-hampi-100 bg-hampi-50/70 p-5 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-hampi-900">Day-by-Day Itinerary</h3>
                  {pkg.itinerary.map((day) => (
                    <div key={day.day} className="rounded-xl bg-white p-3 border border-hampi-200/70">
                      <p className="text-xs font-bold text-hampi-900">Day {day.day}: {day.title}</p>
                      <ul className="mt-1 list-disc pl-5 text-xs text-hampi-700 space-y-0.5">
                        {day.activities.map((act, i) => (
                          <li key={i}>{act}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        <aside className="space-y-6">
          <div className="lg:sticky lg:top-24">
            <BudgetEstimator
              destinationName={selectedPkg?.title || 'Karnataka Package'}
              defaultDays={selectedPkg?.durationDays || 3}
            />
          </div>
        </aside>
      </div>
    </div>
  );
}
