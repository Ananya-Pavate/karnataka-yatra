// ==============================================================================
// Responsive Mobile-First Navigation Bar with Notification Bell
// ==============================================================================
import { useState, useEffect } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Bell, Menu, X, Compass, User, LogOut, CheckCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import api from '../../api/client';

const NAV_LINKS = [
  { to: '/destinations', label: 'Places' },
  { to: '/resorts', label: 'Resorts' },
  { to: '/packages', label: 'Packages' },
  { to: '/festivals', label: 'Festivals' },
  { to: '/stories', label: 'Stories' },
  { to: '/contact', label: 'Contact & FAQs' },
];

export default function Navbar() {
  const { user, unreadCount, setUnreadCount, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [ownerPromptOpen, setOwnerPromptOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const navigate = useNavigate();

  const handleListYourResort = () => {
    setMobileOpen(false);
    if (!user) {
      navigate('/signup?role=resort_owner');
      return;
    }
    if (user.role === 'resort_owner') {
      navigate('/dashboard/owner');
      return;
    }
    if (user.role === 'customer') {
      setOwnerPromptOpen(true);
    }
  };

  const dashboardPath =
    user?.role === 'admin'
      ? '/dashboard/admin'
      : user?.role === 'resort_owner'
      ? '/dashboard/owner'
      : '/dashboard/customer';

  const loadNotifications = async () => {
    if (!user) return;
    try {
      const { data } = await api.get('/notifications?limit=8');
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (bellOpen && user) {
      loadNotifications();
    }
  }, [bellOpen, user]);

  const handleMarkRead = async (id) => {
    try {
      const { data } = await api.patch(`/notifications/${id}/read`);
      setUnreadCount(data.unreadCount);
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, isRead: true } : n))
      );
    } catch {
      // ignore
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      setUnreadCount(0);
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch {
      // ignore
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-hampi-200/80 bg-hampi-50/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-3 sm:px-6">
        <Link to="/" className="flex min-w-0 items-center gap-2 sm:gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-hampi-900 text-mysore-400 shadow-sm sm:h-10 sm:w-10">
            <Compass className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <span className="block font-serif text-[15px] font-bold leading-tight text-hampi-900 sm:text-lg">
              One State Many Worlds
            </span>
            <span className="block truncate text-[9px] font-semibold uppercase tracking-wider text-ghats-700 sm:text-[10px] sm:tracking-widest">
              ಕರ್ನಾಟಕ • Discover Karnataka
            </span>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden lg:flex items-center gap-5 text-sm font-medium text-hampi-700">
          {NAV_LINKS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `transition hover:text-hampi-900 ${
                  isActive ? 'font-bold text-hampi-900 underline decoration-mysore-500 decoration-2 underline-offset-4' : ''
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-2.5">
          {user && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setBellOpen((o) => !o)}
                aria-label="Notifications"
                className="relative flex h-10 w-10 items-center justify-center rounded-full border border-hampi-200 bg-white text-hampi-900 hover:bg-hampi-100"
              >
                <Bell className="h-4.5 w-4.5" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {bellOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-hampi-200 bg-white p-3 shadow-xl z-50">
                  <div className="flex items-center justify-between border-b border-hampi-100 pb-2">
                    <span className="text-sm font-bold text-hampi-900">Notifications</span>
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="flex items-center gap-1 text-xs font-semibold text-ghats-700 hover:underline"
                    >
                      <CheckCheck className="w-3.5 h-3.5" /> Mark all read
                    </button>
                  </div>
                  <div className="mt-2 max-h-72 space-y-2 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="py-4 text-center text-xs text-hampi-700">No alerts yet.</p>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n._id}
                          onClick={() => !n.isRead && handleMarkRead(n._id)}
                          className={`cursor-pointer rounded-xl p-2.5 text-xs transition ${
                            n.isRead ? 'bg-hampi-50/50 text-hampi-700' : 'bg-mysore-100/60 text-hampi-900 font-medium'
                          }`}
                        >
                          <p className="font-bold">{n.title}</p>
                          <p className="mt-0.5 line-clamp-2">{n.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                  <Link
                    to={dashboardPath}
                    onClick={() => setBellOpen(false)}
                    className="mt-2 block rounded-lg bg-hampi-100 py-1.5 text-center text-xs font-semibold text-hampi-900 hover:bg-hampi-200"
                  >
                    Open Dashboard Alerts
                  </Link>
                </div>
              )}
            </div>
          )}

          {user ? (
            <div className="hidden sm:flex items-center gap-2">
              <Link
                to={dashboardPath}
                className="flex items-center gap-1.5 rounded-full bg-hampi-900 px-4 py-2 text-xs font-semibold text-mysore-400 hover:bg-hampi-700"
              >
                <User className="h-3.5 w-3.5" />
                {user.name}
              </Link>
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  navigate('/');
                }}
                aria-label="Logout"
                className="flex items-center gap-1 rounded-full border border-hampi-200 bg-white px-3 py-2 text-xs font-semibold text-hampi-900 hover:bg-hampi-100"
              >
                <LogOut className="h-3.5 w-3.5" /> Logout
              </button>
              {user.role !== 'admin' && (
                <button
                  type="button"
                  onClick={handleListYourResort}
                  className="rounded-full bg-ghats-700 px-4 py-2 text-xs font-semibold text-white hover:bg-ghats-500"
                >
                  List Your Resort
                </button>
              )}
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-2">
              <Link
                to="/login"
                className="rounded-full border border-hampi-300 bg-white px-4 py-2 text-xs font-semibold text-hampi-900 hover:bg-hampi-100"
              >
                Sign In
              </Link>
              <button
                type="button"
                onClick={handleListYourResort}
                className="rounded-full bg-ghats-700 px-4 py-2 text-xs font-semibold text-white hover:bg-ghats-500"
              >
                List Your Resort
              </button>
            </div>
          )}

          {/* Mobile Hamburger */}
          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-hampi-200 bg-white text-hampi-900 lg:hidden"
            aria-label="Toggle Menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-hampi-200 bg-white px-4 py-4 lg:hidden">
          <div className="flex flex-col space-y-2">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-hampi-900 hover:bg-hampi-50"
              >
                {item.label}
              </Link>
            ))}
            <div className="border-t border-hampi-100 pt-3 flex flex-wrap gap-2">
              {user ? (
                <>
                  <Link
                    to={dashboardPath}
                    onClick={() => setMobileOpen(false)}
                    className="rounded-full bg-hampi-900 px-4 py-2 text-xs font-semibold text-mysore-400"
                  >
                    {user.name}
                  </Link>
                  <button
                    type="button"
                    onClick={async () => {
                      await logout();
                      setMobileOpen(false);
                      navigate('/');
                    }}
                    className="rounded-full border border-hampi-300 px-4 py-2 text-xs font-semibold text-hampi-900"
                  >
                    Logout
                  </button>
                  {user.role !== 'admin' && (
                    <button
                      type="button"
                      onClick={handleListYourResort}
                      className="rounded-full bg-ghats-700 px-4 py-2 text-xs font-semibold text-white"
                    >
                      List Your Resort
                    </button>
                  )}
                </>
              ) : (
                <>
                  <Link
                    to="/login"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-full bg-hampi-900 px-4 py-2 text-xs font-semibold text-mysore-400"
                  >
                    Sign In
                  </Link>
                  <button
                    type="button"
                    onClick={handleListYourResort}
                    className="rounded-full bg-ghats-700 px-4 py-2 text-xs font-semibold text-white"
                  >
                    List Your Resort
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Customer "List Your Resort" Prompt Banner/Modal */}
      {ownerPromptOpen && (
        <div
          onClick={() => setOwnerPromptOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-sm rounded-2xl border border-hampi-200 bg-white p-6 shadow-2xl text-center space-y-4"
          >
            <h3 className="font-serif text-xl font-bold text-hampi-900">List Your Property</h3>
            <p className="text-sm text-hampi-700">
              Create a Resort Owner account to list your property
            </p>
            <div className="flex items-center justify-center gap-3">
              <Link
                to="/signup?role=resort_owner"
                onClick={() => setOwnerPromptOpen(false)}
                className="rounded-xl bg-ghats-700 px-4 py-2 text-xs font-bold text-white hover:bg-ghats-500"
              >
                Create Resort Owner Account
              </Link>
              <button
                type="button"
                onClick={() => setOwnerPromptOpen(false)}
                className="rounded-xl border border-hampi-200 px-4 py-2 text-xs font-semibold text-hampi-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
