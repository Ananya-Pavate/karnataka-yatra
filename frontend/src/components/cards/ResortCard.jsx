// ==============================================================================
// Stay / Resort Card Component
// Displays name, type/group, Sample listing label, nearest destination &
// Haversine distance, price per night, rating, amenities, photo/gradient,
// wishlist toggle, and "Book now" CTA.
// ==============================================================================
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MapPin, Star, Heart, ShieldCheck, Navigation } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { formatDisplayName } from '../../utils/formatters';
import { resolveStayImagery } from '../../utils/stayRepresentativeImages';

export default function ResortCard({ resort, budgetMatchLabel = '' }) {
  const { isWishlisted, toggleWishlist } = useAuth();
  const navigate = useNavigate();
  const saved = isWishlisted('resort', resort._id);

  const isBookable = resort.bookable === true && resort.listingStatus !== 'listed';
  const isListed = !isBookable;
  const isOsm = resort.source === 'OpenStreetMap';
  const isDemoListing = resort.isSampleListing === true;
  const hasPublicSource =
    isListed || isOsm || Boolean(resort.priceSourceNote) || Boolean(resort.priceSourceUrl);
  const canWishlist = typeof resort._id === 'string' && /^[0-9a-fA-F]{24}$/.test(resort._id);
  const hasVerifiedPrice =
    Number(resort.startingPricePerNight) > 0 && resort.priceSource !== 'estimate';
  const hasEstimatedPrice =
    !hasVerifiedPrice &&
    resort.priceSource === 'estimate' &&
    Number(resort.priceMin) > 0 &&
    Number(resort.priceMax) > 0;
  const hasRating = Number(resort.averageRating) > 0;

  const [imgFailed, setImgFailed] = useState(false);
  const imagery = resolveStayImagery(resort);

  const handleWishlist = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const res = await toggleWishlist('resort', resort._id);
    if (res?.requiresAuth) navigate('/login');
  };

  return (
    <Link
      to={`/resorts/${resort.slug}`}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-hampi-200 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
    >
      <div className="relative h-48 w-full shrink-0 overflow-hidden bg-stone-100">
        {!imgFailed && imagery.primaryUrl ? (
          <img
            src={imagery.primaryUrl}
            alt={imagery.alt}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
          />
        ) : (
          <div
            role="img"
            aria-label={imagery.alt}
            className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-hampi-800 via-ghats-800 to-hampi-900 p-4 text-center text-white"
          >
            <span className="font-serif text-base font-bold leading-snug">{resort.name}</span>
            <span className="mt-1 text-[11px] text-white/80">
              {resort.propertyType} • {resort.district}
            </span>
          </div>
        )}
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <span className="rounded-full bg-hampi-900/85 px-2.5 py-0.5 text-[11px] font-semibold text-mysore-400">
            {resort.propertyType}
          </span>
          {isDemoListing ? (
            <span className="rounded-full bg-mysore-400 px-2 py-0.5 text-[10px] font-bold text-hampi-900">
              {resort.sampleLabel || 'Demo listing - sample data'}
            </span>
          ) : isListed ? (
            <span className="rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold text-hampi-800">
              {isOsm ? 'OSM Listing' : 'Public Listing'}
            </span>
          ) : (
            <span className="rounded-full bg-ghats-700/90 px-2 py-0.5 text-[10px] font-bold text-white">
              {isOsm ? 'Public Source • Bookable' : 'Owner Managed'}
            </span>
          )}
        </div>

        {!imgFailed && imagery.isRepresentative && (
          <span className="absolute bottom-2.5 right-3 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-white">
            Representative image
          </span>
        )}
        {!imgFailed && imagery.tier === 'real' && imagery.credit && (
          <a
            href={imagery.sourceUrl || '#'}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="absolute bottom-2.5 right-3 max-w-[55%] truncate rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-medium text-white underline hover:bg-black/85"
            title={`Photo: ${imagery.credit} (${imagery.license})`}
          >
            Photo: {imagery.credit} ({imagery.license})
          </a>
        )}

        {canWishlist && (
          <button
            type="button"
            onClick={handleWishlist}
            aria-label={`Save ${resort.name} to wishlist`}
            className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-hampi-900 shadow hover:bg-white"
          >
            <Heart className={`h-4 w-4 ${saved ? 'fill-red-500 text-red-500' : ''}`} />
          </button>
        )}

        {typeof resort.distanceKm === 'number' && Number.isFinite(resort.distanceKm) && (
          <span className="absolute bottom-2.5 left-3 flex items-center gap-1 rounded-full bg-ghats-700/90 px-2.5 py-0.5 text-[10px] font-bold text-white">
            <Navigation className="h-3 w-3" />
            {resort.distanceKm > 15
              ? `Stays nearby (${resort.distanceKm} km away)`
              : resort.distancePlaceName
              ? `${resort.distanceKm} km from ${formatDisplayName(resort.distancePlaceName)}`
              : `${resort.distanceKm} km away`}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-serif text-lg font-bold text-hampi-900 group-hover:text-hampi-700">
            {resort.name}
          </h3>
          {hasRating && (
            <span className="flex items-center gap-1 rounded-lg bg-mysore-100 px-2 py-0.5 text-xs font-bold text-hampi-900 shrink-0">
              <Star className="h-3.5 w-3.5 fill-mysore-500 text-mysore-500" />
              {resort.averageRating}
            </span>
          )}
        </div>

        <p className="mt-1 flex items-center gap-1 text-xs text-hampi-700">
          <MapPin className="h-3.5 w-3.5 text-hampi-500 shrink-0" />
          {resort.nearestDestinationName
            ? `Near ${formatDisplayName(resort.nearestDestinationName)} • ${resort.district}`
            : resort.destination?.name
            ? `Near ${formatDisplayName(resort.destination.name)} • ${resort.district}`
            : `${resort.district} • ${resort.region}`}
        </p>

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {isBookable ? (
            <span className="inline-flex items-center rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
              Available to Book
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-900">
              Booking Request
            </span>
          )}
          {budgetMatchLabel && (
            <span className="inline-flex items-center rounded-full bg-sky-50 border border-sky-200 px-2 py-0.5 text-[10px] font-bold text-sky-900">
              {budgetMatchLabel}
            </span>
          )}
        </div>

        {resort.amenities?.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1">
            {resort.amenities.slice(0, 3).map((am) => (
              <span key={am} className="rounded bg-hampi-50 px-2 py-0.5 text-[10px] font-medium text-hampi-700">
                {am}
              </span>
            ))}
          </div>
        )}

        {!isListed && resort.supportsPayAtProperty && (
          <p className="mt-2 flex items-center gap-1 text-[10px] font-semibold text-ghats-700">
            <ShieldCheck className="h-3 w-3" /> Pay at Property available
          </p>
        )}

        {hasPublicSource && (
          <p className="mt-2 text-[10px] text-hampi-600">
            Details from public sources. Confirm with the property.
            {resort.priceSourceNote ? ` Price source: ${resort.priceSourceNote}.` : ''}
          </p>
        )}

        <div className="mt-auto flex items-end justify-between gap-2 border-t border-hampi-100 pt-3 mt-3">
          <div className="min-w-0">
            {hasVerifiedPrice ? (
              <>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                    Verified
                  </span>
                  {resort.priceSourceUrl && (
                    <a
                      href={resort.priceSourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="text-[10px] font-semibold text-ghats-700 underline hover:text-ghats-900"
                    >
                      Source
                    </a>
                  )}
                </div>
                <div className="mt-0.5">
                  <span className="text-base font-bold text-hampi-900">
                    ₹{Number(resort.startingPricePerNight).toLocaleString('en-IN')}
                  </span>
                  <span className="text-xs text-hampi-700"> / night</span>
                </div>
              </>
            ) : hasEstimatedPrice ? (
              <>
                <span className="text-sm font-bold text-hampi-900 block">
                  Est. ₹{Number(resort.priceMin).toLocaleString('en-IN')} to ₹
                  {Number(resort.priceMax).toLocaleString('en-IN')} / night
                </span>
                <span className="text-[10px] text-hampi-600 block leading-snug">
                  Estimate. Final price confirmed when the booking is approved.
                </span>
              </>
            ) : (
              <>
                <span className="text-xs font-bold text-hampi-800 block">Price on request</span>
                <span className="text-[10px] text-hampi-600 block">Price confirmed after approval</span>
              </>
            )}
          </div>
          <span className="shrink-0 rounded-xl bg-hampi-900 px-3.5 py-1.5 text-xs font-bold text-mysore-400 group-hover:bg-hampi-700">
            Book now
          </span>
        </div>
      </div>
    </Link>
  );
}
