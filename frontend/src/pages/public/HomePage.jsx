// ==============================================================================
// Home Page
// Hero banner + SmartSearchBar, 6 Categories, Featured Destinations,
// Popular Resorts & Tour Packages, Testimonials, and Newsletter Signup.
// ==============================================================================
import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Landmark, Trees, Umbrella, Mountain, Sparkles, Compass, ArrowRight, Quote } from 'lucide-react';
import api from '../../api/client';
import SmartSearchBar from '../../components/search/SmartSearchBar';
import DestinationCard from '../../components/cards/DestinationCard';
import ResortCard from '../../components/cards/ResortCard';
import ImageWithFallback from '../../components/common/ImageWithFallback';

const CATEGORIES = [
  { name: 'Heritage', icon: Landmark, desc: 'Hampi, Badami & Hoysala temples', color: 'bg-amber-50 text-amber-900 border-amber-200' },
  { name: 'Wildlife', icon: Trees, desc: 'Bandipur, Nagarhole & Kabini', color: 'bg-ghats-50 text-ghats-900 border-ghats-100' },
  { name: 'Beaches', icon: Umbrella, desc: 'Gokarna, Malpe & Karwar', color: 'bg-sky-50 text-sky-900 border-sky-200' },
  { name: 'Hill Stations', icon: Mountain, desc: 'Coorg, Chikmagaluru & Agumbe', color: 'bg-emerald-50 text-emerald-900 border-emerald-200' },
  { name: 'Temples', icon: Sparkles, desc: 'Udupi, Kollur & Shravanabelagola', color: 'bg-orange-50 text-orange-900 border-orange-200' },
  { name: 'Adventure', icon: Compass, desc: 'Dandeli rafting & Kudremukh treks', color: 'bg-stone-100 text-hampi-900 border-hampi-200' },
];

const TESTIMONIALS = [
  {
    name: 'Siddharth Nair',
    city: 'Bengaluru',
    quote: 'Searching "Haveri" automatically showed us nearby North Karnataka heritage wonders and resorts within 80 km. Effortless planning!',
  },
  {
    name: 'Priya Venkatesh',
    city: 'Mysuru',
    quote: 'Booked a Chikmagaluru coffee estate stay with Pay at Property and got our PDF itinerary & confirmation instantly.',
  },
  {
    name: 'Rohan Kamath',
    city: 'Mangaluru',
    quote: 'Having Kannada names alongside live Open-Meteo weather and verified-stay reviews made our Hampi-Badami road trip unforgettable.',
  },
];

export default function HomePage() {
  const [featuredDestinations, setFeaturedDestinations] = useState([]);
  const [popularResorts, setPopularResorts] = useState([]);
  const [packages, setPackages] = useState([]);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterMsg, setNewsletterMsg] = useState('');

  useEffect(() => {
    const loadHomeData = async () => {
      try {
        const [destRes, resortRes, pkgRes] = await Promise.all([
          api.get('/destinations?featured=true&limit=6'),
          api.get('/resorts?featured=true&limit=6'),
          api.get('/content/packages?featured=true'),
        ]);
        setFeaturedDestinations(destRes.data.destinations || []);
        let stays = resortRes.data.resorts || [];
        if (stays.length === 0) {
          const fallbackRes = await api.get('/resorts?limit=6');
          stays = fallbackRes.data.resorts || [];
        }
        setPopularResorts(stays);
        setPackages(pkgRes.data.packages || []);
      } catch {
        // Handled cleanly if backend is offline
      }
    };
    loadHomeData();
  }, []);

  const handleNewsletter = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.post('/content/newsletter', { email: newsletterEmail });
      setNewsletterMsg(data.message);
      setNewsletterEmail('');
    } catch (err) {
      setNewsletterMsg(err.response?.data?.message || 'Unable to subscribe right now.');
    }
  };

  return (
    <div>
      {/* Hero Banner with Hampi / Mysore Warm Gradient Overlay */}
      <section className="relative overflow-hidden bg-hampi-900 text-white">
        <ImageWithFallback
          src="/images/hero/karnataka-hero.jpg"
          isHeroBackground
          region="North Karnataka"
          alt="Hampi Vijayanagara stone temple ruins at golden sunrise, Karnataka"
          className="absolute inset-0 h-full w-full object-cover opacity-40"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-hampi-900/70 via-hampi-900/55 to-hampi-900/90" />

        <div className="relative mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24 text-center">
          <span className="inline-block rounded-full border border-mysore-400/50 bg-hampi-900/60 px-4 py-1 text-xs font-semibold uppercase tracking-widest text-mysore-400">
            ಕರ್ನಾಟಕ ಯಾತ್ರೆ • Discover Karnataka
          </span>
          <h1 className="mt-4 font-display text-3xl font-bold leading-tight sm:text-5xl lg:text-6xl">
            Discover Every Corner of <span className="text-mysore-400">Karnataka</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-sm sm:text-base text-hampi-100/90">
            Smart search across Karnataka, 100+ places in English & ಕನ್ನಡ, heritage palaces, coffee estate stays, and easy booking.
          </p>

          <div className="mx-auto mt-8 max-w-3xl text-left">
            <SmartSearchBar />
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs text-hampi-100/85">
              <span>Try searching:</span>
              {['Hampi', 'Mysoor', 'ಹಂಪಿ', 'Haveri', 'Coorg', 'Gokarna'].map((sample) => (
                <Link
                  key={sample}
                  to={`/search?q=${encodeURIComponent(sample)}`}
                  className="rounded-full bg-white/15 px-3 py-1 hover:bg-mysore-400 hover:text-hampi-900 transition"
                >
                  {sample}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 6 Categories */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="flex items-end justify-between mb-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-ghats-700">Curated Themes</p>
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-hampi-900">
              Explore by Experience
            </h2>
          </div>
          <Link to="/destinations" className="text-sm font-semibold text-hampi-700 hover:text-hampi-900 flex items-center gap-1">
            All Places <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            return (
              <Link
                key={cat.name}
                to={`/destinations?category=${encodeURIComponent(cat.name)}`}
                className={`rounded-2xl border p-4 transition hover:-translate-y-1 hover:shadow-md ${cat.color}`}
              >
                <Icon className="h-6 w-6" />
                <h3 className="mt-3 font-serif text-base font-bold">{cat.name}</h3>
                <p className="mt-1 text-xs opacity-80">{cat.desc}</p>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Featured Destinations */}
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="flex items-end justify-between mb-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-ghats-700">Must-Visit Landmarks</p>
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-hampi-900">
              Featured Karnataka Places
            </h2>
          </div>
          <Link to="/destinations" className="text-sm font-semibold text-hampi-700 hover:text-hampi-900 flex items-center gap-1">
            Browse Places <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {featuredDestinations.map((dest) => (
            <DestinationCard key={dest._id} destination={dest} />
          ))}
        </div>
      </section>

      {/* Popular Resorts */}
      <section className="bg-hampi-100/70 py-12 mt-8">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex items-end justify-between mb-6">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-ghats-700">Handpicked Stays</p>
              <h2 className="font-serif text-2xl sm:text-3xl font-bold text-hampi-900">
                Heritage Resorts, Coffee Estates & Camps
              </h2>
            </div>
            <Link to="/resorts" className="text-sm font-semibold text-hampi-700 hover:text-hampi-900 flex items-center gap-1">
              View All Stays <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {popularResorts.map((resort) => (
              <ResortCard key={resort._id} resort={resort} />
            ))}
          </div>
        </div>
      </section>

      {/* Tour Packages */}
      {packages.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <div className="flex items-end justify-between mb-6">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-ghats-700">Ready Itineraries</p>
              <h2 className="font-serif text-2xl sm:text-3xl font-bold text-hampi-900">
                Popular Karnataka Tour Packages
              </h2>
            </div>
            <Link to="/packages" className="text-sm font-semibold text-hampi-700 hover:text-hampi-900 flex items-center gap-1">
              All Packages <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {packages.map((pkg) => (
              <Link
                key={pkg._id}
                to="/packages"
                className="group overflow-hidden rounded-2xl border border-hampi-200 bg-white shadow-sm hover:shadow-lg transition flex flex-col"
              >
                <div className="relative h-40 overflow-hidden">
                  <ImageWithFallback
                    src={pkg.image}
                    title={pkg.title}
                    subtitle={pkg.region}
                    region={pkg.region}
                    alt={`${pkg.title} tour package in ${pkg.region}, Karnataka`}
                    className="h-full w-full object-cover group-hover:scale-105 transition duration-500"
                  />
                  <span className="absolute left-3 top-3 rounded-full bg-hampi-900/85 px-2.5 py-0.5 text-[11px] font-semibold text-mysore-400">
                    {pkg.durationDays}D / {pkg.durationNights}N
                  </span>
                </div>
                <div className="p-4 flex flex-col flex-1">
                  <span className="text-[11px] font-semibold uppercase text-ghats-700">{pkg.region}</span>
                  <h3 className="mt-1 font-serif text-base font-bold text-hampi-900">{pkg.title}</h3>
                  <p className="mt-1.5 text-xs text-hampi-700 line-clamp-2">{pkg.summary}</p>
                  <p className="mt-auto pt-3 text-sm font-bold text-hampi-900">
                    ₹{pkg.pricePerPersonInr.toLocaleString('en-IN')}{' '}
                    <span className="text-xs font-normal text-hampi-700">/ person</span>
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Testimonials & Newsletter */}
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="grid gap-8 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <h2 className="font-serif text-2xl font-bold text-hampi-900 mb-4">Traveler Stories & Trust</h2>
            <div className="grid gap-4 sm:grid-cols-3">
              {TESTIMONIALS.map((t) => (
                <div key={t.name} className="rounded-2xl border border-hampi-200 bg-white p-5 shadow-sm">
                  <Quote className="h-5 w-5 text-mysore-500" />
                  <p className="mt-3 text-xs text-hampi-700 leading-relaxed">“{t.quote}”</p>
                  <p className="mt-4 text-xs font-bold text-hampi-900">{t.name}</p>
                  <p className="text-[11px] text-hampi-500">{t.city}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-ghats-700 p-6 text-white shadow-lg flex flex-col justify-center">
            <p className="text-xs font-bold uppercase tracking-widest text-mysore-400">Seasonal Alerts</p>
            <h3 className="mt-1 font-serif text-2xl font-bold">Karnataka Travel Dispatch</h3>
            <p className="mt-2 text-xs text-ghats-100">
              Get monsoon waterfall alerts, Mysuru Dasara guides, and curated resort offers.
            </p>
            <form onSubmit={handleNewsletter} className="mt-4 space-y-2.5">
              <input
                type="email"
                required
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl px-3.5 py-2.5 text-sm text-hampi-900 focus:outline-none"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-mysore-400 px-4 py-2.5 text-sm font-bold text-hampi-900 hover:bg-mysore-500 transition"
              >
                Subscribe Now
              </button>
            </form>
            {newsletterMsg && <p className="mt-2 text-xs text-mysore-100">{newsletterMsg}</p>}
          </div>
        </div>
      </section>
    </div>
  );
}
