// ==============================================================================
// Destination Card Component
// Displays English + Kannada name, region/category, Haversine distance badge,
// budget/season tags, and wishlist toggle.
// ==============================================================================
import { Link, useNavigate } from 'react-router-dom';
import { MapPin, Heart, Star, Navigation, LocateFixed } from 'lucide-react';
import ImageWithFallback from '../common/ImageWithFallback';
import { useAuth } from '../../context/AuthContext';
import { useUserLocation } from '../../context/LocationContext';
import { formatDisplayName } from '../../utils/formatters';
import { haversineKm, formatDistanceKm } from '../../utils/distance';

export default function DestinationCard({ destination, referencePlaceName = '' }) {
  const { isWishlisted, toggleWishlist } = useAuth();
  const { userLocation } = useUserLocation();
  const navigate = useNavigate();
  const saved = isWishlisted('destination', destination._id);

  const userDistKm =
    typeof destination.userDistanceKm === 'number'
      ? destination.userDistanceKm
      : userLocation
      ? haversineKm(
          userLocation.latitude,
          userLocation.longitude,
          destination.latitude,
          destination.longitude
        )
      : null;

  const handleWishlist = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const res = await toggleWishlist('destination', destination._id);
    if (res?.requiresAuth) {
      navigate('/login');
    }
  };

  return (
    <Link
      to={`/destinations/${destination.slug}`}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-hampi-200 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
    >
      <div className="relative h-48 shrink-0 overflow-hidden bg-hampi-100">
        <ImageWithFallback
          src={destination.image}
          title={destination.name}
          subtitle={destination.name_kn}
          region={destination.region}
          alt={destination.imageAlt || `${destination.name} in ${destination.district}, Karnataka`}
          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
        />
        <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/65 to-transparent" />
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <span className="rounded-full bg-hampi-900/85 px-2.5 py-0.5 text-[11px] font-semibold text-mysore-400 backdrop-blur-sm">
            {destination.region}
          </span>
          <span className="rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-semibold text-hampi-900">
            {destination.category}
          </span>
          {destination.isOffbeat && destination.category !== 'Offbeat' && (
            <span className="rounded-full bg-ghats-700 px-2.5 py-0.5 text-[11px] font-bold text-white">
              Offbeat
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleWishlist}
          aria-label={`Save ${destination.name} to wishlist`}
          className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-hampi-900 shadow hover:bg-white"
        >
          <Heart className={`h-4 w-4 ${saved ? 'fill-red-500 text-red-500' : ''}`} />
        </button>

        {typeof destination.distanceKm === 'number' && destination.distanceKm > 0 ? (
          <span className="absolute bottom-2.5 left-3 flex items-center gap-1 rounded-full bg-ghats-700/95 px-2.5 py-0.5 text-[11px] font-bold text-white shadow">
            <Navigation className="h-3 w-3" />
            {referencePlaceName
              ? `${formatDistanceKm(destination.distanceKm)} from ${formatDisplayName(referencePlaceName)}`
              : `${formatDistanceKm(destination.distanceKm)} away`}
          </span>
        ) : typeof userDistKm === 'number' ? (
          <span
            title={`Straight-line distance (Haversine) from ${userLocation?.label || 'your location'}`}
            className="absolute bottom-2.5 left-3 flex items-center gap-1 rounded-full bg-hampi-900/90 px-2.5 py-0.5 text-[11px] font-bold text-mysore-400 shadow backdrop-blur-sm"
          >
            <LocateFixed className="h-3 w-3" />
            {formatDistanceKm(userDistKm)} straight-line
          </span>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="font-serif text-lg font-bold text-hampi-900 group-hover:text-hampi-700">
              {formatDisplayName(destination.name)}
            </h3>
            <p className="text-xs font-medium text-ghats-700">{destination.name_kn}</p>
          </div>
          <span className="flex items-center gap-1 rounded-lg bg-mysore-100 px-2 py-0.5 text-xs font-bold text-hampi-900">
            <Star className="h-3.5 w-3.5 fill-mysore-500 text-mysore-500" />
            {destination.averageRating || 4.5}
          </span>
        </div>

        <p className="mt-2 line-clamp-2 text-xs text-hampi-700 leading-relaxed">
          {destination.short_description}
        </p>

        <div className="mt-auto flex items-center justify-between border-t border-hampi-100 pt-3 mt-4 text-xs text-hampi-700">
          <span className="flex items-center gap-1 font-medium">
            <MapPin className="h-3.5 w-3.5 text-hampi-500" /> {destination.district}
          </span>
          <span className="rounded-md bg-hampi-50 px-2 py-0.5 font-semibold capitalize">
            {destination.best_season} • {destination.budget_level}
          </span>
        </div>
      </div>
    </Link>
  );
}
