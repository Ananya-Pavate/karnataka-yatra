// ==============================================================================
// Full-Screen Landing Page ("/")
// Redirects logged-in users by role:
//  - customer -> /home (Home / Places discovery hub)
//  - resort_owner -> /dashboard/owner
//  - admin -> /dashboard/admin
// Anonymous visitors see the 80vh centered hero slideshow, Hidden Gems,
// Top Regions, Why Book With Us, and Footer.
// ==============================================================================
import { useState, useEffect } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Compass, ShieldCheck, MapPin, Sparkles, CalendarCheck, ArrowRight } from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import DestinationCard from '../../components/cards/DestinationCard';
import ImageWithFallback from '../../components/common/ImageWithFallback';
import SmartSearchBar from '../../components/search/SmartSearchBar';

const HERO_SLIDES = [
  {
    key: 'hampi',
    desktop: '/images/hero/hampi.jpg',
    mobile: '/images/hero/hampi-mobile.jpg',
    caption: 'Hampi, Vijayanagara',
    focalPoint: 'center 42%',
    alt: 'Stone pavilion on Hemakuta Hill overlooking Virupaksha Temple gopura and boulder hills in Hampi, Vijayanagara',
  },
  {
    key: 'mysore-palace',
    desktop: '/images/hero/mysore-palace.jpg',
    mobile: '/images/hero/mysore-palace-mobile.jpg',
    caption: 'Mysore Palace, Mysuru',
    focalPoint: 'center 62%',
    alt: 'Indo-Saracenic domes, arches, and gardens of Mysore Palace under a blue sky in Mysuru',
  },
  {
    key: 'jog-falls',
    desktop: '/images/hero/jog-falls.jpg',
    mobile: '/images/hero/jog-falls-mobile.jpg',
    caption: 'Jog Falls, Shivamogga',
    focalPoint: 'center 38%',
    alt: 'Four monsoon cascades of Jog Falls plunging down forested cliffs in Shivamogga',
  },
  {
    key: 'gokarna',
    desktop: '/images/hero/gokarna.jpg',
    mobile: '/images/hero/gokarna-mobile.jpg',
    caption: 'Gokarna, Uttara Kannada',
    focalPoint: 'center 50%',
    alt: 'Sandy cove, gentle Arabian Sea waves, and green coastal headland at Half Moon Beach in Gokarna, Uttara Kannada',
  },
  {
    key: 'coorg',
    desktop: '/images/hero/coorg.jpg',
    mobile: '/images/hero/coorg-mobile.jpg',
    caption: 'Coorg, Kodagu',
    focalPoint: 'center 52%',
    alt: 'Lush green Tadiandamol mountain slopes and drifting clouds in Coorg, Kodagu',
  },
  {
    key: 'badami',
    desktop: '/images/hero/badami.jpg',
    mobile: '/images/hero/badami-mobile.jpg',
    caption: 'Badami, Bagalkot',
    focalPoint: 'center 48%',
    alt: 'Bhutanatha sandstone temples reflected in Agastya Lake beneath red cliffs in Badami, Bagalkot',
  },
  {
    key: 'chikmagaluru',
    desktop: '/images/hero/chikmagaluru.jpg',
    mobile: '/images/hero/chikmagaluru-mobile.jpg',
    caption: 'Chikmagaluru, Chikkamagaluru',
    focalPoint: 'center 35%',
    alt: 'Rolling green peaks and shola forest valleys of Mullayanagiri in Chikkamagaluru',
  },
];

const TOP_REGIONS = [
  {
    name: 'North Karnataka',
    tagline: 'Hampi boulders, Badami caves & Gol Gumbaz',
    image: '/images/regions/north-karnataka.jpg',
  },
  {
    name: 'Malnad',
    tagline: 'Coorg coffee estates, Chikmagaluru & Jog Falls',
    image: '/images/regions/malnad.jpg',
  },
  {
    name: 'Coastal',
    tagline: 'Gokarna cliffs, Udupi temples & Malpe islands',
    image: '/images/regions/coastal.jpg',
  },
  {
    name: 'Old Mysore',
    tagline: 'Mysuru palaces, Hoysala art & Bandipur safaris',
    image: '/images/regions/old-mysore.jpg',
  },
  {
    name: 'Bengaluru region',
    tagline: 'Lalbagh gardens, Nandi Hills & granite treks',
    image: '/images/regions/bengaluru-region.jpg',
  },
];

const WHY_BOOK_WITH_US = [
  {
    icon: MapPin,
    title: 'Smart Karnataka Search',
    desc: 'Search in English, ಕನ್ನಡ, or with typos — automatically resolves regions and nearby stays within 50–100 km.',
  },
  {
    icon: ShieldCheck,
    title: 'Admin-Verified Resorts',
    desc: 'Every resort owner and property is manually vetted before going live, with verified-stay guest reviews.',
  },
  {
    icon: CalendarCheck,
    title: 'Flexible Cancellation & Pay at Property',
    desc: 'Enjoy free cancellation up to 48 hours before check-in or lock rooms with Pay at Property.',
  },
  {
    icon: Sparkles,
    title: 'Live Weather & Invoices',
    desc: 'Check Open-Meteo forecasts for every destination and download PDF confirmations right from your dashboard.',
  },
];

export default function LandingPage() {
  const { user, loading } = useAuth();
  const [hiddenGems, setHiddenGems] = useState([]);
  const [slideIndex, setSlideIndex] = useState(0);
  const [mobileMissing, setMobileMissing] = useState({});
  const [failedSlides, setFailedSlides] = useState({});

  useEffect(() => {
    const timer = setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 6000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    api
      .get('/destinations?offbeat=true&limit=6')
      .then(async (res) => {
        const list = res.data.destinations || [];
        if (list.length > 0) {
          setHiddenGems(list.slice(0, 6));
        } else {
          const fallback = await api.get('/destinations?category=Adventure&limit=6');
          setHiddenGems(fallback.data.destinations || []);
        }
      })
      .catch(() => setHiddenGems([]));
  }, []);

  if (!loading && user) {
    if (user.role === 'admin') return <Navigate to="/dashboard/admin" replace />;
    if (user.role === 'resort_owner') return <Navigate to="/dashboard/owner" replace />;
    return <Navigate to="/home" replace />;
  }

  const activeSlide = HERO_SLIDES[slideIndex];

  return (
    <div style={{ backgroundColor: 'var(--ky-bg-warm)', color: 'var(--ky-text-dark)' }}>
      {/* Centered ~80vh Hero Slideshow (min 560px, max 760px on desktop; expands cleanly on phones if needed) */}
      <section
        className="relative flex min-h-[560px] items-center justify-center overflow-hidden text-white md:h-[80vh] md:max-h-[760px]"
        style={{
          background:
            'linear-gradient(135deg, var(--ky-hero-grad-from) 0%, #153D3E 52%, var(--ky-hero-grad-to) 100%)',
        }}
      >
        {HERO_SLIDES.map((slide, idx) => {
          const isActive = idx === slideIndex;
          const isFailed = Boolean(failedSlides[slide.key]);
          const useMobileFallback = Boolean(mobileMissing[slide.key]);

          return (
            <div
              key={slide.key}
              aria-hidden={!isActive}
              className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${
                isActive ? 'opacity-100' : 'pointer-events-none opacity-0'
              }`}
            >
              {!isFailed && (
                <img
                  src={slide.desktop}
                  srcSet={!useMobileFallback ? `${slide.mobile} 800w, ${slide.desktop} 1920w` : undefined}
                  sizes="100vw"
                  alt={slide.alt}
                  loading={idx === 0 ? 'eager' : 'lazy'}
                  decoding={idx === 0 ? 'sync' : 'async'}
                  style={{ objectFit: 'cover', objectPosition: slide.focalPoint }}
                  onError={(e) => {
                    const failedSrc = e.currentTarget.currentSrc || '';
                    if (!useMobileFallback && failedSrc.includes('-mobile.')) {
                      setMobileMissing((prev) => ({ ...prev, [slide.key]: true }));
                    } else {
                      setFailedSlides((prev) => ({ ...prev, [slide.key]: true }));
                    }
                  }}
                  className="h-full w-full object-cover"
                />
              )}
            </div>
          );
        })}

        {/* Light transparent-to-40% black gradient (clear top, slightly darker at bottom) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(to bottom, rgba(0, 0, 0, 0.08) 0%, rgba(0, 0, 0, 0.22) 55%, rgba(0, 0, 0, 0.40) 100%)',
          }}
        />

        {/* Vertically Centered Hero Content */}
        <div className="relative z-10 mx-auto w-full max-w-4xl px-4 py-12 pb-14 text-center sm:px-6 md:py-10">
          <span
            className="inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-semibold uppercase tracking-widest backdrop-blur-sm"
            style={{
              backgroundColor: 'rgba(0, 0, 0, 0.45)',
              borderColor: 'var(--ky-gold)',
              color: 'var(--ky-gold)',
            }}
          >
            <Compass className="h-3.5 w-3.5" /> ಕರ್ನಾಟಕ ಯಾತ್ರೆ • One State, Many Worlds
          </span>

          <h1
            className="mt-5 font-display text-4xl font-bold leading-tight text-white sm:text-5xl lg:text-6xl"
            style={{ textShadow: '0 2px 16px rgba(0, 0, 0, 0.72)' }}
          >
            Journey Through <span style={{ color: 'var(--ky-gold)' }}>Karnataka</span>
          </h1>

          <p
            className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-white sm:text-lg"
            style={{ textShadow: '0 2px 12px rgba(0, 0, 0, 0.78)' }}
          >
            Smart search across Karnataka, 100+ places in English & ಕನ್ನಡ, heritage palaces, coffee estate stays, and easy booking.
          </p>

          {/* White Search Bar */}
          <div className="mx-auto mt-6 max-w-2xl text-left">
            <SmartSearchBar
              buttonClassName="text-white hover:opacity-90"
              buttonStyle={{ backgroundColor: 'var(--ky-primary)' }}
            />
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3.5">
            <Link
              to="/home"
              className="rounded-2xl border px-7 py-3.5 text-sm font-bold text-white shadow-xl transition hover:opacity-95 sm:text-base"
              style={{
                backgroundColor: 'var(--ky-primary)',
                borderColor: 'var(--ky-gold)',
              }}
            >
              Explore Karnataka
            </Link>
            <Link
              to="/login"
              className="rounded-2xl border border-white/75 bg-black/40 px-7 py-3.5 text-sm font-bold text-white backdrop-blur-sm transition hover:bg-black/55 sm:text-base"
            >
              Login / Sign up
            </Link>
          </div>
        </div>

        {/* Corner Caption */}
        <div
          aria-live="polite"
          className="absolute bottom-3 right-3 z-10 rounded-full bg-black/55 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm sm:bottom-4 sm:right-5"
        >
          {activeSlide.caption}
        </div>
      </section>

      {/* Hidden Gems (Offbeat Places) */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--ky-primary)' }}>
              Off The Beaten Path
            </p>
            <h2 className="font-serif text-3xl font-bold" style={{ color: 'var(--ky-text-dark)' }}>
              Hidden Gems of Karnataka
            </h2>
          </div>
          <Link
            to="/destinations?offbeat=true"
            className="flex items-center gap-1 text-sm font-semibold transition hover:underline"
            style={{ color: 'var(--ky-primary)' }}
          >
            All Hidden Gems <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {hiddenGems.map((dest) => (
            <DestinationCard key={dest._id} destination={dest} />
          ))}
        </div>
      </section>

      {/* Top Regions */}
      <section className="py-14" style={{ backgroundColor: '#F2EEE6' }}>
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="mb-7">
            <p className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--ky-primary)' }}>
              Five Distinct Worlds
            </p>
            <h2 className="font-serif text-3xl font-bold" style={{ color: 'var(--ky-text-dark)' }}>
              Top Regions to Explore
            </h2>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
            {TOP_REGIONS.map((reg) => (
              <Link
                key={reg.name}
                to={`/destinations?region=${encodeURIComponent(reg.name)}`}
                className="group relative h-64 overflow-hidden rounded-3xl text-white shadow-md"
                style={{ backgroundColor: 'var(--ky-primary)' }}
              >
                <ImageWithFallback
                  src={reg.image}
                  title={reg.name}
                  region={reg.name}
                  alt={`${reg.name} region in Karnataka`}
                  className="h-full w-full object-cover opacity-90 transition duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
                <div className="absolute bottom-0 p-5">
                  <h3 className="font-serif text-xl font-bold" style={{ color: 'var(--ky-gold)' }}>
                    {reg.name}
                  </h3>
                  <p className="mt-1 text-xs text-white/90">{reg.tagline}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Why Book With Us */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="mb-8 text-center">
          <p className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--ky-primary)' }}>
            Built for Karnataka Travelers
          </p>
          <h2 className="font-serif text-3xl font-bold" style={{ color: 'var(--ky-text-dark)' }}>
            Why Book With Us
          </h2>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {WHY_BOOK_WITH_US.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-2xl border p-6 shadow-sm"
                style={{
                  backgroundColor: 'var(--ky-surface)',
                  borderColor: 'var(--ky-border)',
                }}
              >
                <span
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl border"
                  style={{
                    backgroundColor: '#EAF2EE',
                    borderColor: 'var(--ky-gold)',
                    color: 'var(--ky-primary)',
                  }}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <h3 className="mt-4 font-serif text-lg font-bold" style={{ color: 'var(--ky-text-dark)' }}>
                  {item.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed" style={{ color: 'var(--ky-text-muted)' }}>
                  {item.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
