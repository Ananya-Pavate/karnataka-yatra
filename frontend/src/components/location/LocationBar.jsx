// ==============================================================================
// Current Location & Manual Location Entry Bar
// Requests Geolocation ONLY on explicit user click ("Use My Current Location"),
// and offers manual city / area / PIN code entry whenever permission is denied,
// unavailable, or user prefers entering a starting location.
// ==============================================================================
import { useState } from 'react';
import { LocateFixed, MapPin, Search, X, Loader2 } from 'lucide-react';
import { useUserLocation } from '../../context/LocationContext';

export default function LocationBar({ compact = false, className = '' }) {
  const {
    userLocation,
    status,
    errorMsg,
    requestCurrentLocation,
    setManualLocation,
    clearLocation,
  } = useUserLocation();

  const [showManual, setShowManual] = useState(false);
  const [manualInput, setManualInput] = useState('');

  const manualVisible = showManual || status === 'denied' || status === 'unavailable';
  const isBusy = status === 'locating';

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    const res = await setManualLocation(manualInput);
    if (res?.ok) {
      setManualInput('');
      setShowManual(false);
    }
  };

  return (
    <div
      className={`rounded-2xl border border-hampi-200 bg-white shadow-sm ${
        compact ? 'p-3' : 'p-4'
      } ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isBusy}
            onClick={requestCurrentLocation}
            className="inline-flex items-center gap-1.5 rounded-xl bg-ghats-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-ghats-900 disabled:opacity-60"
          >
            {isBusy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <LocateFixed className="h-3.5 w-3.5" />
            )}
            {isBusy ? 'Detecting location...' : 'Use My Current Location'}
          </button>

          <button
            type="button"
            onClick={() => setShowManual((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-hampi-200 bg-hampi-50 px-3 py-2 text-xs font-semibold text-hampi-900 transition hover:bg-hampi-100"
          >
            <Search className="h-3.5 w-3.5 text-hampi-600" />
            {userLocation ? 'Change Location' : 'Enter City / PIN Code'}
          </button>
        </div>

        {userLocation ? (
          <div className="flex items-center gap-2 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs text-emerald-950">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-ghats-700" />
            <span className="font-semibold">
              From: <strong>{userLocation.label}</strong>
            </span>
            <button
              type="button"
              onClick={clearLocation}
              aria-label="Clear selected location"
              className="rounded-full p-0.5 text-emerald-800 hover:bg-emerald-200/70"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <span className="text-[11px] text-hampi-600">
            Allow location or enter a city/PIN to calculate distances &amp; sort nearest places first.
          </span>
        )}
      </div>

      {errorMsg && (
        <p className="mt-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-1.5 text-xs font-medium text-amber-950">
          {errorMsg}
        </p>
      )}

      {manualVisible && (
        <form onSubmit={handleManualSubmit} className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
            placeholder="Enter city, area, or 6-digit PIN code (e.g. Bengaluru, Hubballi, 560001)"
            aria-label="Enter city, area, or PIN code"
            className="flex-1 rounded-xl border border-hampi-200 bg-hampi-50/50 px-3.5 py-2 text-xs sm:text-sm text-hampi-900 focus:border-ghats-700 focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={isBusy || manualInput.trim().length < 2}
            className="rounded-xl bg-hampi-900 px-4 py-2 text-xs font-bold text-mysore-400 hover:bg-hampi-700 disabled:opacity-50"
          >
            Set Location
          </button>
        </form>
      )}
    </div>
  );
}
