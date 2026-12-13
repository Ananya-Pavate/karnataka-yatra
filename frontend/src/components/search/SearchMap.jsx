// ==============================================================================
// Interactive Leaflet (OpenStreetMap) Search & Destination Map
// Highlights the searched place and plots nearby attractions & resorts.
// ==============================================================================
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from 'react-leaflet';

const isValidCoordPair = (lat, lon) =>
  typeof lat === 'number' &&
  typeof lon === 'number' &&
  Number.isFinite(lat) &&
  Number.isFinite(lon) &&
  lat >= -90 &&
  lat <= 90 &&
  lon >= -180 &&
  lon <= 180 &&
  !(lat === 0 && lon === 0);

function RecenterMap({ center, zoom }) {
  const map = useMap();
  useEffect(() => {
    if (center && Array.isArray(center) && center.length === 2) {
      map.setView(center, zoom, { animate: true });
    }
  }, [center, zoom, map]);
  return null;
}

export default function SearchMap({
  centerPoint,
  destinations = [],
  resorts = [],
  heightClass = 'h-80 sm:h-96',
}) {
  const defaultCenter = [14.5204, 75.7224]; // Central Karnataka
  const center =
    centerPoint?.latitude && centerPoint?.longitude
      ? [centerPoint.latitude, centerPoint.longitude]
      : destinations[0]?.latitude
      ? [destinations[0].latitude, destinations[0].longitude]
      : defaultCenter;

  const zoom = centerPoint ? 9 : 7;

  return (
    <div className={`overflow-hidden rounded-2xl border border-hampi-200 bg-white shadow-sm ${heightClass}`}>
      <MapContainer center={center} zoom={zoom} scrollWheelZoom={false} className="h-full w-full">
        <RecenterMap center={center} zoom={zoom} />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {/* Highlighted Searched Center Point */}
        {centerPoint?.latitude && centerPoint?.longitude && (
          <CircleMarker
            center={[centerPoint.latitude, centerPoint.longitude]}
            radius={11}
            pathOptions={{
              color: '#3E2723',
              weight: 3,
              fillColor: '#F5C451',
              fillOpacity: 0.95,
            }}
          >
            <Popup>
              <div className="text-xs">
                <p className="font-bold text-hampi-900">
                  Searched: {centerPoint.name} {centerPoint.name_kn ? `(${centerPoint.name_kn})` : ''}
                </p>
                <p className="text-hampi-700">
                  {centerPoint.district} • {centerPoint.region}
                </p>
              </div>
            </Popup>
          </CircleMarker>
        )}

        {/* Destinations (Western Ghats Green Pins) */}
        {destinations
          .filter((dest) => isValidCoordPair(dest?.latitude, dest?.longitude))
          .map((dest) => (
          <CircleMarker
            key={dest._id || dest.slug}
            center={[dest.latitude, dest.longitude]}
            radius={7}
            pathOptions={{
              color: '#1B4332',
              weight: 2,
              fillColor: '#2D6A4F',
              fillOpacity: 0.85,
            }}
          >
            <Popup>
              <div className="text-xs space-y-1">
                <p className="font-bold text-hampi-900">
                  {dest.name} ({dest.name_kn})
                </p>
                <p className="text-hampi-700">
                  {dest.category} • {dest.district}
                  {typeof dest.distanceKm === 'number' && dest.distanceKm > 0
                    ? ` • ${dest.distanceKm} km away`
                    : ''}
                </p>
                <Link
                  to={`/destinations/${dest.slug}`}
                  className="inline-block font-semibold text-ghats-700 underline"
                >
                  View Destination →
                </Link>
              </div>
            </Popup>
          </CircleMarker>
        ))}

        {/* Approved Resorts (Terracotta Pins) */}
        {resorts
          .filter((resort) => isValidCoordPair(resort?.latitude, resort?.longitude))
          .map((resort) => (
          <CircleMarker
            key={resort._id || resort.slug}
            center={[resort.latitude, resort.longitude]}
            radius={7}
            pathOptions={{
              color: '#6D3B22',
              weight: 2,
              fillColor: '#C2410C',
              fillOpacity: 0.88,
            }}
          >
            <Popup>
              <div className="text-xs space-y-1">
                <p className="font-bold text-hampi-900">{resort.name}</p>
                <p className="text-hampi-700">
                  {resort.propertyType} • ₹{resort.startingPricePerNight?.toLocaleString('en-IN')}/night
                </p>
                <Link
                  to={`/resorts/${resort.slug}`}
                  className="inline-block font-semibold text-hampi-700 underline"
                >
                  Book Resort →
                </Link>
              </div>
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  );
}
