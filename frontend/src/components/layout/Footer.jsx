// ==============================================================================
// One State Many Worlds Footer
// ==============================================================================
import { Link } from 'react-router-dom';
import { Compass, Mail } from 'lucide-react';

const REGIONS = ['Coastal', 'Malnad', 'North Karnataka', 'Old Mysore', 'Bengaluru region'];

export default function Footer() {
  return (
    <footer className="mt-16 bg-hampi-900 text-hampi-100">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-4">
        <div>
          <div className="flex items-center gap-2 text-mysore-400">
            <Compass className="h-6 w-6" />
            <span className="font-serif text-xl font-bold">One State Many Worlds</span>
          </div>
          <p className="mt-3 text-sm text-hampi-200/90 leading-relaxed">
            Discover all of Karnataka — from Hampi boulders and Western Ghats coffee estates to Karavali beaches and Mysuru palaces.
          </p>
        </div>

        <div>
          <h4 className="font-serif text-base font-bold text-mysore-400">Explore Regions</h4>
          <ul className="mt-3 space-y-1.5 text-sm">
            {REGIONS.map((region) => (
              <li key={region}>
                <Link
                  to={`/destinations?region=${encodeURIComponent(region)}`}
                  className="hover:text-mysore-400 transition"
                >
                  {region}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h4 className="font-serif text-base font-bold text-mysore-400">Plan & Connect</h4>
          <ul className="mt-3 space-y-1.5 text-sm">
            <li><Link to="/destinations" className="hover:text-mysore-400">Browse Places</Link></li>
            <li><Link to="/resorts" className="hover:text-mysore-400">Resorts & Homestays</Link></li>
            <li><Link to="/packages" className="hover:text-mysore-400">Tour Packages</Link></li>
            <li><Link to="/festivals" className="hover:text-mysore-400">Festival Calendar</Link></li>
            <li><Link to="/about" className="hover:text-mysore-400">About & Travel Tips</Link></li>
            <li><Link to="/contact" className="hover:text-mysore-400">Contact & FAQs</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="font-serif text-base font-bold text-mysore-400">Travel Desk</h4>
          <div className="mt-3 text-sm">
            <a
              href="mailto:pavate.ananya@gmail.com"
              className="inline-flex items-center gap-2 hover:text-mysore-400 transition break-all"
            >
              <Mail className="h-4 w-4 shrink-0 text-mysore-400" />
              <span>pavate.ananya@gmail.com</span>
            </a>
          </div>
        </div>
      </div>

      <div className="border-t border-hampi-700/60 px-4 py-4 text-center text-xs text-hampi-200/75 space-y-1">
        <p>© {new Date().getFullYear()} One State Many Worlds • Exclusive Tourism & Resort Booking Platform for Karnataka, India.</p>
        <p className="text-[11px] text-hampi-200/75">
          <Link to="/credits#photo-credits" className="underline text-mysore-400 hover:text-mysore-100">
            Photo credits
          </Link>{' '}
          — Wikimedia Commons photographers & open licences.
        </p>
      </div>
    </footer>
  );
}
