// ==============================================================================
// About, Contact (Enquiry Form + Email), FAQs & Travel Tips Page
// ==============================================================================
import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { Mail, HelpCircle, Compass, Send, Camera, Shield, FileText } from 'lucide-react';
import api from '../../api/client';

const PHOTO_CREDITS = [
  {
    place: 'Hampi, Vijayanagara',
    photographer: 'Ingo Mehling',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Hampi_-_Hemakuta_Hill,_Virupaksha_Temple.jpg',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
  },
  {
    place: 'Mysore Palace, Mysuru',
    photographer: 'Hari R',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Mysore_Palace_(1).jpg',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0',
  },
  {
    place: 'Jog Falls, Shivamogga',
    photographer: 'Nikhilb239',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Jog_Falls_05092016.jpg',
    license: 'CC BY 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/3.0',
  },
  {
    place: 'Gokarna, Uttara Kannada',
    photographer: 'Photos Worldwide',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:1-Halfmoon_beach_Gokarna_Karnatak_India.jpg',
    license: 'CC0 1.0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/deed.en',
  },
  {
    place: 'Coorg, Kodagu',
    photographer: 'Jyotirmoy',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Tadiandamol_Valley,_Western_Ghats.jpg',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
  },
  {
    place: 'Badami, Bagalkot',
    photographer: 'Ravimgpm',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Bhutanatha_group_of_temples,_Badami.jpg',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
  },
  {
    place: 'Chikmagaluru, Chikkamagaluru',
    photographer: 'RakeshRaju M',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Mullayanagiri,_Chikmagalur_district_of_Karnataka.jpg',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
  },
];

const FAQS = [
  {
    q: 'How does the 48-hour cancellation & refund policy work?',
    a: 'Cancel at least 48 hours before your check-in date for a 100% refund. Cancellations within 48 hours of check-in receive a 50% partial refund processed directly to your Razorpay payment method.',
  },
  {
    q: 'Can I book a resort without paying online upfront?',
    a: 'Yes! Resorts supporting Pay at Property let you lock your room instantly with status "confirmed - payment pending" and pay directly at check-in.',
  },
  {
    q: 'What happens after I submit a booking for admin approval?',
    a: 'Your selected room and dates are immediately held while our admin team reviews and approves your booking. Pending bookings awaiting verification stay held for up to 48 hours; if rejected or not approved in time, the reserved room dates are automatically released back into inventory.',
  },
  {
    q: 'Who can leave resort reviews?',
    a: 'Only verified guests who have completed a stay at that resort can publish resort reviews, ensuring authentic traveler feedback.',
  },
];

const TRAVEL_TIPS = [
  'Best Season: October–March is comfortable across Hampi, Badami, Mysuru, and Coastal beaches; July–September transforms Malnad waterfalls (Jog, Abbey, Unchalli).',
  'Ghats & Forests: Book Karnataka Ecotourism / Bandipur safari slots in advance on weekends and carry valid photo ID.',
  'Language: Kannada is spoken statewide alongside English and Hindi in major hubs—try a warm "Namaskara!" when arriving.',
  'Getting Around: KSRTC Airavat buses and South Western Railway / Konkan Railway connect places across Karnataka reliably.',
];

export default function AboutContactFaqPage() {
  const location = useLocation();
  const [form, setForm] = useState({ name: '', email: '', phone: '', subject: '', message: '' });
  const [statusMsg, setStatusMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const pathToSection = {
      '/about': 'about-section',
      '/contact': 'contact-section',
      '/faqs': 'help-section',
      '/help': 'help-section',
      '/privacy': 'privacy-policy',
      '/terms': 'terms-and-conditions',
      '/credits': 'photo-credits',
    };
    const hashId = location.hash ? location.hash.slice(1) : '';
    const targetId = hashId || pathToSection[location.pathname];
    if (targetId) {
      const el = document.getElementById(targetId);
      if (el) {
        setTimeout(() => el.scrollIntoView({ behavior: 'smooth' }), 60);
        return;
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [location.pathname, location.hash]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setStatusMsg('');
    try {
      const { data } = await api.post('/content/enquiries', form);
      setStatusMsg(data.message);
      setForm({ name: '', email: '', phone: '', subject: '', message: '' });
    } catch (err) {
      setStatusMsg(err.response?.data?.message || 'Unable to submit enquiry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 space-y-12">
      {/* About Banner */}
      <section id="about-section" className="rounded-3xl bg-hampi-900 p-8 text-white">
        <span className="text-xs font-bold uppercase tracking-widest text-mysore-400">About One State Many Worlds</span>
        <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-bold">
          Built Exclusively for Exploring Karnataka
        </h1>
        <p className="mt-3 max-w-3xl text-sm sm:text-base text-hampi-100 leading-relaxed">
          From the granite boulders of Hampi and UNESCO Hoysala shrines to Misty Coorg coffee estates and Arabian Sea cliffs in Gokarna, One State Many Worlds connects travelers across Karnataka with verified local resorts and region-aware discovery.
        </p>
      </section>

      <div className="grid gap-8 lg:grid-cols-2">
        {/* Contact & Email */}
        <section id="contact-section" className="rounded-3xl border border-hampi-200 bg-white p-6 sm:p-8 shadow-sm">
          <h2 className="font-serif text-2xl font-bold text-hampi-900">Contact & Trip Enquiry</h2>
          <p className="mt-1 text-xs text-hampi-700">
            Need a custom itinerary or resort assistance? Send us an enquiry below or email{' '}
            <a href="mailto:pavate.ananya@gmail.com" className="font-semibold text-ghats-700 underline">
              pavate.ananya@gmail.com
            </a>
            .
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-3 text-sm">
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Your Name"
                className="rounded-xl border border-hampi-200 px-3.5 py-2.5"
              />
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="Email Address"
                className="rounded-xl border border-hampi-200 px-3.5 py-2.5"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="Phone Number"
                className="rounded-xl border border-hampi-200 px-3.5 py-2.5"
              />
              <input
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                placeholder="Subject (e.g. Hampi 3-Day Trip)"
                className="rounded-xl border border-hampi-200 px-3.5 py-2.5"
              />
            </div>
            <textarea
              required
              rows={4}
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              placeholder="Tell us your preferred dates, region, or resort..."
              className="w-full rounded-xl border border-hampi-200 p-3.5"
            />
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={submitting}
                className="flex items-center gap-2 rounded-xl bg-hampi-900 px-5 py-2.5 text-xs font-bold text-mysore-400 hover:bg-hampi-700"
              >
                <Send className="h-4 w-4" /> {submitting ? 'Sending...' : 'Send Enquiry'}
              </button>
              <a
                href="mailto:pavate.ananya@gmail.com"
                className="flex items-center gap-2 rounded-xl border border-hampi-200 bg-hampi-50 px-5 py-2.5 text-xs font-bold text-hampi-900 hover:bg-hampi-100"
              >
                <Mail className="h-4 w-4 text-ghats-700" /> pavate.ananya@gmail.com
              </a>
            </div>
            {statusMsg && <p className="text-xs font-semibold text-ghats-700">{statusMsg}</p>}
          </form>
        </section>

        {/* Travel Tips & FAQs */}
        <section id="help-section" className="space-y-6">
          <div className="rounded-3xl border border-hampi-200 bg-white p-6 shadow-sm">
            <h2 className="flex items-center gap-2 font-serif text-xl font-bold text-hampi-900">
              <Compass className="h-5 w-5 text-ghats-700" /> Karnataka Travel Tips
            </h2>
            <ul className="mt-3 space-y-2 text-xs sm:text-sm text-hampi-700 list-disc pl-5">
              {TRAVEL_TIPS.map((tip, i) => (
                <li key={i}>{tip}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-3xl border border-hampi-200 bg-white p-6 shadow-sm space-y-3">
            <h2 className="flex items-center gap-2 font-serif text-xl font-bold text-hampi-900">
              <HelpCircle className="h-5 w-5 text-mysore-700" /> Frequently Asked Questions
            </h2>
            {FAQS.map((item) => (
              <details key={item.q} className="rounded-xl bg-hampi-50 p-3.5 text-xs sm:text-sm">
                <summary className="cursor-pointer font-bold text-hampi-900">{item.q}</summary>
                <p className="mt-2 text-hampi-700">{item.a}</p>
              </details>
            ))}
          </div>
        </section>
      </div>

      {/* Legal Sections: Privacy Policy & Terms and Conditions */}
      <div className="grid gap-8 lg:grid-cols-2">
        <section id="privacy-policy" className="rounded-3xl border border-hampi-200 bg-white p-6 sm:p-8 shadow-sm">
          <h2 className="flex items-center gap-2 font-serif text-2xl font-bold text-hampi-900">
            <Shield className="h-5 w-5 text-ghats-700" /> Privacy Policy
          </h2>
          <div className="mt-3 space-y-2.5 text-xs sm:text-sm text-hampi-700 leading-relaxed">
            <p>
              <strong>Information We Collect:</strong> We store only the name, email address, phone
              number, and trip booking records needed to manage your reservations, wishlists, and
              support enquiries on One State Many Worlds.
            </p>
            <p>
              <strong>Account & Password Security:</strong> Passwords are never exposed in API
              responses or emails and are protected using salted cryptographic hashing. Authentication
              uses secure httpOnly cookies and role-based access control.
            </p>
            <p>
              <strong>Public Accommodation Listings:</strong> Unclaimed stay details come from
              OpenStreetMap public data and link directly to their source. For privacy questions or
              data removal, contact{' '}
              <a href="mailto:pavate.ananya@gmail.com" className="font-semibold text-ghats-700 underline">
                pavate.ananya@gmail.com
              </a>
              .
            </p>
          </div>
        </section>

        <section id="terms-and-conditions" className="rounded-3xl border border-hampi-200 bg-white p-6 sm:p-8 shadow-sm">
          <h2 className="flex items-center gap-2 font-serif text-2xl font-bold text-hampi-900">
            <FileText className="h-5 w-5 text-mysore-700" /> Terms &amp; Conditions
          </h2>
          <div className="mt-3 space-y-2.5 text-xs sm:text-sm text-hampi-700 leading-relaxed">
            <p>
              <strong>Booking Approval & Holds:</strong> Submitted UPI / booking requests stay in
              Pending status with dates held for up to 48 hours pending admin verification. Unverified
              or rejected bookings automatically release held inventory.
            </p>
            <p>
              <strong>Cancellation Policy:</strong> Cancelling at least 48 hours prior to check-in
              qualifies for a 100% refund on verified paid bookings; cancellations within 48 hours
              qualify for a 50% partial refund. Pending booking requests may be cancelled by the
              traveler prior to approval at zero fee.
            </p>
            <p>
              <strong>Public-Source Stays:</strong> Public OpenStreetMap stay details carry their source
              credit; final room tariffs for unpriced public listings are confirmed by admin/property
              approval before confirmation.
            </p>
          </div>
        </section>
      </div>

      {/* Photo Credits Section */}
      <section id="photo-credits" className="rounded-3xl border border-hampi-200 bg-white p-6 sm:p-8 shadow-sm">
        <h2 className="flex items-center gap-2 font-serif text-2xl font-bold text-hampi-900">
          <Camera className="h-5 w-5 text-ghats-700" /> Photo Credits
        </h2>
        <p className="mt-1 text-xs text-hampi-700">
          Landing page hero photographs are sourced from Wikimedia Commons under open licences (also documented in <code>IMAGE_CREDITS.md</code>).
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-hampi-200 text-hampi-700">
                <th className="py-2 pr-3">Place & District</th>
                <th className="py-2 pr-3">Photographer</th>
                <th className="py-2 pr-3">Source</th>
                <th className="py-2">Licence</th>
              </tr>
            </thead>
            <tbody>
              {PHOTO_CREDITS.map((c) => (
                <tr key={c.place} className="border-b border-hampi-100">
                  <td className="py-2 pr-3 font-semibold text-hampi-900">{c.place}</td>
                  <td className="py-2 pr-3 text-hampi-800">{c.photographer}</td>
                  <td className="py-2 pr-3">
                    <a
                      href={c.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-ghats-700 underline hover:text-ghats-900"
                    >
                      Wikimedia Commons
                    </a>
                  </td>
                  <td className="py-2">
                    <a
                      href={c.licenseUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-hampi-800 underline hover:text-hampi-900"
                    >
                      {c.license}
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
