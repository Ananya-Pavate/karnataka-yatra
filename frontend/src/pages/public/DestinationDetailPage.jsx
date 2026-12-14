// ==============================================================================
// Destination Detail Page
// Photo gallery, Kannada + English title, best time, how to reach (air/rail/road),
// local food, nearby attractions, Leaflet map, Open-Meteo weather widget,
// area resorts, Budget Estimator, and Reviews.
// ==============================================================================
import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Plane,
  Train,
  Car,
  Utensils,
  Calendar,
  MapPin,
  Star,
  Heart,
  Camera,
  ChevronLeft,
  ChevronRight,
  X,
  PlayCircle,
  ExternalLink,
  Clock,
  Navigation,
  Route,
  BookOpen,
  Landmark,
  Trees,
  Sparkles,
  Compass,
  ShieldCheck,
} from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useUserLocation } from '../../context/LocationContext';
import ImageWithFallback from '../../components/common/ImageWithFallback';
import WeatherWidget from '../../components/common/WeatherWidget';
import BudgetEstimator from '../../components/common/BudgetEstimator';
import SearchMap from '../../components/search/SearchMap';
import DestinationCard from '../../components/cards/DestinationCard';
import ResortCard from '../../components/cards/ResortCard';
import CustomBudgetFilter from '../../components/filters/CustomBudgetFilter';
import LocationBar from '../../components/location/LocationBar';
import HowToReachPanel from '../../components/location/HowToReachPanel';
import { formatDisplayName } from '../../utils/formatters';
import { haversineKm, formatDistanceKm, formatDurationMinutes } from '../../utils/distance';

const STAY_GROUPS = ['All', 'Resorts', 'Hotels', 'Homestays', 'Budget stays'];

export default function DestinationDetailPage() {
  const { slug } = useParams();
  const { user, isWishlisted, toggleWishlist } = useAuth();
  const { userLocation, requestCurrentLocation } = useUserLocation();
  const [payload, setPayload] = useState(null);
  const [loading, setLoading] = useState(true);
  const [routeInfo, setRouteInfo] = useState(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [directionTarget, setDirectionTarget] = useState(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviewBookingId, setReviewBookingId] = useState('');
  const [completedBookings, setCompletedBookings] = useState([]);
  const [reviewMsg, setReviewMsg] = useState('');
  const [lightboxIndex, setLightboxIndex] = useState(null);

  // Where-to-stay filters & sort state
  // Order of operations: backend selects nearby stays by DISTANCE ONLY first (5->10->15->25 km);
  // frontend applies type/budget/rating filters to that nearby list without ever widening the radius.
  const [stayTypeFilter, setStayTypeFilter] = useState('All');
  const [stayBudget, setStayBudget] = useState('');
  const [hideUnpricedStays, setHideUnpricedStays] = useState(false);
  const [stayRatingFilter, setStayRatingFilter] = useState(0);
  const [staySort, setStaySort] = useState('distance');

  const loadDetail = async () => {
    setLoading(true);
    try {
      const { data } = await api.get(`/destinations/${slug}`);
      setPayload(data);
    } catch {
      setPayload(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setDirectionTarget(null);
    loadDetail();
  }, [slug]);

  const openHowToReach = (targetPlace) => {
    if (targetPlace) setDirectionTarget(targetPlace);
    if (!userLocation) {
      requestCurrentLocation();
    }
    setTimeout(() => {
      const el = document.getElementById('how-to-reach-navigation');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  useEffect(() => {
    const dest = payload?.destination;
    if (!userLocation || !dest || !Number.isFinite(dest.latitude) || !Number.isFinite(dest.longitude)) {
      setRouteInfo(null);
      return undefined;
    }

    let active = true;
    const straightLineKm = haversineKm(
      userLocation.latitude,
      userLocation.longitude,
      dest.latitude,
      dest.longitude
    );
    setRouteInfo({
      straightLineKm,
      roadDistanceKm: null,
      drivingDurationMinutes: null,
      roadSource: null,
    });
    setRouteLoading(true);

    api
      .get(
        `/location/route?fromLat=${encodeURIComponent(userLocation.latitude)}&fromLon=${encodeURIComponent(
          userLocation.longitude
        )}&toLat=${encodeURIComponent(dest.latitude)}&toLon=${encodeURIComponent(dest.longitude)}`
      )
      .then((res) => {
        if (!active) return;
        setRouteInfo({
          straightLineKm: res.data.straightLineKm ?? straightLineKm,
          roadDistanceKm: res.data.roadDistanceKm ?? null,
          drivingDurationMinutes: res.data.drivingDurationMinutes ?? null,
          roadSource: res.data.roadSource || null,
        });
      })
      .catch(() => {
        // Keep straight-line Haversine distance cleanly if routing service is unavailable
      })
      .finally(() => {
        if (active) setRouteLoading(false);
      });

    return () => {
      active = false;
    };
  }, [userLocation, payload?.destination?._id]);

  useEffect(() => {
    if (lightboxIndex === null) return undefined;
    const totalPhotos =
      (payload?.destination?.photoCredits?.length || payload?.destination?.gallery?.length || 1);
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setLightboxIndex(null);
      if (e.key === 'ArrowRight') setLightboxIndex((i) => (i + 1) % totalPhotos);
      if (e.key === 'ArrowLeft') setLightboxIndex((i) => (i - 1 + totalPhotos) % totalPhotos);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, payload]);

  useEffect(() => {
    if (user?.role !== 'customer') {
      setCompletedBookings([]);
      setReviewBookingId('');
      return;
    }
    Promise.all([api.get('/bookings/my'), api.get('/reviews/my-bookings')])
      .then(([bkRes, revRes]) => {
        const reviewedSet = new Set(revRes.data.bookingIds || []);
        const eligible = (bkRes.data.bookings || []).filter(
          (b) => b.status === 'completed' && !reviewedSet.has(String(b._id))
        );
        setCompletedBookings(eligible);
        if (eligible[0]) setReviewBookingId(eligible[0]._id);
      })
      .catch(() => setCompletedBookings([]));
  }, [user]);

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    setReviewMsg('');
    try {
      const { data } = await api.post('/reviews', {
        targetType: 'destination',
        destinationId: payload.destination._id,
        bookingId: reviewBookingId,
        rating,
        comment,
      });
      setComment('');
      setReviewMsg(data.message || 'Thank you! Your review has been published.');
      setCompletedBookings((prev) => prev.filter((b) => String(b._id) !== String(reviewBookingId)));
      loadDetail();
    } catch (err) {
      setReviewMsg(err.response?.data?.message || 'Unable to post review.');
    }
  };

  if (loading) {
    return <div className="mx-auto max-w-7xl px-4 py-16 text-center">Loading destination...</div>;
  }

  if (!payload?.destination) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center">
        <h1 className="font-serif text-3xl font-bold text-hampi-900">Destination not found</h1>
        <Link to="/destinations" className="mt-4 inline-block text-sm font-semibold text-ghats-700 underline">
          Back to all destinations
        </Link>
      </div>
    );
  }

  const { destination, weather, nearbyDestinations = [], nearbyResorts = [], reviews = [] } = payload;
  const saved = isWishlisted('destination', destination._id);
  const displayName = formatDisplayName(destination.name);

  // Build deduplicated photo gallery combining photoCredits + gallery + main image
  const galleryPhotos = (() => {
    const map = new Map();
    if (Array.isArray(destination.photoCredits)) {
      destination.photoCredits.forEach((pc) => {
        if (pc?.url && !map.has(pc.url)) {
          map.set(pc.url, {
            url: pc.url,
            photographer: pc.photographer || 'Wikimedia Commons',
            sourceUrl: pc.sourceUrl || '',
            license: pc.license || 'Open Licence',
          });
        }
      });
    }
    if (Array.isArray(destination.gallery)) {
      destination.gallery.forEach((url) => {
        if (url && !map.has(url)) {
          map.set(url, { url, photographer: '', sourceUrl: '', license: '' });
        }
      });
    }
    if (destination.image && !map.has(destination.image)) {
      map.set(destination.image, {
        url: destination.image,
        photographer: '',
        sourceUrl: '',
        license: '',
      });
    }
    return [...map.values()];
  })();

  const activePhoto =
    lightboxIndex !== null && galleryPhotos[lightboxIndex] ? galleryPhotos[lightboxIndex] : null;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {/* Lightbox Modal for Photo Gallery */}
      {activePhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${displayName} photo gallery viewer`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setLightboxIndex(null)}
        >
          <div
            className="relative w-full max-w-4xl rounded-2xl bg-stone-950 p-3 sm:p-4 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-mysore-400">
                {displayName} • Photo {lightboxIndex + 1} of {galleryPhotos.length}
              </span>
              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                aria-label="Close gallery"
                className="rounded-full bg-white/15 p-1.5 hover:bg-white/25"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="relative flex items-center justify-center overflow-hidden rounded-xl bg-black">
              <ImageWithFallback
                src={activePhoto.url}
                title={displayName}
                subtitle={destination.name_kn}
                region={destination.region}
                alt={`${displayName} gallery image ${lightboxIndex + 1}`}
                className="max-h-[72vh] w-full object-contain"
              />
              {galleryPhotos.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous photo"
                    onClick={() =>
                      setLightboxIndex((i) => (i - 1 + galleryPhotos.length) % galleryPhotos.length)
                    }
                    className="absolute left-2 rounded-full bg-black/60 p-2 text-white hover:bg-black/85"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next photo"
                    onClick={() => setLightboxIndex((i) => (i + 1) % galleryPhotos.length)}
                    className="absolute right-2 rounded-full bg-black/60 p-2 text-white hover:bg-black/85"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}
            </div>

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/75">
              <span>
                {activePhoto.photographer
                  ? `Photo: ${activePhoto.photographer} (${activePhoto.license || 'Open Licence'})`
                  : `${displayName}, ${destination.district}`}
              </span>
              {activePhoto.sourceUrl && activePhoto.sourceUrl.startsWith('http') && (
                <a
                  href={activePhoto.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-mysore-400 underline"
                >
                  Source <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Hero Banner (Large Main Photograph — Clickable to Open Lightbox) */}
      <div className="relative overflow-hidden rounded-3xl bg-hampi-900 text-white shadow-xl">
        <button
          type="button"
          onClick={() => setLightboxIndex(0)}
          aria-label={`Open ${displayName} full photo gallery`}
          className="block w-full text-left focus:outline-none"
        >
          <ImageWithFallback
            src={destination.image}
            title={displayName}
            subtitle={destination.name_kn}
            region={destination.region}
            alt={destination.imageAlt || `${displayName} in ${destination.district}, Karnataka`}
            className="h-80 sm:h-[26rem] lg:h-[30rem] w-full object-cover opacity-85 transition duration-500 hover:scale-[1.01]"
          />
        </button>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-hampi-900 via-hampi-900/25 to-transparent" />
        <div className="absolute bottom-0 left-0 right-0 p-6 sm:p-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex flex-wrap gap-2 mb-2">
              <span className="rounded-full bg-mysore-400 px-3 py-0.5 text-xs font-bold text-hampi-900">
                {destination.region}
              </span>
              <span className="rounded-full bg-white/20 backdrop-blur px-3 py-0.5 text-xs font-semibold">
                {destination.category}
              </span>
              {galleryPhotos.length > 1 && (
                <button
                  type="button"
                  onClick={() => setLightboxIndex(0)}
                  className="inline-flex items-center gap-1 rounded-full bg-black/55 px-3 py-0.5 text-xs font-semibold text-white backdrop-blur hover:bg-black/75"
                >
                  <Camera className="h-3.5 w-3.5 text-mysore-400" /> {galleryPhotos.length} Photos
                </button>
              )}
            </div>
            <h1 className="font-serif text-3xl sm:text-5xl font-bold">
              {displayName}{' '}
              <span className="text-xl sm:text-2xl font-normal text-mysore-400">
                ({destination.name_kn})
              </span>
            </h1>
            <p className="mt-1 flex items-center gap-2 text-sm text-hampi-100">
              <MapPin className="h-4 w-4 text-mysore-400" /> {destination.district} District, Karnataka
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openHowToReach(destination)}
              className="flex items-center gap-2 rounded-full bg-mysore-400 px-4 py-2 text-xs font-bold text-hampi-900 shadow hover:bg-mysore-300"
            >
              <Navigation className="h-4 w-4" />
              How to Reach
            </button>
            <button
              type="button"
              onClick={() => toggleWishlist('destination', destination._id)}
              className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-bold text-hampi-900 shadow hover:bg-hampi-100"
            >
              <Heart className={`h-4 w-4 ${saved ? 'fill-red-500 text-red-500' : ''}`} />
              {saved ? 'Saved in Wishlist' : 'Save Place'}
            </button>
          </div>
        </div>
      </div>

      {/* Distance from User's Current Location & Location Picker */}
      <section className="mt-6 space-y-3">
        <LocationBar compact />
        {userLocation && routeInfo && (
          <div className="rounded-2xl border border-ghats-200 bg-emerald-50/70 p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-ghats-800">
                  Distance from {userLocation.label} to {displayName}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-4 text-sm text-hampi-900">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <Navigation className="h-4 w-4 text-ghats-700" />
                    Straight-line (Haversine):{' '}
                    <strong>{formatDistanceKm(routeInfo.straightLineKm)}</strong>
                  </span>
                  {routeInfo.roadDistanceKm !== null ? (
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <Route className="h-4 w-4 text-hampi-800" />
                      Road distance: <strong>{formatDistanceKm(routeInfo.roadDistanceKm)}</strong>
                      {routeInfo.drivingDurationMinutes ? (
                        <span className="text-xs font-normal text-hampi-700">
                          (approx. {formatDurationMinutes(routeInfo.drivingDurationMinutes)} drive)
                        </span>
                      ) : null}
                    </span>
                  ) : routeLoading ? (
                    <span className="text-xs text-hampi-600">Calculating road route...</span>
                  ) : (
                    <span className="text-xs text-hampi-600">
                      Road routing temporarily unavailable — showing accurate straight-line distance.
                    </span>
                  )}
                </div>
              </div>
              {routeInfo.roadSource && (
                <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-semibold text-hampi-700 border border-hampi-200">
                  Route: {routeInfo.roadSource}
                </span>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Main Content + Sidebar */}
      <div className="mt-8 grid gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-8">
          {/* Detailed Destination Information */}
          <section className="rounded-2xl border border-hampi-200 bg-white p-6 shadow-sm space-y-6">
            <div>
              <h2 className="flex items-center gap-2 font-serif text-2xl font-bold text-hampi-900">
                <BookOpen className="h-5 w-5 text-ghats-700" /> Overview &amp; Introduction
              </h2>
              <div className="mt-3 space-y-3 text-sm sm:text-base leading-relaxed text-hampi-700">
                {String(
                  destination.details?.overview ||
                    destination.detailed_description ||
                    destination.short_description
                )
                  .split(/\n\n+/)
                  .map((para, idx) => (
                    <p key={idx}>{para}</p>
                  ))}
              </div>
            </div>

            {destination.details?.historyAndOrigin && (
              <div className="border-t border-hampi-100 pt-5">
                <h3 className="flex items-center gap-2 font-serif text-xl font-bold text-hampi-900">
                  <Landmark className="h-5 w-5 text-mysore-700" /> Historical Background &amp; Origin
                </h3>
                <div className="mt-2.5 space-y-3 text-sm leading-relaxed text-hampi-700">
                  {destination.details.historyAndOrigin.split(/\n\n+/).map((para, idx) => (
                    <p key={idx}>{para}</p>
                  ))}
                </div>
              </div>
            )}

            {destination.details?.culturalSignificance && (
              <div className="border-t border-hampi-100 pt-5">
                <h3 className="flex items-center gap-2 font-serif text-xl font-bold text-hampi-900">
                  <Sparkles className="h-5 w-5 text-mysore-700" /> Cultural &amp; Historical Significance
                </h3>
                <div className="mt-2.5 space-y-3 text-sm leading-relaxed text-hampi-700">
                  {destination.details.culturalSignificance.split(/\n\n+/).map((para, idx) => (
                    <p key={idx}>{para}</p>
                  ))}
                </div>
              </div>
            )}

            {destination.details?.architectureAndLandmarks && (
              <div className="border-t border-hampi-100 pt-5">
                <h3 className="flex items-center gap-2 font-serif text-xl font-bold text-hampi-900">
                  <Landmark className="h-5 w-5 text-ghats-700" /> Architecture &amp; Important Landmarks
                </h3>
                <div className="mt-2.5 space-y-3 text-sm leading-relaxed text-hampi-700">
                  {destination.details.architectureAndLandmarks.split(/\n\n+/).map((para, idx) => (
                    <p key={idx}>{para}</p>
                  ))}
                </div>
              </div>
            )}

            {destination.details?.naturalFeatures && (
              <div className="border-t border-hampi-100 pt-5">
                <h3 className="flex items-center gap-2 font-serif text-xl font-bold text-hampi-900">
                  <Trees className="h-5 w-5 text-ghats-700" /> Natural Features, Landscape &amp; Surroundings
                </h3>
                <div className="mt-2.5 space-y-3 text-sm leading-relaxed text-hampi-700">
                  {destination.details.naturalFeatures.split(/\n\n+/).map((para, idx) => (
                    <p key={idx}>{para}</p>
                  ))}
                </div>
              </div>
            )}

            {Array.isArray(destination.details?.thingsToDo) &&
              destination.details.thingsToDo.length > 0 && (
                <div className="border-t border-hampi-100 pt-5">
                  <h3 className="flex items-center gap-2 font-serif text-xl font-bold text-hampi-900">
                    <Compass className="h-5 w-5 text-ghats-700" /> Things to Do &amp; Visitor Experiences
                  </h3>
                  <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-sm text-hampi-700">
                    {destination.details.thingsToDo.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

            <div className="grid gap-4 border-t border-hampi-100 pt-5 sm:grid-cols-2">
              <div className="rounded-xl bg-hampi-50 p-4">
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-hampi-900">
                  <Clock className="h-4 w-4 text-ghats-700" /> Recommended Visit Duration
                </h3>
                <p className="mt-1.5 text-xs sm:text-sm text-hampi-700">
                  {destination.details?.recommendedDuration || 'Half day to 1 day (suggested)'}
                </p>
              </div>
              <div className="rounded-xl bg-hampi-50 p-4">
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-hampi-900">
                  <Calendar className="h-4 w-4 text-ghats-700" /> Best Season ({destination.best_season})
                </h3>
                <p className="mt-1.5 text-xs sm:text-sm text-hampi-700">
                  {destination.best_time_notes || `Ideal during ${destination.best_season} season.`}
                </p>
              </div>
            </div>

            {Array.isArray(destination.details?.visitorTips) &&
              destination.details.visitorTips.length > 0 && (
                <div className="border-t border-hampi-100 pt-5">
                  <h3 className="flex items-center gap-2 font-serif text-xl font-bold text-hampi-900">
                    <ShieldCheck className="h-5 w-5 text-ghats-700" /> Important Visitor Tips &amp; Local Guidelines
                  </h3>
                  <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-sm text-hampi-700">
                    {destination.details.visitorTips.map((tip, idx) => (
                      <li key={idx}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}

            {destination.details?.sourceUrl && (
              <p className="border-t border-hampi-100 pt-3 text-[11px] text-hampi-600">
                Reference source:{' '}
                <a
                  href={destination.details.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-ghats-700 underline"
                >
                  {destination.details.sourceName || 'Wikipedia'} <ExternalLink className="h-3 w-3" />
                </a>
              </p>
            )}
          </section>

          {/* Interactive Photo Gallery Section */}
          <section id="photo-gallery" className="rounded-2xl border border-hampi-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-serif text-2xl font-bold text-hampi-900">
                <Camera className="h-5 w-5 text-ghats-700" /> Photo Gallery
              </h2>
              <span className="text-xs font-semibold text-hampi-600">
                {galleryPhotos.length} photo{galleryPhotos.length === 1 ? '' : 's'} — click any image to enlarge
              </span>
            </div>

            {galleryPhotos.length > 0 && (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => setLightboxIndex(0)}
                  className="group relative block w-full overflow-hidden rounded-2xl bg-hampi-100 text-left"
                >
                  <ImageWithFallback
                    src={galleryPhotos[0].url}
                    title={displayName}
                    subtitle={`${destination.district}, Karnataka`}
                    region={destination.region}
                    alt={`${displayName} featured photograph`}
                    className="h-64 sm:h-80 w-full object-cover transition duration-500 group-hover:scale-[1.02]"
                  />
                  <span className="absolute bottom-3 right-3 rounded-full bg-black/65 px-3 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
                    View Full Gallery ({galleryPhotos.length})
                  </span>
                </button>

                {galleryPhotos.length > 1 && (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                    {galleryPhotos.map((photo, idx) => (
                      <button
                        key={photo.url + idx}
                        type="button"
                        onClick={() => setLightboxIndex(idx)}
                        className="group relative overflow-hidden rounded-xl border border-hampi-200 bg-hampi-50 focus:outline-none focus:ring-2 focus:ring-ghats-700"
                      >
                        <ImageWithFallback
                          src={photo.url}
                          title={displayName}
                          subtitle={`View ${idx + 1}`}
                          region={destination.region}
                          alt={`${displayName} thumbnail ${idx + 1}`}
                          className="h-28 w-full object-cover transition duration-300 group-hover:scale-105"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Optional Destination Videos Section (Only when suitable verified videos exist) */}
          {Array.isArray(destination.videos) && destination.videos.length > 0 && (
            <section id="destination-videos" className="rounded-2xl border border-hampi-200 bg-white p-6 shadow-sm">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 font-serif text-2xl font-bold text-hampi-900">
                  <PlayCircle className="h-5 w-5 text-ghats-700" /> Videos
                </h2>
                <span className="text-xs font-semibold text-hampi-600">
                  Official destination showcase
                </span>
              </div>
              <div className="grid gap-4 sm:grid-cols-1 md:grid-cols-2">
                {destination.videos.map((vid, idx) => (
                  <div key={vid.youtubeId || idx} className="overflow-hidden rounded-2xl border border-hampi-200 bg-hampi-50/40">
                    <div className="aspect-video w-full bg-black">
                      <iframe
                        title={vid.title || `${displayName} video ${idx + 1}`}
                        src={`https://www.youtube.com/embed/${encodeURIComponent(vid.youtubeId)}?rel=0`}
                        loading="lazy"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        className="h-full w-full border-0"
                      />
                    </div>
                    <div className="p-3">
                      <p className="text-xs font-bold text-hampi-900">{vid.title}</p>
                      {vid.source && <p className="mt-0.5 text-[11px] text-hampi-600">{vid.source}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Best Time & How to Reach */}
          <section className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-hampi-200 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2 text-ghats-700 font-bold text-sm">
                <Calendar className="h-4 w-4" /> Best Time to Visit ({destination.best_season})
              </div>
              <p className="mt-2 text-sm text-hampi-700">
                {destination.best_time_notes || `Ideal during ${destination.best_season} season.`}
              </p>
            </div>

            <div className="rounded-2xl border border-hampi-200 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2 text-hampi-900 font-bold text-sm">
                <Utensils className="h-4 w-4 text-mysore-700" /> Local Food Specialties
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {(destination.local_food || []).map((food) => (
                  <span
                    key={food}
                    className="rounded-full bg-hampi-100 px-3 py-1 text-xs font-semibold text-hampi-900"
                  >
                    {food}
                  </span>
                ))}
              </div>
            </div>
          </section>

          {/* Interactive How to Reach – Navigation & Multi-Mode Directions */}
          <HowToReachPanel
            target={directionTarget || destination}
            mainDestination={destination}
            onResetToMain={() => setDirectionTarget(destination)}
          />

          <section className="rounded-2xl border border-hampi-200 bg-white p-6 shadow-sm">
            <h2 className="font-serif text-xl font-bold text-hampi-900 mb-4">Travel Connections Overview</h2>
            <div className="grid gap-4 sm:grid-cols-3 text-sm">
              <div className="rounded-xl bg-hampi-50 p-3.5">
                <p className="flex items-center gap-1.5 font-bold text-hampi-900"><Plane className="h-4 w-4 text-hampi-500" /> By Air</p>
                <p className="mt-1 text-xs text-hampi-700">{destination.how_to_reach?.air || 'Bengaluru / Regional Airport'}</p>
              </div>
              <div className="rounded-xl bg-hampi-50 p-3.5">
                <p className="flex items-center gap-1.5 font-bold text-hampi-900"><Train className="h-4 w-4 text-ghats-700" /> By Rail</p>
                <p className="mt-1 text-xs text-hampi-700">{destination.how_to_reach?.rail || 'Nearest Karnataka Railway Junction'}</p>
              </div>
              <div className="rounded-xl bg-hampi-50 p-3.5">
                <p className="flex items-center gap-1.5 font-bold text-hampi-900"><Car className="h-4 w-4 text-mysore-700" /> By Road</p>
                <p className="mt-1 text-xs text-hampi-700">{destination.how_to_reach?.road || 'KSRTC & National Highways'}</p>
              </div>
            </div>
          </section>

          {/* Interactive Location Map */}
          <section>
            <h2 className="font-serif text-xl font-bold text-hampi-900 mb-3">Location & Nearby Map</h2>
            <SearchMap
              centerPoint={destination}
              destinations={nearbyDestinations}
              resorts={nearbyResorts}
              heightClass="h-80"
            />
          </section>

          {/* Reviews */}
          <section className="rounded-2xl border border-hampi-200 bg-white p-6 shadow-sm">
            <h2 className="font-serif text-xl font-bold text-hampi-900 mb-4">
              Traveler Reviews ({reviews.length})
            </h2>

            {user?.role === 'customer' ? (
              completedBookings.length > 0 ? (
                <form onSubmit={handleReviewSubmit} className="mb-6 rounded-xl bg-hampi-50 p-4 space-y-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="text-xs font-bold text-hampi-900">Verified Booking:</label>
                    <select
                      value={reviewBookingId}
                      onChange={(e) => setReviewBookingId(e.target.value)}
                      className="rounded-lg border border-hampi-200 bg-white px-2.5 py-1 text-xs"
                    >
                      {completedBookings.map((b) => (
                        <option key={b._id} value={b._id}>
                          {b.bookingCode} — {b.resort?.name || 'Stay'}
                        </option>
                      ))}
                    </select>
                    <label className="text-xs font-bold text-hampi-900">Rating:</label>
                    <select
                      value={rating}
                      onChange={(e) => setRating(Number(e.target.value))}
                      className="rounded-lg border border-hampi-200 bg-white px-2.5 py-1 text-xs"
                    >
                      {[5, 4, 3, 2, 1].map((r) => (
                        <option key={r} value={r}>{r} Stars</option>
                      ))}
                    </select>
                  </div>
                  <textarea
                    required
                    rows={2}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder={`Share tips from your trip to ${destination.name}...`}
                    className="w-full rounded-xl border border-hampi-200 bg-white p-2.5 text-sm"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-hampi-900 px-4 py-2 text-xs font-bold text-mysore-400"
                  >
                    Submit Review
                  </button>
                  {reviewMsg && <p className="text-xs text-ghats-700 font-semibold">{reviewMsg}</p>}
                </form>
              ) : (
                <p className="mb-4 text-xs text-hampi-700">
                  Only travelers with an unreviewed completed booking can post a verified review (1 review per booking).
                  {reviewMsg && <span className="ml-2 font-semibold text-ghats-700">{reviewMsg}</span>}
                </p>
              )
            ) : !user ? (
              <p className="mb-4 text-xs text-hampi-700">
                <Link to="/login" className="font-bold underline">Sign in</Link> as a traveler with a completed booking to leave a verified review.
              </p>
            ) : null}

            <div className="space-y-3">
              {reviews.length === 0 ? (
                <p className="text-sm text-hampi-700">Be the first verified traveler to review {destination.name}!</p>
              ) : (
                reviews.map((rev) => (
                  <div key={rev._id} className="border-b border-hampi-100 pb-3 last:border-none">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-hampi-900">
                        {rev.user?.name || 'Traveler'}
                        {rev.booking?.bookingCode && (
                          <span className="ml-1.5 rounded bg-ghats-50 px-1.5 py-0.5 text-[10px] font-semibold text-ghats-900">
                            {rev.booking.bookingCode}
                          </span>
                        )}
                      </span>
                      <span className="flex items-center gap-2 font-bold text-mysore-700">
                        <span className="font-normal text-[11px] text-hampi-600">
                          {new Date(rev.createdAt).toLocaleDateString('en-IN')}
                        </span>
                        <span className="flex items-center gap-1">
                          <Star className="h-3.5 w-3.5 fill-mysore-500 text-mysore-500" /> {rev.rating}
                        </span>
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-hampi-700">{rev.comment}</p>
                    {user && (user.role === 'customer' || user.role === 'resort_owner') && (
                      <button
                        type="button"
                        onClick={async () => {
                          const reason = window.prompt('Reason for reporting this review:') || 'Inappropriate content';
                          try {
                            const { data } = await api.post(`/reviews/${rev._id}/report`, { reason });
                            setReviewMsg(data.message || 'Review reported.');
                          } catch (err) {
                            setReviewMsg(err.response?.data?.message || 'Unable to report.');
                          }
                        }}
                        className="mt-1 text-[11px] font-semibold text-red-700 underline"
                      >
                        Report
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>
        </div>

        {/* Sidebar: Live Weather + Trip Budget Estimator */}
        <aside className="space-y-6">
          <div className="lg:sticky lg:top-24 space-y-6">
            <WeatherWidget weather={weather} placeName={displayName} />
            <BudgetEstimator
              defaultTier={destination.budget_level}
              destinationName={displayName}
            />
          </div>
        </aside>
      </div>

      {/* Where to stay section */}
      <section className="mt-12" id="where-to-stay">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-ghats-700">Accommodations</p>
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-hampi-900">
              Where to stay near {displayName}
            </h2>
            {payload.staySearchMeta?.noNearbyWithin25 ? (
              <p className="mt-1 text-xs font-medium text-amber-800">
                No stays within 25 km of {displayName}. Showing the closest ones.
              </p>
            ) : payload.staySearchMeta?.radiusWidenedForLowCount ? (
              <p className="mt-1 text-xs text-hampi-700">
                Showing stays within {payload.staySearchMeta.effectiveRadiusKm} km because fewer than 3 stays were listed closer to {displayName}.
                {payload.staySearchMeta.effectiveRadiusKm > 15 && (
                  <> Stays beyond 15 km are labeled <em>“Stays nearby (X km away)”</em>.</>
                )}
              </p>
            ) : (
              <p className="mt-1 text-xs text-hampi-700">
                Showing genuine stays within {payload.staySearchMeta?.effectiveRadiusKm || 5} km of {displayName}.
              </p>
            )}
          </div>

          <select
            value={staySort}
            onChange={(e) => setStaySort(e.target.value)}
            aria-label="Sort stays"
            className="rounded-xl border border-hampi-200 bg-white px-3.5 py-2 text-xs font-semibold text-hampi-900"
          >
            <option value="distance">Sort: Nearest First</option>
            <option value="price_asc">Sort: Price (Low to High)</option>
            <option value="price_desc">Sort: Price (High to Low)</option>
            <option value="rating">Sort: Highest Rated</option>
          </select>
        </div>

        {(() => {
          const budgetNum = stayBudget !== '' ? Number(stayBudget) : null;
          const hasBudgetLimit = Number.isFinite(budgetNum) && budgetNum > 0;
          const closestBeyond25 = payload.closestBeyond25 || [];
          const baseStayPool =
            payload.staySearchMeta?.noNearbyWithin25 && nearbyResorts.length === 0
              ? closestBeyond25
              : nearbyResorts;

          const getStayPricingState = (r) => {
            const verified = Number(r.startingPricePerNight);
            if (Number.isFinite(verified) && verified > 0 && r.priceSource !== 'estimate') {
              return { kind: 'verified', minPrice: verified, maxPrice: verified };
            }
            if (r.priceSource === 'estimate' && Number(r.priceMin) > 0 && Number(r.priceMax) > 0) {
              return { kind: 'estimate', minPrice: Number(r.priceMin), maxPrice: Number(r.priceMax) };
            }
            return { kind: 'none', minPrice: null, maxPrice: null };
          };

          const sortStayList = (list) =>
            [...list].sort((a, b) => {
              const pa = getStayPricingState(a);
              const pb = getStayPricingState(b);
              if (staySort === 'price_asc') {
                const aVal = pa.minPrice ?? Number.MAX_SAFE_INTEGER;
                const bVal = pb.minPrice ?? Number.MAX_SAFE_INTEGER;
                return aVal - bVal || (a.distanceKm ?? 0) - (b.distanceKm ?? 0);
              }
              if (staySort === 'price_desc') {
                return (pb.maxPrice || 0) - (pa.maxPrice || 0) || (a.distanceKm ?? 0) - (b.distanceKm ?? 0);
              }
              if (staySort === 'rating') {
                return (b.averageRating || 0) - (a.averageRating || 0) || (a.distanceKm ?? 0) - (b.distanceKm ?? 0);
              }
              return (a.distanceKm ?? Number.MAX_SAFE_INTEGER) - (b.distanceKm ?? Number.MAX_SAFE_INTEGER);
            });

          // Apply rating & distance validity first; separate priced (within budget) vs unpriced
          const ratingEligible = baseStayPool.filter(
            (r) =>
              (r.averageRating || 0) >= stayRatingFilter &&
              typeof r.distanceKm === 'number' &&
              Number.isFinite(r.distanceKm)
          );

          const passesBudgetOrUnpriced = (r) => {
            const p = getStayPricingState(r);
            if (!hasBudgetLimit) {
              if (hideUnpricedStays && p.kind === 'none') return false;
              return true;
            }
            if (p.kind === 'none') return !hideUnpricedStays;
            return p.minPrice <= budgetNum;
          };

          const allMatchingForCounts = ratingEligible.filter(passesBudgetOrUnpriced);
          const typeCounts = STAY_GROUPS.reduce((acc, grp) => {
            acc[grp] =
              grp === 'All'
                ? allMatchingForCounts.length
                : allMatchingForCounts.filter((s) => (s.stayGroup || 'Hotels') === grp).length;
            return acc;
          }, {});

          const typeFiltered = ratingEligible.filter((r) => {
            const group = r.stayGroup || 'Hotels';
            return stayTypeFilter === 'All' || group === stayTypeFilter;
          });

          const withinBudgetStays = sortStayList(
            typeFiltered.filter((r) => {
              const p = getStayPricingState(r);
              if (!hasBudgetLimit) return p.kind !== 'none';
              return p.kind !== 'none' && p.minPrice <= budgetNum;
            })
          );

          const unpricedStays = sortStayList(
            typeFiltered.filter((r) => getStayPricingState(r).kind === 'none')
          );

          const visibleUnpricedStays = hideUnpricedStays ? [] : unpricedStays;
          const totalVisible = withinBudgetStays.length + visibleUnpricedStays.length;

          return (
            <>
              {/* Stay Filter Chips + Custom Budget */}
              <div className="mb-6 space-y-3 rounded-2xl border border-hampi-200 bg-white p-4 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-hampi-700 mr-1">Type:</span>
                  {STAY_GROUPS.map((grp) => (
                    <button
                      key={grp}
                      type="button"
                      onClick={() => setStayTypeFilter(grp)}
                      className={`rounded-full px-3 py-1 font-semibold border transition ${
                        stayTypeFilter === grp
                          ? 'bg-hampi-900 text-mysore-400 border-hampi-900'
                          : 'bg-hampi-50 text-hampi-700 border-hampi-200 hover:bg-hampi-100'
                      }`}
                    >
                      {grp} ({typeCounts[grp] || 0})
                    </button>
                  ))}

                  <select
                    value={stayRatingFilter}
                    onChange={(e) => setStayRatingFilter(Number(e.target.value))}
                    className="ml-auto rounded-full border border-hampi-200 bg-hampi-50 px-3 py-1 font-semibold"
                  >
                    <option value={0}>Rating: Any</option>
                    <option value={4}>4.0+ Stars</option>
                    <option value={4.5}>4.5+ Stars</option>
                  </select>
                </div>

                <CustomBudgetFilter
                  budget={stayBudget}
                  onApply={(val) => setStayBudget(val)}
                  onClear={() => setStayBudget('')}
                  compact
                />

                <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-medium text-hampi-800 pt-1">
                  <input
                    type="checkbox"
                    checked={hideUnpricedStays}
                    onChange={(e) => setHideUnpricedStays(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-hampi-300 accent-hampi-900"
                  />
                  Hide stays without a listed price
                </label>
              </div>

              {/* Summary Line */}
              {hasBudgetLimit && (
                <p className="mb-4 text-xs font-semibold text-hampi-800">
                  {withinBudgetStays.length} {withinBudgetStays.length === 1 ? 'stay' : 'stays'} within ₹
                  {budgetNum.toLocaleString('en-IN')} / night.{' '}
                  {unpricedStays.length > 0 && (
                    <span>
                      {unpricedStays.length} more nearby {unpricedStays.length === 1 ? 'stay has' : 'stays have'} no listed price.
                    </span>
                  )}
                </p>
              )}

              {totalVisible === 0 ? (
                <div className="rounded-2xl border border-hampi-200 bg-white p-8 text-center">
                  <p className="font-serif text-xl font-bold text-hampi-900">
                    {hasBudgetLimit
                      ? `No stays found within ₹${budgetNum.toLocaleString('en-IN')} / night`
                      : `No accommodations found near ${displayName}`}
                  </p>
                  <p className="mt-1 text-xs text-hampi-700">
                    No genuine nearby stays match these filters near {displayName}.
                    {hasBudgetLimit
                      ? ' Try entering a higher budget or clearing the budget filter.'
                      : ' Try adjusting the filters above or contact our travel desk.'}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    {hasBudgetLimit && (
                      <button
                        type="button"
                        onClick={() => setStayBudget('')}
                        className="rounded-xl border border-hampi-300 px-4 py-2 text-xs font-semibold text-hampi-900 hover:bg-hampi-100"
                      >
                        Clear Budget
                      </button>
                    )}
                    <Link
                      to="/contact"
                      className="inline-block rounded-xl bg-hampi-900 px-5 py-2 text-xs font-bold text-mysore-400"
                    >
                      Contact Travel Desk
                    </Link>
                  </div>
                </div>
              ) : hasBudgetLimit ? (
                <div className="space-y-8">
                  {withinBudgetStays.length > 0 && (
                    <div>
                      <h3 className="font-serif text-xl font-bold text-hampi-900 mb-3">
                        Within your budget ({withinBudgetStays.length})
                      </h3>
                      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                        {withinBudgetStays.map((stay) => {
                          const p = getStayPricingState(stay);
                          return (
                            <ResortCard
                              key={stay._id}
                              resort={stay}
                              budgetMatchLabel={p.kind === 'estimate' ? 'Estimated within budget' : ''}
                            />
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {visibleUnpricedStays.length > 0 && (
                    <div>
                      <div className="mb-3">
                        <h3 className="font-serif text-xl font-bold text-hampi-900">
                          Price not listed ({visibleUnpricedStays.length})
                        </h3>
                        <p className="text-xs text-hampi-700">
                          Price confirmed after approval.
                        </p>
                      </div>
                      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                        {visibleUnpricedStays.map((stay) => (
                          <ResortCard key={stay._id} resort={stay} />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : stayTypeFilter !== 'All' ? (
                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {sortStayList([...withinBudgetStays, ...visibleUnpricedStays]).map((stay) => (
                    <ResortCard key={stay._id} resort={stay} />
                  ))}
                </div>
              ) : (
                <div className="space-y-8">
                  {['Resorts', 'Hotels', 'Homestays', 'Budget stays'].map((grp) => {
                    const items = sortStayList([...withinBudgetStays, ...visibleUnpricedStays]).filter(
                      (s) => (s.stayGroup || 'Hotels') === grp
                    );
                    if (items.length === 0) return null;
                    return (
                      <div key={grp}>
                        <h3 className="font-serif text-xl font-bold text-hampi-900 mb-3">
                          {grp} ({items.length})
                        </h3>
                        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                          {items.map((stay) => (
                            <ResortCard key={stay._id} resort={stay} />
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          );
        })()}
      </section>

      {/* Dedicated Nearby Attractions Section */}
      {nearbyDestinations.length > 0 && (
        <section id="nearby-attractions" className="mt-12 space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-ghats-700">
                Explore Around {displayName}
              </p>
              <h2 className="font-serif text-2xl sm:text-3xl font-bold text-hampi-900">
                Nearby Attractions ({nearbyDestinations.length})
              </h2>
              <p className="mt-1 text-xs text-hampi-700">
                Sorted by straight-line distance calculated from {displayName}&apos;s coordinates. Click any place to view full details.
              </p>
            </div>
          </div>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {nearbyDestinations.map((dest) => (
              <div key={dest._id} className="flex flex-col gap-2">
                <div className="flex-1">
                  <DestinationCard
                    destination={dest}
                    referencePlaceName={displayName}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => openHowToReach(dest)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-hampi-200 bg-white px-3 py-2 text-xs font-semibold text-ghats-800 shadow-sm transition hover:border-ghats-700 hover:bg-emerald-50"
                >
                  <Navigation className="h-3.5 w-3.5" />
                  Directions to {formatDisplayName(dest.name)}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
