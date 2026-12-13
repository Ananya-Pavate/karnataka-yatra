// ==============================================================================
// Destination Detail Page
// Photo gallery, Kannada + English title, best time, how to reach (air/rail/road),
// local food, nearby attractions, Leaflet map, Open-Meteo weather widget,
// area resorts, Budget Estimator, and Reviews.
// ==============================================================================
import { useState, useEffect, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Plane, Train, Car, Utensils, Calendar, MapPin, Star, Heart } from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import ImageWithFallback from '../../components/common/ImageWithFallback';
import WeatherWidget from '../../components/common/WeatherWidget';
import BudgetEstimator from '../../components/common/BudgetEstimator';
import SearchMap from '../../components/search/SearchMap';
import DestinationCard from '../../components/cards/DestinationCard';
import ResortCard from '../../components/cards/ResortCard';

const STAY_GROUPS = ['All', 'Resorts', 'Hotels', 'Homestays', 'Budget stays'];

export default function DestinationDetailPage() {
  const { slug } = useParams();
  const { user, isWishlisted, toggleWishlist } = useAuth();
  const [payload, setPayload] = useState(null);
  const [loading, setLoading] = useState(true);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviewMsg, setReviewMsg] = useState('');

  // Where-to-stay filters & sort state
  const [stayTypeFilter, setStayTypeFilter] = useState('All');
  const [stayBudgetFilter, setStayBudgetFilter] = useState('All');
  const [stayRatingFilter, setStayRatingFilter] = useState(0);
  const [stayDistanceFilter, setStayDistanceFilter] = useState(25);
  const [hasBeyond25Fallback, setHasBeyond25Fallback] = useState(false);
  const [staysLoading, setStaysLoading] = useState(false);
  const [staySort, setStaySort] = useState('distance');
  const stayRequestIdRef = useRef(0);

  const loadDetail = async () => {
    const reqId = ++stayRequestIdRef.current;
    setLoading(true);
    try {
      const { data } = await api.get(`/destinations/${slug}`);
      if (reqId !== stayRequestIdRef.current) return;
      setPayload(data);
      const isFallback = Boolean(data?.staySearchMeta?.beyond25Fallback);
      setHasBeyond25Fallback(isFallback);
      setStayDistanceFilter(isFallback ? null : data?.staySearchMeta?.effectiveRadiusKm || 25);
    } catch {
      if (reqId === stayRequestIdRef.current) setPayload(null);
    } finally {
      if (reqId === stayRequestIdRef.current) setLoading(false);
    }
  };

  const handleDistanceChange = async (nextKm) => {
    const reqId = ++stayRequestIdRef.current;
    setStayDistanceFilter(nextKm);
    setStaysLoading(true);
    try {
      const url =
        nextKm === null
          ? `/destinations/${slug}`
          : `/destinations/${slug}?maxDistance=${encodeURIComponent(nextKm)}`;
      const { data } = await api.get(url);
      if (reqId !== stayRequestIdRef.current) return;
      setPayload(data);
      if (data?.staySearchMeta?.beyond25Fallback) {
        setHasBeyond25Fallback(true);
      }
    } catch {
      // Keep existing payload while enforcing client-side distance filter
    } finally {
      if (reqId === stayRequestIdRef.current) setStaysLoading(false);
    }
  };

  useEffect(() => {
    loadDetail();
  }, [slug]);

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    setReviewMsg('');
    try {
      await api.post('/reviews', {
        targetType: 'destination',
        destinationId: payload.destination._id,
        rating,
        comment,
      });
      setComment('');
      setReviewMsg('Thank you! Your review has been published.');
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

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-hampi-900 text-white shadow-xl">
        <ImageWithFallback
          src={destination.image}
          title={destination.name}
          subtitle={destination.name_kn}
          region={destination.region}
          alt={destination.imageAlt || `${destination.name} in ${destination.district}, Karnataka`}
          className="h-72 sm:h-96 w-full object-cover opacity-80"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-hampi-900 via-hampi-900/30 to-transparent" />
        <div className="absolute bottom-0 left-0 right-0 p-6 sm:p-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex flex-wrap gap-2 mb-2">
              <span className="rounded-full bg-mysore-400 px-3 py-0.5 text-xs font-bold text-hampi-900">
                {destination.region}
              </span>
              <span className="rounded-full bg-white/20 backdrop-blur px-3 py-0.5 text-xs font-semibold">
                {destination.category}
              </span>
            </div>
            <h1 className="font-serif text-3xl sm:text-5xl font-bold">
              {destination.name}{' '}
              <span className="text-xl sm:text-2xl font-normal text-mysore-400">
                ({destination.name_kn})
              </span>
            </h1>
            <p className="mt-1 flex items-center gap-2 text-sm text-hampi-100">
              <MapPin className="h-4 w-4 text-mysore-400" /> {destination.district} District, Karnataka
            </p>
          </div>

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

      {/* Main Content + Sidebar */}
      <div className="mt-8 grid gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-8">
          <section className="rounded-2xl border border-hampi-200 bg-white p-6 shadow-sm">
            <h2 className="font-serif text-2xl font-bold text-hampi-900">About {destination.name}</h2>
            <p className="mt-3 text-sm sm:text-base leading-relaxed text-hampi-700">
              {destination.detailed_description || destination.short_description}
            </p>

            {destination.gallery?.length > 1 && (
              <div className="mt-5 grid grid-cols-2 gap-3">
                {destination.gallery.map((imgUrl, i) => (
                  <ImageWithFallback
                    key={i}
                    src={imgUrl}
                    alt={`${destination.name} gallery view ${i + 1}`}
                    className="h-44 w-full rounded-xl object-cover"
                  />
                ))}
              </div>
            )}
          </section>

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

          <section className="rounded-2xl border border-hampi-200 bg-white p-6 shadow-sm">
            <h2 className="font-serif text-xl font-bold text-hampi-900 mb-4">How to Reach</h2>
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

            {user ? (
              <form onSubmit={handleReviewSubmit} className="mb-6 rounded-xl bg-hampi-50 p-4 space-y-3">
                <div className="flex items-center gap-3">
                  <label className="text-xs font-bold text-hampi-900">Your Rating:</label>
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
                <Link to="/login" className="font-bold underline">Sign in</Link> to share your experience.
              </p>
            )}

            <div className="space-y-3">
              {reviews.length === 0 ? (
                <p className="text-sm text-hampi-700">Be the first traveler to review {destination.name}!</p>
              ) : (
                reviews.map((rev) => (
                  <div key={rev._id} className="border-b border-hampi-100 pb-3 last:border-none">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-hampi-900">{rev.user?.name || 'Traveler'}</span>
                      <span className="flex items-center gap-1 font-bold text-mysore-700">
                        <Star className="h-3.5 w-3.5 fill-mysore-500 text-mysore-500" /> {rev.rating}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-hampi-700">{rev.comment}</p>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>

        {/* Sidebar: Weather + Budget Estimator */}
        <aside className="space-y-6">
          <WeatherWidget weather={weather} placeName={destination.name} />
          <BudgetEstimator
            defaultTier={destination.budget_level}
            destinationName={destination.name}
          />
        </aside>
      </div>

      {/* Where to stay section */}
      <section className="mt-12" id="where-to-stay">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-ghats-700">Accommodations</p>
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-hampi-900">
              Where to stay near {destination.name}
            </h2>
            {payload.staySearchMeta?.beyond25Fallback ? (
              <p className="mt-1 text-xs font-medium text-amber-800">
                No stays found within 25 km of {destination.name}. Showing the nearest stays further away (labeled{' '}
                <em>“Stays nearby (X km away)”</em>). Select 5–25 km below to filter strictly by radius.
              </p>
            ) : stayDistanceFilter !== null && stayDistanceFilter > 15 ? (
              <p className="mt-1 text-xs text-hampi-700">
                Showing stays within <strong>{stayDistanceFilter} km</strong> of {destination.name}. Stays beyond 15 km are labeled{' '}
                <em>“Stays nearby (X km away)”</em>.
              </p>
            ) : stayDistanceFilter !== null ? (
              <p className="mt-1 text-xs text-hampi-700">
                Showing stays within <strong>{stayDistanceFilter} km</strong> of {destination.name}.
              </p>
            ) : null}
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

        {/* Stay Filter Chips */}
        <div className="mb-6 flex flex-wrap items-center gap-2 rounded-2xl border border-hampi-200 bg-white p-3.5 text-xs">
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
              {grp}
            </button>
          ))}

          <span className="ml-2 font-bold text-hampi-700">Distance:</span>
          {[5, 10, 15, 25].map((km) => (
            <button
              key={km}
              type="button"
              onClick={() => handleDistanceChange(km)}
              aria-pressed={stayDistanceFilter === km}
              className={`rounded-full px-3 py-1 font-semibold border transition ${
                stayDistanceFilter === km
                  ? 'bg-ghats-700 text-white border-ghats-700'
                  : 'bg-hampi-50 text-hampi-700 border-hampi-200 hover:bg-hampi-100'
              }`}
            >
              {km} km
            </button>
          ))}
          {hasBeyond25Fallback && (
            <button
              type="button"
              onClick={() => handleDistanceChange(null)}
              aria-pressed={stayDistanceFilter === null}
              className={`rounded-full px-3 py-1 font-semibold border transition ${
                stayDistanceFilter === null
                  ? 'bg-ghats-700 text-white border-ghats-700'
                  : 'bg-hampi-50 text-hampi-700 border-hampi-200 hover:bg-hampi-100'
              }`}
            >
              Nearest (&gt; 25 km)
            </button>
          )}

          <select
            value={stayBudgetFilter}
            onChange={(e) => setStayBudgetFilter(e.target.value)}
            className="ml-auto rounded-full border border-hampi-200 bg-hampi-50 px-3 py-1 font-semibold capitalize"
          >
            <option value="All">Budget: All</option>
            <option value="budget">Budget</option>
            <option value="mid-range">Mid-Range</option>
            <option value="luxury">Luxury</option>
          </select>

          <select
            value={stayRatingFilter}
            onChange={(e) => setStayRatingFilter(Number(e.target.value))}
            className="rounded-full border border-hampi-200 bg-hampi-50 px-3 py-1 font-semibold"
          >
            <option value={0}>Rating: Any</option>
            <option value={4}>4.0+ Stars</option>
            <option value={4.5}>4.5+ Stars</option>
          </select>
        </div>

        {staysLoading ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-72 animate-pulse rounded-2xl bg-hampi-200/40" />
            ))}
          </div>
        ) : (() => {
          const filteredStays = nearbyResorts
            .filter((r) => {
              const group = r.stayGroup || 'Hotels';
              if (stayTypeFilter !== 'All' && group !== stayTypeFilter) return false;
              if (stayBudgetFilter !== 'All' && r.budgetLevel !== stayBudgetFilter) return false;
              if ((r.averageRating || 0) < stayRatingFilter) return false;
              if (typeof r.distanceKm !== 'number' || !Number.isFinite(r.distanceKm)) return false;
              if (stayDistanceFilter !== null && r.distanceKm > stayDistanceFilter) {
                return false;
              }
              return true;
            })
            .sort((a, b) => {
              if (staySort === 'price_asc') {
                return (a.startingPricePerNight ?? Number.MAX_SAFE_INTEGER) - (b.startingPricePerNight ?? Number.MAX_SAFE_INTEGER);
              }
              if (staySort === 'price_desc') return (b.startingPricePerNight || 0) - (a.startingPricePerNight || 0);
              if (staySort === 'rating') return (b.averageRating || 0) - (a.averageRating || 0);
              return a.distanceKm - b.distanceKm;
            });

          if (filteredStays.length === 0) {
            return (
              <div className="rounded-2xl border border-hampi-200 bg-white p-8 text-center">
                <p className="font-serif text-xl font-bold text-hampi-900">No stays yet</p>
                <p className="mt-1 text-xs text-hampi-700">
                  {stayDistanceFilter !== null
                    ? `No stays match these filters within ${stayDistanceFilter} km of ${destination.name}. Try widening distance or send us an enquiry.`
                    : `No stays match these filters near ${destination.name}. Try resetting filters or send us an enquiry.`}
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  {stayDistanceFilter !== null && stayDistanceFilter < 25 && (
                    <button
                      type="button"
                      onClick={() => handleDistanceChange(25)}
                      className="rounded-xl border border-ghats-700 bg-ghats-700 px-4 py-2 text-xs font-bold text-white"
                    >
                      Try 25 km
                    </button>
                  )}
                  {hasBeyond25Fallback && stayDistanceFilter !== null && (
                    <button
                      type="button"
                      onClick={() => handleDistanceChange(null)}
                      className="rounded-xl border border-hampi-200 bg-hampi-50 px-4 py-2 text-xs font-bold text-hampi-900"
                    >
                      Show nearest (&gt; 25 km)
                    </button>
                  )}
                  <Link
                    to="/contact"
                    className="inline-block rounded-xl bg-hampi-900 px-5 py-2 text-xs font-bold text-mysore-400"
                  >
                    Enquire
                  </Link>
                </div>
              </div>
            );
          }

          if (stayTypeFilter !== 'All') {
            return (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {filteredStays.map((stay) => (
                  <ResortCard key={stay._id} resort={stay} />
                ))}
              </div>
            );
          }

          const groupsOrder = ['Resorts', 'Hotels', 'Homestays', 'Budget stays'];
          return (
            <div className="space-y-8">
              {groupsOrder.map((grp) => {
                const items = filteredStays.filter((s) => (s.stayGroup || 'Hotels') === grp);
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
          );
        })()}
      </section>

      {/* Nearby Attractions */}
      {nearbyDestinations.length > 0 && (
        <section className="mt-12">
          <h2 className="font-serif text-2xl font-bold text-hampi-900 mb-5">
            Nearby Attractions (Sorted by Distance)
          </h2>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {nearbyDestinations.map((dest) => (
              <DestinationCard key={dest._id} destination={dest} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
