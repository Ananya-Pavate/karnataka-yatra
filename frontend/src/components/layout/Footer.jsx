// ==============================================================================
// Site Footer Component
// Fixed navigation links across Regions (All/North/South Karnataka), Plan &
// Support routes (/about, /contact, /help, /privacy, /terms, /credits),
// and verified official Karnataka Tourism & social channels.
// ==============================================================================
import { Link } from 'react-router-dom';
import { Compass, Mail, ShieldCheck, ExternalLink } from 'lucide-react';

const REGION_LINKS = [
  { label: 'All Karnataka', to: '/destinations' },
  { label: 'North Karnataka', to: `/destinations?region=${encodeURIComponent('North Karnataka')}` },
  { label: 'South Karnataka', to: `/destinations?region=${encodeURIComponent('South Karnataka')}` },
];

export default function Footer() {
  return (
    <footer className="mt-16 border-t border-hampi-200 bg-hampi-900 text-hampi-100">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-2 lg:grid-cols-4">
        <div>
          <Link to="/" className="flex items-center gap-2 font-serif text-xl font-bold text-mysore-400">
            <Compass className="h-6 w-6" /> One State Many Worlds
          </Link>
          <p className="mt-3 text-sm text-hampi-100/80 leading-relaxed">
            Discover 199 destinations across North &amp; South Karnataka — from Chalukyan stone
            wonders and Adil Shahi domes to rainforest peaks, coffee estates, and Arabian Sea shores.
          </p>
          <p className="mt-4 flex items-center gap-1.5 text-xs text-mysore-400">
            <ShieldCheck className="h-4 w-4" /> Server-verified bookings &amp; curated public listings
          </p>
        </div>

        <div>
          <h4 className="font-serif text-base font-bold text-mysore-400">Explore Regions</h4>
          <ul className="mt-3 space-y-1.5 text-sm">
            {REGION_LINKS.map((item) => (
              <li key={item.label}>
                <Link to={item.to} className="hover:text-mysore-400 transition">
                  {item.label}
                </Link>
              </li>
            ))}
            <li>
              <Link to="/districts" className="hover:text-mysore-400 transition">
                All 31 Districts
              </Link>
            </li>
          </ul>
          <h4 className="mt-5 font-serif text-sm font-bold text-mysore-400">Platform &amp; Legal</h4>
          <ul className="mt-2 space-y-1.5 text-sm">
            <li><Link to="/help" className="hover:text-mysore-400 transition">Help &amp; FAQs</Link></li>
            <li><Link to="/privacy" className="hover:text-mysore-400 transition">Privacy Policy</Link></li>
            <li><Link to="/terms" className="hover:text-mysore-400 transition">Terms &amp; Conditions</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="font-serif text-base font-bold text-mysore-400">Plan Your Trip</h4>
          <ul className="mt-3 space-y-1.5 text-sm">
            <li><Link to="/destinations" className="hover:text-mysore-400 transition">Destinations</Link></li>
            <li><Link to="/resorts" className="hover:text-mysore-400 transition">Resorts &amp; Stays</Link></li>
            <li><Link to="/packages" className="hover:text-mysore-400 transition">Tour Packages</Link></li>
            <li><Link to="/festivals" className="hover:text-mysore-400 transition">Festival Calendar</Link></li>
            <li><Link to="/stories" className="hover:text-mysore-400 transition">Travel Stories</Link></li>
            <li><Link to="/about" className="hover:text-mysore-400 transition">About Us</Link></li>
            <li><Link to="/contact" className="hover:text-mysore-400 transition">Contact &amp; Support</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="font-serif text-base font-bold text-mysore-400">Travel Desk &amp; Connect</h4>
          <ul className="mt-3 space-y-2 text-sm text-hampi-100/80">
            <li className="flex items-center gap-2">
              <Mail className="h-4 w-4 shrink-0 text-mysore-400" />
              <a href="mailto:pavate.ananya@gmail.com" className="hover:text-mysore-400 transition">
                pavate.ananya@gmail.com
              </a>
            </li>
          </ul>
          <p className="mt-4 text-xs font-bold uppercase tracking-wider text-mysore-400">
            Official Karnataka Tourism Channels
          </p>
          <ul className="mt-2 flex flex-wrap gap-3 text-xs text-hampi-100/85">
            <li>
              <a
                href="https://karnatakatourism.org"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 underline hover:text-mysore-400"
              >
                Website <ExternalLink className="h-3 w-3" />
              </a>
            </li>
            <li>
              <a
                href="https://www.instagram.com/karnatakaworld/"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-mysore-400"
              >
                Instagram
              </a>
            </li>
            <li>
              <a
                href="https://www.facebook.com/KarnatakaWorld/"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-mysore-400"
              >
                Facebook
              </a>
            </li>
            <li>
              <a
                href="https://twitter.com/karnatakaworld"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-mysore-400"
              >
                X / Twitter
              </a>
            </li>
            <li>
              <a
                href="https://www.youtube.com/channel/UCWG2rwsJMUmFGywx4itZciw"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-mysore-400"
              >
                YouTube
              </a>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-hampi-800/70 bg-black/20 py-4 text-center text-xs text-hampi-200/75 px-4">
        <div className="mx-auto flex flex-col items-center justify-between gap-2 sm:flex-row max-w-7xl">
          <span>
            © {new Date().getFullYear()} One State Many Worlds. Crafted for authentic heritage, wild &amp; coastal discovery.
          </span>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link to="/privacy" className="underline underline-offset-2 hover:text-mysore-400 transition">
              Privacy Policy
            </Link>
            <span>•</span>
            <Link to="/terms" className="underline underline-offset-2 hover:text-mysore-400 transition">
              Terms &amp; Conditions
            </Link>
            <span>•</span>
            <Link
              to="/credits#photo-credits"
              className="underline underline-offset-2 hover:text-mysore-400 transition"
            >
              Photo credits (Wikimedia Commons)
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
