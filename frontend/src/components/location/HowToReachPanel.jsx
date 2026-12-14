// ==============================================================================
// How to Reach – Interactive Navigation & Multi-Mode Directions Panel
// Supports Driving / Car, Two-wheeler, Walking, Cycling (via OpenStreetMap OSRM),
// and Public Transport (external journey planners), with Leaflet route polyline,
// alternative routes, turn-by-turn steps, toll/ferry notes, and external map links.
// ==============================================================================
import { useState, useEffect, useMemo } from 'react';
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Popup,
  Polyline,
  useMap,
} from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Car,
  Bike,
  Footprints,
  Bus,
  Navigation,
  LocateFixed,
  Search,
  ExternalLink,
  AlertTriangle,
  Route,
  ChevronDown,
  ChevronUp,
  Loader2,
  MapPin,
  Info,
  Ship,
  ReceiptIndianRupee,
} from 'lucide-react';
import api from '../../api/client';
import { useUserLocation } from '../../context/LocationContext';
import { formatDisplayName } from '../../utils/formatters';
import { formatDistanceKm, formatDurationMinutes, haversineKm } from '../../utils/distance';

const TRAVEL_MODES = [
  { id: 'driving', label: 'Driving / Car', icon: Car },
  { id: 'two_wheeler', label: 'Two-wheeler', icon: Bike },
  { id: 'walking', label: 'Walking', icon: Footprints },
  { id: 'cycling', label: 'Cycling', icon: Bike },
  { id: 'transit', label: 'Public Transport', icon: Bus },
];

function FitRouteBounds({ start, end, geometry }) {
  const map = useMap();

  useEffect(() => {
    const pts = [];
    if (Array.isArray(geometry) && geometry.length > 1) {
      pts.push(...geometry);
    } else {
      if (start) pts.push([start.latitude, start.longitude]);
      if (end) pts.push([end.latitude, end.longitude]);
    }
    if (pts.length >= 2) {
      map.fitBounds(pts, { padding: [36, 36], maxZoom: 14 });
    } else if (pts.length === 1) {
      map.setView(pts[0], 11);
    }
  }, [map, start?.latitude, start?.longitude, end?.latitude, end?.longitude, geometry]);

  return null;
}

export default function HowToReachPanel({
  target,
  mainDestination,
  onResetToMain,
}) {
  const {
    userLocation,
    status,
    errorMsg,
    requestCurrentLocation,
    setManualLocation,
    clearLocation,
  } = useUserLocation();

  const [mode, setMode] = useState('driving');
  const [directions, setDirections] = useState(null);
  const [selectedRouteIdx, setSelectedRouteIdx] = useState(0);
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [routeError, setRouteError] = useState('');
  const [showSteps, setShowSteps] = useState(true);
  const [showManualInput, setShowManualInput] = useState(false);
  const [manualQuery, setManualQuery] = useState('');

  const targetName = formatDisplayName(target?.name || '');
  const isNearbyTarget =
    Boolean(mainDestination?.slug) && Boolean(target?.slug) && target.slug !== mainDestination.slug;
  const isBusyLocating = status === 'locating';
  const manualVisible = showManualInput || status === 'denied' || status === 'unavailable';

  const fallbackStraightKm = useMemo(() => {
    if (!userLocation || !target) return null;
    return haversineKm(
      userLocation.latitude,
      userLocation.longitude,
      target.latitude,
      target.longitude
    );
  }, [userLocation, target]);

  // Fetch multi-mode OSRM directions whenever start location, target, or mode changes
  useEffect(() => {
    if (
      !userLocation ||
      !target ||
      !Number.isFinite(target.latitude) ||
      !Number.isFinite(target.longitude)
    ) {
      setDirections(null);
      setRouteError('');
      return undefined;
    }

    let active = true;
    setLoadingRoute(true);
    setRouteError('');
    setSelectedRouteIdx(0);

    api
      .get(
        `/location/directions?fromLat=${encodeURIComponent(
          userLocation.latitude
        )}&fromLon=${encodeURIComponent(userLocation.longitude)}&toLat=${encodeURIComponent(
          target.latitude
        )}&toLon=${encodeURIComponent(target.longitude)}&mode=${encodeURIComponent(mode)}`
      )
      .then((res) => {
        if (!active) return;
        setDirections(res.data);
      })
      .catch((err) => {
        if (!active) return;
        setDirections(null);
        setRouteError(
          err.response?.data?.message ||
            'Unable to fetch turn-by-turn directions right now. You can open the route directly in Google Maps or OpenStreetMap below.'
        );
      })
      .finally(() => {
        if (active) setLoadingRoute(false);
      });

    return () => {
      active = false;
    };
  }, [
    userLocation?.latitude,
    userLocation?.longitude,
    target?.latitude,
    target?.longitude,
    mode,
  ]);

  const routes = directions?.routes || [];
  const activeRoute = routes[selectedRouteIdx] || routes[0] || null;
  const straightKm = directions?.straightLineKm ?? fallbackStraightKm;

  const externalLinks = directions?.externalLinks || (userLocation && target
    ? {
        googleMaps: `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
          `${userLocation.latitude},${userLocation.longitude}`
        )}&destination=${encodeURIComponent(
          `${target.latitude},${target.longitude}`
        )}&travelmode=${mode === 'walking' ? 'walking' : mode === 'cycling' ? 'bicycling' : mode === 'transit' ? 'transit' : 'driving'}`,
        openStreetMap: `https://www.openstreetmap.org/directions?route=${encodeURIComponent(
          `${userLocation.latitude},${userLocation.longitude};${target.latitude},${target.longitude}`
        )}`,
        ksrtcPortal: 'https://ksrtc.in',
        irctcPortal: 'https://www.irctc.co.in',
      }
    : target
    ? {
        googleMaps: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
          `${target.latitude},${target.longitude}`
        )}`,
        openStreetMap: `https://www.openstreetmap.org/?mlat=${encodeURIComponent(
          target.latitude
        )}&mlon=${encodeURIComponent(target.longitude)}#map=13/${target.latitude}/${target.longitude}`,
        ksrtcPortal: 'https://ksrtc.in',
        irctcPortal: 'https://www.irctc.co.in',
      }
    : null);

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    const res = await setManualLocation(manualQuery);
    if (res?.ok) {
      setManualQuery('');
      setShowManualInput(false);
    }
  };

  if (!target || !Number.isFinite(target.latitude) || !Number.isFinite(target.longitude)) {
    return null;
  }

  return (
    <section
      id="how-to-reach-navigation"
      className="rounded-2xl border border-hampi-200 bg-white p-5 sm:p-6 shadow-sm space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-ghats-700">
            Navigation &amp; Directions
          </p>
          <h2 className="font-serif text-2xl font-bold text-hampi-900">
            How to Reach {targetName}
          </h2>
          {isNearbyTarget && (
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ghats-800">
              <span>
                Showing directions to nearby attraction <strong>{targetName}</strong> ({target.district}).
              </span>
              <button
                type="button"
                onClick={onResetToMain}
                className="font-bold underline hover:text-hampi-900"
              >
                Switch back to {formatDisplayName(mainDestination.name)}
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={isBusyLocating}
            onClick={requestCurrentLocation}
            className="inline-flex items-center gap-1.5 rounded-xl bg-ghats-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-ghats-900 disabled:opacity-60"
          >
            {isBusyLocating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <LocateFixed className="h-3.5 w-3.5" />
            )}
            {isBusyLocating ? 'Locating...' : 'Use Current Location'}
          </button>
          <button
            type="button"
            onClick={() => setShowManualInput((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-hampi-200 bg-hampi-50 px-3 py-2 text-xs font-semibold text-hampi-900 hover:bg-hampi-100"
          >
            <Search className="h-3.5 w-3.5 text-hampi-600" />
            {userLocation ? 'Change Start' : 'Enter Starting City / PIN'}
          </button>
        </div>
      </div>

      {/* Starting Location Status & Manual Fallback */}
      {userLocation ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-xs text-emerald-950">
          <span className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-ghats-700 shrink-0" />
            <span>
              Starting point: <strong>{userLocation.label}</strong> →{' '}
              <strong>{targetName}</strong>
            </span>
          </span>
          <button
            type="button"
            onClick={clearLocation}
            className="font-semibold text-emerald-800 underline hover:text-emerald-950"
          >
            Clear
          </button>
        </div>
      ) : (
        <div className="rounded-xl border border-hampi-200 bg-hampi-50/60 p-3.5 text-xs text-hampi-800">
          Click <strong>Use Current Location</strong> (with your permission) or enter a starting city, area, or 6-digit PIN code to calculate routes and turn-by-turn directions. Your precise location is used only for this session and is never stored permanently.
        </div>
      )}

      {errorMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {manualVisible && (
        <form onSubmit={handleManualSubmit} className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={manualQuery}
            onChange={(e) => setManualQuery(e.target.value)}
            placeholder="Starting city, area, or 6-digit PIN code (e.g. Bengaluru, Mysuru, 560001)"
            aria-label="Enter starting city, area, or PIN code for directions"
            className="flex-1 rounded-xl border border-hampi-200 bg-hampi-50/50 px-3.5 py-2 text-xs sm:text-sm text-hampi-900 focus:border-ghats-700 focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={isBusyLocating || manualQuery.trim().length < 2}
            className="rounded-xl bg-hampi-900 px-4 py-2 text-xs font-bold text-mysore-400 hover:bg-hampi-700 disabled:opacity-50"
          >
            Calculate Route
          </button>
        </form>
      )}

      {/* 5 Travel Modes Switcher */}
      <div className="flex flex-wrap gap-2">
        {TRAVEL_MODES.map((m) => {
          const Icon = m.icon;
          const active = mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                active
                  ? 'border-hampi-900 bg-hampi-900 text-mysore-400 shadow-sm'
                  : 'border-hampi-200 bg-white text-hampi-800 hover:bg-hampi-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {m.label}
            </button>
          );
        })}
      </div>

      {/* Route Metrics, Alternatives & External Transit Notice */}
      {userLocation && (
        <div className="space-y-4">
          {loadingRoute ? (
            <div className="flex items-center gap-2 rounded-xl border border-hampi-200 bg-hampi-50/60 p-4 text-xs font-semibold text-hampi-800">
              <Loader2 className="h-4 w-4 animate-spin text-ghats-700" />
              Calculating {TRAVEL_MODES.find((m) => m.id === mode)?.label} route to {targetName}...
            </div>
          ) : mode === 'transit' ? (
            <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-4 space-y-3">
              <div className="flex items-start gap-2 text-xs text-sky-950">
                <Bus className="h-4 w-4 shrink-0 text-sky-700 mt-0.5" />
                <div>
                  <p className="font-bold">Public Transport Journey Planning</p>
                  <p className="mt-1 leading-relaxed">
                    {directions?.notice ||
                      'Live bus and rail schedules are provided via external transit planners. Choose a journey planner below for KSRTC buses, trains, or multi-modal transit routes.'}
                  </p>
                  {typeof straightKm === 'number' && (
                    <p className="mt-1.5 text-[11px] font-semibold text-sky-900">
                      Straight-line distance (Haversine reference): {formatDistanceKm(straightKm)}
                    </p>
                  )}
                </div>
              </div>
              {externalLinks && (
                <div className="flex flex-wrap gap-2">
                  <a
                    href={externalLinks.googleMaps}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-hampi-900 px-3.5 py-2 text-xs font-bold text-mysore-400 hover:bg-hampi-700"
                  >
                    Google Maps Transit <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  <a
                    href={externalLinks.ksrtcPortal}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-hampi-300 bg-white px-3.5 py-2 text-xs font-semibold text-hampi-900 hover:bg-hampi-50"
                  >
                    KSRTC Buses <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  <a
                    href={externalLinks.irctcPortal}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-hampi-300 bg-white px-3.5 py-2 text-xs font-semibold text-hampi-900 hover:bg-hampi-50"
                  >
                    IRCTC Trains <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              )}
            </div>
          ) : activeRoute ? (
            <div className="space-y-3">
              {/* Alternative Route Selector */}
              {routes.length > 1 && (
                <div className="flex flex-wrap gap-2">
                  {routes.map((rt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedRouteIdx(idx)}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                        selectedRouteIdx === idx
                          ? 'border-ghats-700 bg-ghats-700 text-white'
                          : 'border-hampi-200 bg-hampi-50 text-hampi-800 hover:bg-hampi-100'
                      }`}
                    >
                      {rt.label}: {formatDistanceKm(rt.distanceKm)} •{' '}
                      {formatDurationMinutes(rt.durationMinutes)}
                    </button>
                  ))}
                </div>
              )}

              {/* Active Route Summary Card */}
              <div className="rounded-2xl border border-hampi-200 bg-hampi-50/70 p-4 space-y-2.5">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl bg-white p-3 border border-hampi-100">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-hampi-600">
                      Road / Route Distance
                    </p>
                    <p className="mt-0.5 text-lg font-bold text-hampi-900">
                      {formatDistanceKm(activeRoute.distanceKm)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white p-3 border border-hampi-100">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-hampi-600">
                      Estimated Duration
                    </p>
                    <p className="mt-0.5 text-lg font-bold text-ghats-800">
                      {formatDurationMinutes(activeRoute.durationMinutes)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white p-3 border border-hampi-100">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-hampi-600">
                      Straight-Line (Haversine)
                    </p>
                    <p className="mt-0.5 text-lg font-bold text-hampi-700">
                      {typeof straightKm === 'number' ? formatDistanceKm(straightKm) : '—'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs text-hampi-800">
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <Route className="h-3.5 w-3.5 text-ghats-700" />
                    Suggested route: <strong>{activeRoute.summary}</strong>
                  </span>
                  {activeRoute.hasTollHint && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-950">
                      <ReceiptIndianRupee className="h-3 w-3" /> May include toll highway
                    </span>
                  )}
                  {activeRoute.hasFerry && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-bold text-sky-950">
                      <Ship className="h-3 w-3" /> Includes ferry crossing
                    </span>
                  )}
                </div>

                <p className="flex items-start gap-1.5 text-[11px] text-hampi-600">
                  <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 text-hampi-500" />
                  <span>
                    {directions?.trafficDisclaimer ||
                      'Estimated travel time based on OpenStreetMap road data (not live traffic).'}
                    {directions?.modeNote ? ` ${directions.modeNote}` : ''}
                    {directions?.provider ? ` Provider: ${directions.provider}.` : ''}
                  </span>
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
              {routeError ||
                `Turn-by-turn ${mode} route data is currently unavailable from OpenStreetMap for this stretch.`}
              {typeof straightKm === 'number' && (
                <span className="block mt-1 font-semibold">
                  Straight-line distance (Haversine): {formatDistanceKm(straightKm)}
                </span>
              )}
            </div>
          )}

          {/* Interactive Route Map */}
          <div className="overflow-hidden rounded-2xl border border-hampi-200">
            <MapContainer
              center={[target.latitude, target.longitude]}
              zoom={9}
              scrollWheelZoom={false}
              className="h-72 sm:h-80 w-full z-0"
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <FitRouteBounds
                start={userLocation}
                end={target}
                geometry={activeRoute?.geometry}
              />

              {/* Alternative routes drawn subtly behind active route */}
              {routes.map((rt, idx) =>
                idx !== selectedRouteIdx && rt.geometry?.length > 1 ? (
                  <Polyline
                    key={`alt-${idx}`}
                    positions={rt.geometry}
                    pathOptions={{ color: '#94a3b8', weight: 4, opacity: 0.7, dashArray: '6 8' }}
                  />
                ) : null
              )}

              {/* Selected active route polyline */}
              {activeRoute?.geometry?.length > 1 && (
                <Polyline
                  positions={activeRoute.geometry}
                  pathOptions={{ color: '#1F4D3A', weight: 5, opacity: 0.92 }}
                />
              )}

              {/* Starting Location Marker */}
              <CircleMarker
                center={[userLocation.latitude, userLocation.longitude]}
                radius={8}
                pathOptions={{ color: '#1d4ed8', fillColor: '#3b82f6', fillOpacity: 0.95 }}
              >
                <Popup>
                  <strong>Start:</strong> {userLocation.label}
                </Popup>
              </CircleMarker>

              {/* Destination Marker */}
              <CircleMarker
                center={[target.latitude, target.longitude]}
                radius={9}
                pathOptions={{ color: '#7c2d12', fillColor: '#F5C451', fillOpacity: 0.95 }}
              >
                <Popup>
                  <strong>Destination:</strong> {targetName}
                </Popup>
              </CircleMarker>
            </MapContainer>
          </div>

          {/* Turn-by-Turn Directions */}
          {activeRoute?.steps?.length > 0 && (
            <div className="rounded-2xl border border-hampi-200 bg-white">
              <button
                type="button"
                onClick={() => setShowSteps((v) => !v)}
                className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-bold text-hampi-900 hover:bg-hampi-50 rounded-2xl"
              >
                <span className="flex items-center gap-1.5">
                  <Navigation className="h-4 w-4 text-ghats-700" />
                  Turn-by-Turn Directions ({activeRoute.steps.length} steps)
                </span>
                {showSteps ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
              {showSteps && (
                <ol className="max-h-72 overflow-y-auto divide-y divide-hampi-100 border-t border-hampi-100 px-4 py-2 text-xs">
                  {activeRoute.steps.map((st, idx) => (
                    <li key={idx} className="flex items-start justify-between gap-3 py-2">
                      <div>
                        <span className="font-semibold text-hampi-900">
                          {idx + 1}. {st.instruction}
                        </span>
                        {st.roadName && !st.instruction.includes(st.roadName) && (
                          <span className="block text-[11px] text-hampi-600">{st.roadName}</span>
                        )}
                      </div>
                      {st.distanceKm > 0 && (
                        <span className="shrink-0 font-mono text-[11px] text-hampi-600">
                          {formatDistanceKm(st.distanceKm)}
                        </span>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}
        </div>
      )}

      {/* External Navigation Apps (Works on Desktop & Opens Native Maps on Android) */}
      {externalLinks && (
        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-hampi-100">
          <a
            href={externalLinks.googleMaps}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-hampi-900 px-4 py-2 text-xs font-bold text-mysore-400 hover:bg-hampi-700"
          >
            <Navigation className="h-3.5 w-3.5" /> Open in Google Maps
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <a
            href={externalLinks.openStreetMap}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-hampi-200 bg-hampi-50 px-4 py-2 text-xs font-semibold text-hampi-900 hover:bg-hampi-100"
          >
            Open in OpenStreetMap
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      )}
    </section>
  );
}
