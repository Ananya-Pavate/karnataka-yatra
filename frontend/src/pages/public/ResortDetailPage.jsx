// ==============================================================================
// Resort Detail & Booking Checkout Page
// Displays photos, room types, prices, amenities, 30-day availability calendar,
// Leaflet map, verified-stay reviews, and Razorpay + Pay-at-Property Booking flow.
// ==============================================================================
import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  MapPin,
  Star,
  CheckCircle2,
  Calendar,
  ShieldCheck,
  CreditCard,
  Download,
  ChevronLeft,
  ChevronRight,
  X,
  Images,
} from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import ImageWithFallback from '../../components/common/ImageWithFallback';
import SearchMap from '../../components/search/SearchMap';
import { resolveStayImagery } from '../../utils/stayRepresentativeImages';

const addDaysIso = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
};

export default function ResortDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { user, fetchUnreadCount } = useAuth();

  const [resort, setResort] = useState(null);
  const [rooms, setRooms] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [selectedRoom, setSelectedRoom] = useState(null);
  const [calendar, setCalendar] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [lightboxIndex, setLightboxIndex] = useState(null);

  // Booking Form State
  const [checkInDate, setCheckInDate] = useState(addDaysIso(3));
  const [checkOutDate, setCheckOutDate] = useState(addDaysIso(5));
  const [roomsBooked, setRoomsBooked] = useState(1);
  const [guestsCount, setGuestsCount] = useState(2);
  const [paymentMethod, setPaymentMethod] = useState('pay_at_property');
  const [paymentConfig, setPaymentConfig] = useState({
    manualPayments: true,
    razorpayEnabled: false,
  });
  const [qrMissing, setQrMissing] = useState(false);
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [specialRequests, setSpecialRequests] = useState('');

  const [availabilityInfo, setAvailabilityInfo] = useState(null);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingError, setBookingError] = useState('');
  const [confirmedBooking, setConfirmedBooking] = useState(null);
  const submitLockRef = useRef(false);
  const [reportNotice, setReportNotice] = useState('');

  useEffect(() => {
    if (user) {
      setGuestName((prev) => prev || user.name || '');
      setGuestEmail((prev) => prev || user.email || '');
      setGuestPhone((prev) => prev || user.phone || '');
    }
  }, [user]);

  useEffect(() => {
    api
      .get('/payments/config')
      .then((res) => {
        const cfg = {
          manualPayments: Boolean(res.data.manualPayments),
          razorpayEnabled: Boolean(res.data.razorpayEnabled),
        };
        setPaymentConfig(cfg);
        if (cfg.manualPayments) setPaymentMethod('manual_upi');
        else if (cfg.razorpayEnabled) setPaymentMethod('upi');
        else setPaymentMethod('pay_at_property');
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    api
      .get(`/resorts/${slug}`)
      .then((res) => {
        setResort(res.data.resort);
        const rms = res.data.rooms || [];
        setRooms(rms);
        setReviews(res.data.reviews || []);
        if (rms.length > 0) setSelectedRoom(rms[0]);
      })
      .catch(() => setResort(null))
      .finally(() => setLoading(false));
  }, [slug]);

  useEffect(() => {
    if (!selectedRoom?._id) return;
    api
      .get(`/rooms/${selectedRoom._id}/calendar?days=21`)
      .then((res) => setCalendar(res.data.calendar || []))
      .catch(() => setCalendar([]));
  }, [selectedRoom]);

  useEffect(() => {
    if (!resort?._id || !checkInDate || !checkOutDate) return;
    const isPriced =
      resort.listingStatus !== 'listed' &&
      resort.bookable !== false &&
      rooms.length > 0 &&
      Number(resort.startingPricePerNight) > 0;

    if (isPriced && selectedRoom?._id) {
      api
        .get(
          `/rooms/${selectedRoom._id}/availability?checkIn=${checkInDate}&checkOut=${checkOutDate}&rooms=${roomsBooked}`
        )
        .then((res) => setAvailabilityInfo(res.data))
        .catch((err) =>
          setAvailabilityInfo({
            available: false,
            error: err.response?.data?.message || 'Select valid dates',
          })
        );
    } else {
      api
        .get('/resorts/availability/request', {
          params: {
            stayId: resort._id || resort.sourceId,
            slug: resort.slug,
            checkIn: checkInDate,
            checkOut: checkOutDate,
          },
        })
        .then((res) => setAvailabilityInfo(res.data))
        .catch((err) =>
          setAvailabilityInfo({
            available: false,
            error: err.response?.data?.message || 'Select valid dates',
          })
        );
    }
  }, [resort, rooms.length, selectedRoom, checkInDate, checkOutDate, roomsBooked]);

  const handleBookNow = async (e) => {
    e.preventDefault();
    if (bookingBusy || submitLockRef.current) return;
    if (!user) {
      navigate('/login');
      return;
    }

    const isPricedStay =
      resort?.listingStatus !== 'listed' &&
      resort?.bookable !== false &&
      rooms.length > 0 &&
      Number(resort?.startingPricePerNight) > 0 &&
      Boolean(selectedRoom?._id);

    submitLockRef.current = true;
    setBookingBusy(true);
    setBookingError('');

    try {
      if (!isPricedStay) {
        const { data } = await api.post('/bookings/request', {
          resortId: resort._id || resort.sourceId,
          resortSlug: resort.slug,
          staySnapshot: {
            name: resort.name,
            slug: resort.slug,
            district: resort.district,
            region: resort.region,
            address: resort.address,
            latitude: resort.latitude,
            longitude: resort.longitude,
            propertyType: resort.propertyType,
            stayGroup: resort.stayGroup,
            contactPhone: resort.contactPhone,
            website: resort.website,
            verifiedUrl: resort.verifiedUrl,
            source: resort.source,
            sourceId: resort.sourceId,
            osmId: resort.osmId,
            osmType: resort.osmType,
          },
          checkInDate,
          checkOutDate,
          roomsBooked,
          guestsCount,
          guestDetails: {
            name: guestName,
            email: guestEmail,
            phone: guestPhone,
            specialRequests,
          },
        });
        await fetchUnreadCount();
        navigate(`/booking-submitted?id=${data.booking._id}`, {
          state: { booking: data.booking, resort },
        });
        return;
      }

      if (paymentMethod === 'manual_upi') {
        const { data } = await api.post('/payments/manual/submit', {
          resortId: resort._id,
          roomId: selectedRoom._id,
          checkInDate,
          checkOutDate,
          roomsBooked,
          guestsCount,
          guestDetails: {
            name: guestName,
            email: guestEmail,
            phone: guestPhone,
            specialRequests,
          },
        });
        await fetchUnreadCount();
        navigate(`/booking-submitted?id=${data.booking._id}`, {
          state: { booking: data.booking, payment: data.payment, resort },
        });
        return;
      }

      const { data } = await api.post('/bookings', {
        resortId: resort._id,
        roomId: selectedRoom._id,
        checkInDate,
        checkOutDate,
        roomsBooked,
        guestsCount,
        paymentMethod,
        guestDetails: {
          name: guestName,
          email: guestEmail,
          phone: guestPhone,
          specialRequests,
        },
      });

      if (paymentMethod === 'pay_at_property') {
        setConfirmedBooking({ ...data.booking, payment: data.payment });
        await fetchUnreadCount();
        return;
      }

      const { booking, razorpayOrder } = data;

      // If live Razorpay Checkout is loaded and not in local dev placeholder mode
      if (window.Razorpay && razorpayOrder && !razorpayOrder.mockMode) {
        const options = {
          key: razorpayOrder.keyId,
          amount: razorpayOrder.amountPaise,
          currency: razorpayOrder.currency,
          name: 'One State Many Worlds',
          description: `${resort.name} — ${booking.bookingCode}`,
          order_id: razorpayOrder.orderId,
          prefill: { name: guestName, email: guestEmail, contact: guestPhone },
          theme: { color: '#3E2723' },
          handler: async (response) => {
            try {
              const verifyRes = await api.post('/payments/verify', {
                bookingId: booking._id,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                method: paymentMethod,
              });
              setConfirmedBooking({ ...verifyRes.data.booking, payment: verifyRes.data.payment });
              await fetchUnreadCount();
            } catch (err) {
              setBookingError(err.response?.data?.message || 'Payment verification failed.');
            }
          },
          modal: {
            ondismiss: () => {
              setBookingError(
                'Payment window closed. Your rooms remain held for 15 minutes — complete payment or cancel from My Bookings.'
              );
            },
          },
        };
        const rzp = new window.Razorpay(options);
        rzp.on('payment.failed', (resp) => {
          setBookingError(resp.error?.description || 'Razorpay payment failed. Please try again.');
        });
        rzp.open();
      } else {
        setBookingError(
          'Online payment gateway is currently unavailable — please complete booking from My Bookings or choose another option.'
        );
        navigate('/dashboard/customer');
      }
    } catch (err) {
      setBookingError(err.response?.data?.message || 'Could not initiate booking.');
    } finally {
      submitLockRef.current = false;
      setBookingBusy(false);
    }
  };

  const downloadInvoice = async (bookingId, code) => {
    const res = await api.get(`/bookings/${bookingId}/invoice`, { responseType: 'blob' });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `One-State-Many-Worlds-Invoice-${code}.pdf`);
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  if (loading) return <div className="mx-auto max-w-7xl px-4 py-16 text-center">Loading stay...</div>;
  if (!resort) return <div className="mx-auto max-w-4xl px-4 py-16 text-center">Stay not found.</div>;

  const hasPricedStay =
    resort.listingStatus !== 'listed' &&
    resort.bookable !== false &&
    rooms.length > 0 &&
    Number(resort.startingPricePerNight) > 0;
  const isBookable = hasPricedStay;
  const isDemoListing = resort.isSampleListing === true;
  const hasPublicSource =
    !isBookable ||
    resort.source === 'OpenStreetMap' ||
    Boolean(resort.priceSourceNote) ||
    Boolean(resort.priceSourceUrl);
  const hasPrice = Number(resort.startingPricePerNight) > 0;
  const hasRating = Number(resort.averageRating) > 0;
  const externalWebsite = resort.verifiedUrl || resort.website || '';

  const estNights = availabilityInfo?.nights || 1;
  const estSubtotal = (selectedRoom?.pricePerNight || 0) * estNights * roomsBooked;
  const estTaxes = Math.round((estSubtotal * (selectedRoom?.taxPercent || 12)) / 100);
  const estTotal = estSubtotal + estTaxes;

  const imagery = resolveStayImagery(resort);
  const galleryImages = imagery.gallery;
  const primaryPhoto = galleryImages[activePhotoIndex] || galleryImages[0] || null;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {/* Header & Property Photo Gallery */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="md:col-span-2 space-y-3">
          <div className="relative overflow-hidden rounded-3xl h-72 sm:h-96 bg-stone-100">
            <button
              type="button"
              onClick={() => galleryImages.length > 0 && setLightboxIndex(activePhotoIndex)}
              disabled={galleryImages.length === 0}
              className="block h-full w-full text-left disabled:cursor-default"
              aria-label={`View ${resort.name} photo gallery`}
            >
              <ImageWithFallback
                src={primaryPhoto?.url}
                title={resort.name}
                subtitle={`${resort.district} • ${resort.propertyType}`}
                region={resort.region}
                alt={primaryPhoto?.alt || imagery.alt}
                className="h-full w-full object-cover"
              />
            </button>
            {imagery.isRepresentative && (
              <span className="absolute bottom-3 left-3 rounded-full bg-black/75 px-3 py-1 text-xs font-semibold text-white">
                Representative image
              </span>
            )}
            {imagery.tier === 'real' && imagery.credit && (
              <a
                href={imagery.sourceUrl || '#'}
                target="_blank"
                rel="noopener noreferrer"
                className="absolute bottom-3 left-3 max-w-[75%] truncate rounded-full bg-black/75 px-3 py-1 text-[11px] font-medium text-white underline hover:bg-black/90"
              >
                Photo: {imagery.credit} ({imagery.license})
              </a>
            )}
            {galleryImages.length > 1 && (
              <button
                type="button"
                onClick={() => setLightboxIndex(activePhotoIndex)}
                className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-hampi-900/85 px-3 py-1.5 text-xs font-bold text-white shadow hover:bg-hampi-900"
              >
                <Images className="h-3.5 w-3.5 text-mysore-400" />
                View Gallery ({galleryImages.length} photos)
              </button>
            )}
          </div>

          {galleryImages.length > 1 && (
            <div className="grid grid-cols-4 gap-2 sm:gap-3">
              {galleryImages.slice(0, 4).map((img, idx) => (
                <button
                  key={`${img.url}-${idx}`}
                  type="button"
                  onClick={() => setActivePhotoIndex(idx)}
                  className={`overflow-hidden rounded-xl border-2 aspect-[16/10] bg-stone-100 transition ${
                    activePhotoIndex === idx
                      ? 'border-hampi-900 ring-2 ring-mysore-400/60'
                      : 'border-transparent opacity-80 hover:opacity-100'
                  }`}
                >
                  <ImageWithFallback
                    src={img.url}
                    alt={img.alt || `${resort.name} photo ${idx + 1}`}
                    title={resort.name}
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="rounded-3xl bg-hampi-900 p-6 text-white flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap gap-1.5">
              <span className="rounded-full bg-mysore-400 px-3 py-0.5 text-xs font-bold text-hampi-900">
                {resort.propertyType}
              </span>
              {isDemoListing ? (
                <span className="rounded-full bg-amber-300 px-3 py-0.5 text-xs font-bold text-hampi-900">
                  {resort.sampleLabel || 'Demo listing - sample data'}
                </span>
              ) : (
                <span className="rounded-full bg-white/15 px-3 py-0.5 text-xs font-semibold text-white">
                  {isBookable
                    ? resort.source === 'OpenStreetMap'
                      ? 'Public Source • Bookable'
                      : 'Owner-Managed • Bookable'
                    : `${resort.source || 'OpenStreetMap'} Listing`}
                </span>
              )}
            </div>
            <h1 className="mt-3 font-serif text-2xl sm:text-3xl font-bold">{resort.name}</h1>
            <p className="mt-2 flex items-center gap-1.5 text-xs text-hampi-100">
              <MapPin className="h-4 w-4 shrink-0 text-mysore-400" />{' '}
              {resort.address || `${resort.district}, ${resort.region}`}
            </p>
            {hasRating && (
              <div className="mt-3 flex items-center gap-2 text-sm font-bold text-mysore-400">
                <Star className="h-4 w-4 fill-mysore-400" /> {resort.averageRating} ({resort.reviewCount} reviews)
              </div>
            )}
          </div>

          <div className="border-t border-hampi-700 pt-4">
            {isBookable && resort.checkInTime && resort.checkOutTime && (
              <p className="text-xs text-hampi-200">Check-in {resort.checkInTime} • Check-out {resort.checkOutTime}</p>
            )}
            {hasPrice ? (
              <div className="mt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-emerald-400/20 border border-emerald-300/40 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                    Verified
                  </span>
                  {resort.priceSourceUrl && (
                    <a
                      href={resort.priceSourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-semibold text-mysore-300 underline hover:text-white"
                    >
                      View official source
                    </a>
                  )}
                </div>
                <p className="mt-1 text-2xl font-bold text-mysore-400">
                  ₹{Number(resort.startingPricePerNight).toLocaleString('en-IN')}{' '}
                  <span className="text-xs font-normal text-hampi-100">/ night</span>
                </p>
              </div>
            ) : resort.priceSource === 'estimate' && Number(resort.priceMin) > 0 && Number(resort.priceMax) > 0 ? (
              <div className="mt-1">
                <p className="text-lg font-bold text-mysore-400">
                  Est. ₹{Number(resort.priceMin).toLocaleString('en-IN')} to ₹
                  {Number(resort.priceMax).toLocaleString('en-IN')} / night
                </p>
                <p className="mt-0.5 text-[11px] text-hampi-100">
                  Estimate. Final price confirmed when the booking is approved.
                  {resort.priceBasis ? ` (${resort.priceBasis})` : ''}
                </p>
              </div>
            ) : (
              <div className="mt-1">
                <p className="text-lg font-bold text-mysore-400">Price on request</p>
                <p className="mt-0.5 text-[11px] text-hampi-100">Price confirmed after approval.</p>
              </div>
            )}
            {hasPublicSource && (
              <p className="mt-1 text-[11px] text-hampi-200">
                Details from public sources. Confirm with the property.
                {resort.priceSourceNote ? ` Price source: ${resort.priceSourceNote}.` : ''}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Main Content + Booking/Enquiry Panel */}
      <div className="mt-8 grid gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-8">
          <section className="rounded-2xl border border-hampi-200 bg-white p-6">
            <h2 className="font-serif text-2xl font-bold text-hampi-900">Property Overview & Amenities</h2>
            {resort.description ? (
              <p className="mt-2 text-sm text-hampi-700 leading-relaxed">{resort.description}</p>
            ) : (
              <p className="mt-2 text-sm text-hampi-700 leading-relaxed">
                Details from public sources ({resort.source || 'OpenStreetMap'}). Confirm pricing, rooms, and availability directly with the property.
              </p>
            )}
            {resort.priceSourceNote && (
              <p className="mt-2 text-xs text-hampi-700">
                <strong>Verified Price Source:</strong> {resort.priceSourceNote}
              </p>
            )}
            {externalWebsite && (
              <p className="mt-2 text-xs text-hampi-700">
                Website:{' '}
                <a
                  href={externalWebsite}
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-ghats-700 underline break-all"
                >
                  {externalWebsite}
                </a>
              </p>
            )}
            {(resort.osmUrl || (resort.osmType && resort.osmId)) && (
              <p className="mt-2 text-xs text-hampi-700">
                Map Source:{' '}
                <a
                  href={resort.osmUrl || `https://www.openstreetmap.org/${resort.osmType}/${resort.osmId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-ghats-700 underline break-all"
                >
                  View on OpenStreetMap ({resort.sourceId || `${resort.osmType}/${resort.osmId}`})
                </a>
              </p>
            )}
            {resort.amenities?.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {resort.amenities.map((am) => (
                  <span key={am} className="flex items-center gap-1 rounded-full bg-ghats-50 px-3 py-1 text-xs font-semibold text-ghats-900">
                    <CheckCircle2 className="h-3.5 w-3.5 text-ghats-500" /> {am}
                  </span>
                ))}
              </div>
            )}
          </section>

          {/* Room Types (only shown when property has verified bookable rooms) */}
          {rooms.length > 0 && (
            <section className="space-y-4">
              <h2 className="font-serif text-2xl font-bold text-hampi-900">Choose Room Type</h2>
              {rooms.map((room) => (
                <div
                  key={room._id}
                  onClick={() => setSelectedRoom(room)}
                  className={`cursor-pointer rounded-2xl border p-5 transition ${
                    selectedRoom?._id === room._id
                      ? 'border-hampi-900 bg-mysore-100/30 shadow-md'
                      : 'border-hampi-200 bg-white hover:border-hampi-500'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-serif text-xl font-bold text-hampi-900">{room.name}</h3>
                      <p className="text-xs text-hampi-700">
                        {room.roomType} • Max {room.maxGuests} Guests • {room.bedType} • {room.sizeSqFt} sq.ft • {room.totalUnits} rooms total
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xl font-bold text-hampi-900">₹{room.pricePerNight.toLocaleString('en-IN')}</p>
                      <p className="text-[11px] text-hampi-700">+ {room.taxPercent}% GST / night</p>
                    </div>
                  </div>
                  {room.amenities?.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {room.amenities.map((a) => (
                        <span key={a} className="rounded-md bg-hampi-100 px-2 py-0.5 text-[11px] font-medium text-hampi-900">
                          {a}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </section>
          )}

          {/* 21-Day Availability Calendar */}
          {calendar.length > 0 && (
            <section className="rounded-2xl border border-hampi-200 bg-white p-6">
              <div className="flex items-center gap-2 mb-3">
                <Calendar className="h-5 w-5 text-ghats-700" />
                <h2 className="font-serif text-xl font-bold text-hampi-900">
                  Live Availability Calendar — {selectedRoom?.name}
                </h2>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-7 gap-2 text-center">
                {calendar.map((day) => (
                  <div
                    key={day.date}
                    className={`rounded-xl border p-2 text-xs ${
                      day.isAvailable
                        ? 'border-ghats-100 bg-ghats-50 text-ghats-900'
                        : 'border-red-200 bg-red-50 text-red-700'
                    }`}
                  >
                    <p className="font-bold">{day.date.slice(5)}</p>
                    <p className="text-[10px] mt-0.5">
                      {day.isAvailable ? `${day.availableUnits} left` : 'Full'}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Location Map */}
          <section>
            <h2 className="font-serif text-xl font-bold text-hampi-900 mb-3">Resort Location</h2>
            <SearchMap centerPoint={resort} resorts={[resort]} heightClass="h-72" />
          </section>

          {/* Verified Stay Reviews */}
          <section className="rounded-2xl border border-hampi-200 bg-white p-6">
            <h2 className="font-serif text-xl font-bold text-hampi-900 mb-3">
              Verified Guest Reviews ({reviews.length})
            </h2>
            <p className="mb-4 text-xs text-hampi-700">
              Only guests who have completed a stay at {resort.name} can publish reviews (submit from your Customer Dashboard after check-out).
            </p>
            {reportNotice && <p className="mb-3 text-xs font-semibold text-ghats-700">{reportNotice}</p>}
            {reviews.length === 0 ? (
              <p className="text-sm text-hampi-700">No verified stay reviews yet.</p>
            ) : (
              <div className="space-y-3">
                {reviews.map((rev) => (
                  <div key={rev._id} className="border-b border-hampi-100 pb-3 last:border-none space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-hampi-900">
                        {rev.user?.name}{' '}
                        <span className="ml-1 rounded bg-ghats-100 px-1.5 py-0.5 text-[10px] text-ghats-900">
                          Verified Stay{rev.booking?.bookingCode ? ` • ${rev.booking.bookingCode}` : ''}
                        </span>
                      </span>
                      <div className="flex items-center gap-3">
                        <span className="text-[11px] text-hampi-600">
                          {new Date(rev.createdAt).toLocaleDateString('en-IN')}
                        </span>
                        <span className="font-bold text-mysore-700">★ {rev.rating}</span>
                      </div>
                    </div>
                    <p className="text-sm text-hampi-700">{rev.comment}</p>
                    {rev.ownerReply?.text && (
                      <div className="rounded-lg bg-hampi-50 px-3 py-2 text-xs text-hampi-900">
                        <strong>Property Reply:</strong> {rev.ownerReply.text}
                      </div>
                    )}
                    {user && (user.role === 'customer' || user.role === 'resort_owner') && (
                      <button
                        type="button"
                        onClick={async () => {
                          const reason = window.prompt('Reason for reporting this review:') || 'Inappropriate content';
                          try {
                            const { data } = await api.post(`/reviews/${rev._id}/report`, { reason });
                            setReportNotice(data.message || 'Review reported to admins.');
                          } catch (err) {
                            setReportNotice(err.response?.data?.message || 'Unable to report review.');
                          }
                        }}
                        className="text-[11px] font-semibold text-red-700 underline"
                      >
                        Report
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Sticky Booking Panel (unified for both priced stays and booking-request stays) */}
        <aside id="book-stay">
          <div className="sticky top-24 rounded-3xl border border-hampi-200 bg-white p-6 shadow-xl">
            {confirmedBooking ? (
              <div className="space-y-4">
                <div className="text-center">
                  <CheckCircle2 className="mx-auto h-12 w-12 text-ghats-500" />
                  <h3 className="mt-2 font-serif text-2xl font-bold text-hampi-900">Booking Confirmed!</h3>
                  <p className="mt-1 text-xs text-hampi-700">
                    Booking ID: <strong className="font-mono text-hampi-900">{confirmedBooking.bookingCode}</strong>
                  </p>
                </div>

                <div className="rounded-2xl bg-hampi-50 p-4 text-xs space-y-2 text-hampi-800">
                  <div className="flex justify-between gap-2">
                    <span className="text-hampi-600">Resort</span>
                    <strong className="text-right text-hampi-900">{resort.name}</strong>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-hampi-600">Dates</span>
                    <strong className="text-right text-hampi-900">
                      {new Date(confirmedBooking.checkInDate).toLocaleDateString('en-IN')} →{' '}
                      {new Date(confirmedBooking.checkOutDate).toLocaleDateString('en-IN')} ({confirmedBooking.nights}{' '}
                      night{confirmedBooking.nights > 1 ? 's' : ''})
                    </strong>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-hampi-600">Amount</span>
                    <strong className="text-hampi-900">
                      ₹{confirmedBooking.priceBreakdown?.totalAmount?.toLocaleString('en-IN')}
                    </strong>
                  </div>
                  <div className="flex justify-between items-center gap-2 pt-1 border-t border-hampi-200">
                    <span className="text-hampi-600">Status</span>
                    <span className="rounded-full bg-ghats-100 px-2.5 py-0.5 text-[11px] font-bold uppercase text-ghats-900">
                      {confirmedBooking.status === 'confirmed' ? 'Booked' : confirmedBooking.status}
                    </span>
                  </div>
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-hampi-600">Payment</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                        confirmedBooking.paymentMethod === 'pay_at_property'
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-emerald-100 text-emerald-900'
                      }`}
                    >
                      {confirmedBooking.paymentMethod === 'pay_at_property' ? 'Pay at Property' : 'Paid'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => downloadInvoice(confirmedBooking._id, confirmedBooking.bookingCode)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-hampi-900 px-4 py-2.5 text-xs font-bold text-mysore-400"
                >
                  <Download className="h-4 w-4" /> Download PDF Invoice
                </button>
                <Link
                  to="/dashboard/customer"
                  className="block text-center text-xs font-bold text-ghats-700 underline"
                >
                  View in My Bookings →
                </Link>
              </div>
            ) : (
              <form onSubmit={handleBookNow} className="space-y-3.5">
                <h3 className="font-serif text-xl font-bold text-hampi-900">Book Your Stay</h3>
                {hasPricedStay ? (
                  <p className="text-xs text-hampi-700">
                    Selected: <strong>{selectedRoom?.name}</strong>
                  </p>
                ) : (
                  <p className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-950">
                    Booking request. Details come from public sources and are confirmed on approval.
                  </p>
                )}

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="block font-semibold text-hampi-700 mb-1">Check-in</label>
                    <input
                      type="date"
                      required
                      min={addDaysIso(0)}
                      value={checkInDate}
                      onChange={(e) => setCheckInDate(e.target.value)}
                      className="w-full rounded-xl border border-hampi-200 px-2.5 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-hampi-700 mb-1">Check-out</label>
                    <input
                      type="date"
                      required
                      min={checkInDate}
                      value={checkOutDate}
                      onChange={(e) => setCheckOutDate(e.target.value)}
                      className="w-full rounded-xl border border-hampi-200 px-2.5 py-2"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="block font-semibold text-hampi-700 mb-1">Rooms</label>
                    <input
                      type="number"
                      min="1"
                      max={hasPricedStay ? selectedRoom?.totalUnits || 5 : 5}
                      value={roomsBooked}
                      onChange={(e) => setRoomsBooked(Number(e.target.value))}
                      className="w-full rounded-xl border border-hampi-200 px-2.5 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-hampi-700 mb-1">Guests</label>
                    <input
                      type="number"
                      min="1"
                      max={hasPricedStay ? (selectedRoom?.maxGuests || 2) * roomsBooked : 16}
                      value={guestsCount}
                      onChange={(e) => setGuestsCount(Number(e.target.value))}
                      className="w-full rounded-xl border border-hampi-200 px-2.5 py-2"
                    />
                  </div>
                </div>

                {availabilityInfo && (
                  <p
                    className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                      availabilityInfo.available
                        ? 'bg-ghats-50 text-ghats-900'
                        : 'bg-red-50 text-red-700'
                    }`}
                  >
                    {availabilityInfo.available
                      ? hasPricedStay
                        ? `✓ Available (${availabilityInfo.minAvailableUnits} room(s) open for ${availabilityInfo.nights} night(s))`
                        : `✓ Dates available (${availabilityInfo.nights} night(s))`
                      : availabilityInfo.error || 'Selected dates are already held for another booking'}
                  </p>
                )}

                <div className="space-y-2 text-xs border-t border-hampi-100 pt-3">
                  <input
                    type="text"
                    required
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Guest Full Name"
                    className="w-full rounded-xl border border-hampi-200 px-3 py-2"
                  />
                  <input
                    type="email"
                    required
                    value={guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    placeholder="Guest Email"
                    className="w-full rounded-xl border border-hampi-200 px-3 py-2"
                  />
                  <input
                    type="tel"
                    required
                    value={guestPhone}
                    onChange={(e) => setGuestPhone(e.target.value)}
                    placeholder="10-digit Mobile Number"
                    className="w-full rounded-xl border border-hampi-200 px-3 py-2"
                  />
                  <input
                    type="text"
                    value={specialRequests}
                    onChange={(e) => setSpecialRequests(e.target.value)}
                    placeholder="Special requests (optional)"
                    className="w-full rounded-xl border border-hampi-200 px-3 py-2"
                  />
                </div>

                {hasPricedStay ? (
                  <>
                    {/* Payment Method */}
                    <div className="text-xs space-y-1.5">
                      <label className="font-bold text-hampi-900 flex items-center gap-1.5">
                        <CreditCard className="h-4 w-4 text-mysore-700" /> Payment Option
                      </label>
                      <select
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value)}
                        className="w-full rounded-xl border border-hampi-200 bg-hampi-50 px-3 py-2 font-semibold"
                      >
                        {paymentConfig.manualPayments && (
                          <option value="manual_upi">UPI QR Payment</option>
                        )}
                        {paymentConfig.razorpayEnabled && (
                          <>
                            <option value="upi">Razorpay — UPI (GPay / PhonePe / BHIM)</option>
                            <option value="card">Razorpay — Credit / Debit Card</option>
                            <option value="netbanking">Razorpay — Net Banking</option>
                          </>
                        )}
                        {resort.supportsPayAtProperty && (
                          <option value="pay_at_property">Pay at Property (Upon Check-in)</option>
                        )}
                      </select>
                    </div>

                    {/* Server-mirrored Estimate */}
                    <div className="rounded-xl bg-hampi-50 p-3 text-xs space-y-1">
                      <div className="flex justify-between">
                        <span>Room ({estNights} night × {roomsBooked})</span>
                        <span>₹{estSubtotal.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>GST & Taxes</span>
                        <span>₹{estTaxes.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="flex justify-between border-t border-hampi-200 pt-1.5 text-sm font-bold text-hampi-900">
                        <span>Booking Total ({estNights} night{estNights > 1 ? 's' : ''} stay)</span>
                        <span>₹{estTotal.toLocaleString('en-IN')}</span>
                      </div>
                    </div>

                    {paymentMethod === 'manual_upi' && paymentConfig.manualPayments && (
                      <div className="rounded-2xl border border-hampi-200 bg-hampi-50/70 p-4 text-center space-y-2.5">
                        <p className="text-sm font-bold text-hampi-900">Scan to pay</p>
                        {qrMissing ? (
                          <div className="mx-auto flex h-44 w-44 items-center justify-center rounded-xl border-2 border-dashed border-hampi-300 bg-white px-4 text-xs font-semibold text-hampi-700">
                            QR not added yet
                          </div>
                        ) : (
                          <img
                            src="/payment-qr.png"
                            alt="Sample checkout QR code"
                            onError={() => setQrMissing(true)}
                            className="mx-auto h-44 w-44 rounded-xl border border-hampi-200 bg-white object-contain p-2 shadow-sm"
                          />
                        )}
                        <p className="text-[11px] text-hampi-600">
                          Sample QR for demonstration. No real payment is taken.
                        </p>
                        <p className="text-xs text-hampi-700">
                          Booking total: <strong className="text-hampi-900">₹{estTotal.toLocaleString('en-IN')}</strong>
                        </p>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div className="rounded-xl bg-hampi-50 p-3 text-xs space-y-1">
                      <div className="flex justify-between items-center gap-2 text-sm font-bold text-hampi-900">
                        <span>Booking Total</span>
                        <span className="text-xs font-bold text-amber-900">Price confirmed after approval</span>
                      </div>
                      <p className="text-[11px] text-hampi-600">
                        Public-source property: sample request calendar; rates & payment verification are handled by admin on approval.
                      </p>
                    </div>

                    {paymentConfig.manualPayments && (
                      <div className="rounded-2xl border border-hampi-200 bg-hampi-50/70 p-4 text-center space-y-2.5">
                        <p className="text-sm font-bold text-hampi-900">Scan to pay</p>
                        {qrMissing ? (
                          <div className="mx-auto flex h-44 w-44 items-center justify-center rounded-xl border-2 border-dashed border-hampi-300 bg-white px-4 text-xs font-semibold text-hampi-700">
                            QR not added yet
                          </div>
                        ) : (
                          <img
                            src="/payment-qr.png"
                            alt="Sample checkout QR code"
                            onError={() => setQrMissing(true)}
                            className="mx-auto h-44 w-44 rounded-xl border border-hampi-200 bg-white object-contain p-2 shadow-sm"
                          />
                        )}
                        <p className="text-[11px] text-hampi-600">
                          Sample QR for demonstration. No real payment is taken.
                        </p>
                        <p className="text-[11px] text-hampi-700">
                          Total payable & QR verification are confirmed separately upon admin review.
                        </p>
                      </div>
                    )}
                  </>
                )}

                {bookingError && <p className="text-xs font-semibold text-red-600">{bookingError}</p>}

                <button
                  type="submit"
                  disabled={bookingBusy || !availabilityInfo?.available}
                  className="w-full rounded-xl bg-hampi-900 py-3 text-sm font-bold text-mysore-400 transition hover:bg-hampi-700 disabled:opacity-50"
                >
                  {bookingBusy
                    ? 'Submitting...'
                    : !hasPricedStay
                    ? 'Confirm Booking'
                    : user
                    ? paymentMethod === 'pay_at_property'
                      ? 'Confirm Pay-at-Property Booking'
                      : paymentMethod === 'manual_upi'
                      ? 'Confirm Booking'
                      : 'Pay Now'
                    : 'Sign In to Book'}
                </button>

                <p className="flex items-center justify-center gap-1 text-[11px] text-hampi-700">
                  <ShieldCheck className="h-3.5 w-3.5 text-ghats-500" />{' '}
                  {hasPricedStay
                    ? 'Free cancellation up to 48 hours before check-in'
                    : 'Cancel before approval at no cost'}
                </p>

                {(!hasPricedStay || resort.listingStatus === 'listed') && (
                  <p className="border-t border-hampi-100 pt-3 text-center text-[11px] text-hampi-600">
                    Own or manage {resort.name}?{' '}
                    <Link
                      to={user?.role === 'resort_owner' ? '/dashboard/owner' : '/signup?role=resort_owner'}
                      className="font-bold text-ghats-700 underline"
                    >
                      Claim this listing
                    </Link>
                  </p>
                )}
              </form>
            )}
          </div>
        </aside>
      </div>

      {/* Full Property Photo Gallery Lightbox */}
      {lightboxIndex !== null && galleryImages[lightboxIndex] && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          onClick={() => setLightboxIndex(null)}
          role="dialog"
          aria-modal="true"
          aria-label={`${resort.name} full photo gallery`}
        >
          <button
            type="button"
            onClick={() => setLightboxIndex(null)}
            aria-label="Close gallery"
            className="absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
          >
            <X className="h-6 w-6" />
          </button>

          {galleryImages.length > 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setLightboxIndex((i) => (i - 1 + galleryImages.length) % galleryImages.length);
              }}
              aria-label="Previous photo"
              className="absolute left-3 sm:left-6 rounded-full bg-white/15 p-2.5 text-white hover:bg-white/25"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
          )}

          <div className="max-h-[85vh] max-w-4xl text-center" onClick={(e) => e.stopPropagation()}>
            <img
              src={galleryImages[lightboxIndex].url}
              alt={galleryImages[lightboxIndex].alt || `${resort.name} photo ${lightboxIndex + 1}`}
              referrerPolicy="no-referrer"
              className="mx-auto max-h-[75vh] w-auto rounded-2xl object-contain"
            />
            <p className="mt-3 text-xs text-white/85">
              {galleryImages[lightboxIndex].alt || resort.name} ({lightboxIndex + 1} / {galleryImages.length})
            </p>
          </div>

          {galleryImages.length > 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setLightboxIndex((i) => (i + 1) % galleryImages.length);
              }}
              aria-label="Next photo"
              className="absolute right-3 sm:right-6 rounded-full bg-white/15 p-2.5 text-white hover:bg-white/25"
            >
              <ChevronRight className="h-6 w-6" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
