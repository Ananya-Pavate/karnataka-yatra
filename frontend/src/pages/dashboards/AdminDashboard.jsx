// ==============================================================================
// Admin Command Center Dashboard
// Analytics (popular regions/resorts, revenue, bookings over time),
// Owner & Resort Approvals, Commission Settings, Bookings & Refunds,
// Users, Destinations/Packages/Blogs/Reviews CMS, Enquiries, and Notifications.
// ==============================================================================
import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, ShieldCheck, Settings, RotateCcw, Check, X, Trash2 } from 'lucide-react';
import api from '../../api/client';
import NotificationPanel from '../../components/common/NotificationPanel';

export default function AdminDashboard() {
  const [tab, setTab] = useState('analytics');
  const [analytics, setAnalytics] = useState(null);
  const [users, setUsers] = useState([]);
  const [resorts, setResorts] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [payments, setPayments] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [enquiries, setEnquiries] = useState([]);
  const [settings, setSettings] = useState({ commissionPercent: 12, freeCancellationHours: 48, partialRefundPercent: 50 });
  const [msg, setMsg] = useState('');

  // Quick Add Destination CMS Form
  const [newDest, setNewDest] = useState({
    name: '',
    name_kn: '',
    district: 'Haveri',
    region: 'North Karnataka',
    latitude: 14.7951,
    longitude: 75.3991,
    category: 'Temples',
    best_season: 'Winter',
    budget_level: 'budget',
    short_description: '',
    image: '/images/destinations/custom-destination.jpg',
  });

  const loadAll = async () => {
    try {
      const [anRes, usrRes, resRes, bkRes, payRes, revRes, enqRes] = await Promise.all([
        api.get('/admin/analytics'),
        api.get('/admin/users'),
        api.get('/admin/resorts'),
        api.get('/admin/bookings'),
        api.get('/admin/payments'),
        api.get('/admin/reviews'),
        api.get('/admin/enquiries'),
      ]);
      setAnalytics(anRes.data);
      if (anRes.data.settings) setSettings(anRes.data.settings);
      setUsers(usrRes.data.users || []);
      setResorts(resRes.data.resorts || []);
      setBookings(bkRes.data.bookings || []);
      setPayments(payRes.data.payments || []);
      setReviews(revRes.data.reviews || []);
      setEnquiries(enqRes.data.enquiries || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const reviewOwner = async (ownerId, status) => {
    const rejectionReason = status === 'rejected' ? window.prompt('Rejection reason:') || 'Incomplete details' : '';
    const { data } = await api.patch(`/auth/owners/${ownerId}/approval`, { status, rejectionReason });
    setMsg(data.message);
    loadAll();
  };

  const reviewResort = async (resortId, status) => {
    const rejectionReason = status === 'rejected' ? window.prompt('Rejection reason:') || 'Incomplete property info' : '';
    const { data } = await api.patch(`/resorts/${resortId}/approval`, { status, rejectionReason });
    setMsg(data.message);
    loadAll();
  };

  const editResortQuick = async (r) => {
    const nextName = window.prompt('Stay name:', r.name);
    if (!nextName) return;
    const nextPrice = Number(window.prompt('Starting price per night (INR):', String(r.startingPricePerNight || 2500)));
    if (Number.isNaN(nextPrice) || nextPrice < 500) return;
    const { data } = await api.patch(`/resorts/${r._id}`, {
      name: nextName.trim(),
      startingPricePerNight: nextPrice,
    });
    setMsg(data.message || 'Stay updated.');
    loadAll();
  };

  const deleteResortListing = async (r) => {
    if (!window.confirm(`Remove "${r.name}" and its rooms permanently?`)) return;
    const { data } = await api.delete(`/resorts/${r._id}`);
    setMsg(data.message || 'Stay removed.');
    loadAll();
  };

  const saveSettings = async (e) => {
    e.preventDefault();
    const { data } = await api.patch('/admin/settings', settings);
    setMsg(data.message);
    loadAll();
  };

  const processRefund = async (paymentId) => {
    if (!window.confirm('Process refund for this payment via Razorpay?')) return;
    try {
      const { data } = await api.post(`/payments/${paymentId}/refund`, { reason: 'Admin refund' });
      setMsg(data.message);
      loadAll();
    } catch (err) {
      setMsg(err.response?.data?.message || 'Refund failed.');
    }
  };

  const createDestination = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/destinations', newDest);
      setMsg(`Destination "${newDest.name}" added.`);
      setNewDest({ ...newDest, name: '', name_kn: '', short_description: '' });
      loadAll();
    } catch (err) {
      setMsg(err.response?.data?.message || 'Failed to add destination.');
    }
  };

  const toggleReview = async (id) => {
    await api.patch(`/admin/reviews/${id}/approval`);
    loadAll();
  };

  const deleteReview = async (id) => {
    await api.delete(`/admin/reviews/${id}`);
    loadAll();
  };

  const toggleUserActive = async (id) => {
    await api.patch(`/admin/users/${id}/toggle-active`);
    loadAll();
  };

  const owners = users.filter((u) => u.role === 'resort_owner');
  const kpis = analytics?.kpis || {};

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
      <div className="rounded-3xl bg-hampi-900 p-6 text-white flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-mysore-400">One State Many Worlds Administration</span>
          <h1 className="font-serif text-3xl font-bold">Admin Command Center</h1>
          <Link to="/change-password" className="mt-1 inline-block text-xs underline text-mysore-400">Change Password</Link>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
          <div className="rounded-2xl bg-white/10 px-4 py-2.5">
            <p className="text-[11px] text-hampi-200">Gross Revenue</p>
            <p className="text-lg font-bold">₹{(kpis.grossRevenue || 0).toLocaleString('en-IN')}</p>
          </div>
          <div className="rounded-2xl bg-mysore-400 px-4 py-2.5 text-hampi-900">
            <p className="text-[11px] font-bold">Commission ({settings.commissionPercent}%)</p>
            <p className="text-lg font-bold">₹{(kpis.totalCommission || 0).toLocaleString('en-IN')}</p>
          </div>
          <div className="rounded-2xl bg-white/10 px-4 py-2.5">
            <p className="text-[11px] text-hampi-200">Pending Owners</p>
            <p className="text-lg font-bold">{kpis.pendingOwners || 0}</p>
          </div>
          <div className="rounded-2xl bg-white/10 px-4 py-2.5">
            <p className="text-[11px] text-hampi-200">Pending Resorts</p>
            <p className="text-lg font-bold">{kpis.pendingResorts || 0}</p>
          </div>
        </div>
      </div>

      {msg && (
        <div className="rounded-2xl border border-ghats-500/30 bg-ghats-50 p-3.5 text-sm font-semibold text-ghats-900">
          {msg}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'analytics', label: 'Analytics & Settings' },
          { id: 'approvals', label: `Approvals (${(kpis.pendingOwners || 0) + (kpis.pendingResorts || 0)})` },
          { id: 'bookings', label: `Bookings & Payments (${bookings.length})` },
          { id: 'users', label: `Users (${users.length})` },
          { id: 'cms', label: 'CMS & Reviews' },
          { id: 'notifications', label: 'All Alerts' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-full px-4 py-2 text-xs font-bold border transition ${
              tab === t.id
                ? 'bg-hampi-900 text-mysore-400 border-hampi-900'
                : 'bg-white text-hampi-700 border-hampi-200 hover:bg-hampi-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Analytics & Commission Settings */}
      {tab === 'analytics' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-6">
            <div className="rounded-2xl border border-hampi-200 bg-white p-5">
              <h2 className="flex items-center gap-2 font-serif text-xl font-bold text-hampi-900 mb-4">
                <BarChart3 className="h-5 w-5 text-ghats-700" /> Bookings & Revenue Over Time
              </h2>
              {(analytics?.bookingsOverTime || []).length === 0 ? (
                <p className="text-sm text-hampi-700">No bookings recorded yet.</p>
              ) : (
                <div className="space-y-2">
                  {analytics.bookingsOverTime.map((row) => (
                    <div key={row._id} className="flex items-center gap-3 text-xs">
                      <span className="w-24 font-mono text-hampi-700">{row._id}</span>
                      <div className="flex-1 rounded-full bg-hampi-100 h-4 overflow-hidden">
                        <div
                          className="h-full bg-ghats-500"
                          style={{ width: `${Math.min(100, row.bookings * 15)}%` }}
                        />
                      </div>
                      <span className="font-bold text-hampi-900">
                        {row.bookings} booking(s) • ₹{row.revenue.toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-hampi-200 bg-white p-5">
                <h3 className="font-serif text-lg font-bold text-hampi-900 mb-3">Resorts by Region</h3>
                {(analytics?.popularRegions || []).map((r) => (
                  <div key={r._id} className="flex justify-between py-1 text-xs border-b border-hampi-50">
                    <span>{r._id}</span>
                    <span className="font-bold">{r.resortCount} resorts</span>
                  </div>
                ))}
              </div>
              <div className="rounded-2xl border border-hampi-200 bg-white p-5">
                <h3 className="font-serif text-lg font-bold text-hampi-900 mb-3">Top Booked Resorts</h3>
                {(analytics?.popularResorts || []).map((p, i) => (
                  <div key={i} className="flex justify-between py-1 text-xs border-b border-hampi-50">
                    <span className="truncate pr-2">{p.resort?.name || 'Resort'}</span>
                    <span className="font-bold">{p.bookingsCount} • ₹{p.revenue.toLocaleString('en-IN')}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <form onSubmit={saveSettings} className="rounded-2xl border border-hampi-200 bg-white p-5 space-y-3 text-sm h-fit">
            <h2 className="flex items-center gap-2 font-serif text-xl font-bold text-hampi-900">
              <Settings className="h-5 w-5 text-mysore-700" /> Commission & Policies
            </h2>
            <div>
              <label className="block text-xs font-semibold text-hampi-700 mb-1">Platform Commission (%)</label>
              <input
                type="number"
                min="0"
                max="50"
                value={settings.commissionPercent}
                onChange={(e) => setSettings({ ...settings, commissionPercent: e.target.value })}
                className="w-full rounded-xl border border-hampi-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-hampi-700 mb-1">Free Cancellation Window (Hours)</label>
              <input
                type="number"
                min="0"
                value={settings.freeCancellationHours}
                onChange={(e) => setSettings({ ...settings, freeCancellationHours: e.target.value })}
                className="w-full rounded-xl border border-hampi-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-hampi-700 mb-1">Partial Refund (%) after window</label>
              <input
                type="number"
                min="0"
                max="100"
                value={settings.partialRefundPercent}
                onChange={(e) => setSettings({ ...settings, partialRefundPercent: e.target.value })}
                className="w-full rounded-xl border border-hampi-200 px-3 py-2"
              />
            </div>
            <button type="submit" className="w-full rounded-xl bg-hampi-900 py-2.5 text-xs font-bold text-mysore-400">
              Save Commission Settings
            </button>
          </form>
        </div>
      )}

      {/* Tab 2: Owner & Resort Approvals */}
      {tab === 'approvals' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-hampi-200 bg-white p-5 space-y-3">
            <h2 className="flex items-center gap-2 font-serif text-xl font-bold text-hampi-900">
              <ShieldCheck className="h-5 w-5 text-ghats-700" /> Resort Owners ({owners.length})
            </h2>
            {owners.map((o) => (
              <div key={o._id} className="rounded-xl border border-hampi-100 bg-hampi-50/60 p-3.5 text-xs flex items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-hampi-900">{o.ownerProfile?.businessName || o.name}</p>
                  <p className="text-hampi-700">{o.name} • {o.email} • {o.ownerProfile?.district}</p>
                  <p className="mt-1 font-semibold uppercase text-ghats-700">Status: {o.ownerProfile?.approvalStatus}</p>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => reviewOwner(o._id, 'approved')}
                    className="rounded-lg bg-ghats-700 p-2 text-white"
                    title="Approve Owner"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => reviewOwner(o._id, 'rejected')}
                    className="rounded-lg bg-red-600 p-2 text-white"
                    title="Reject Owner"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-hampi-200 bg-white p-5 space-y-3">
            <h2 className="font-serif text-xl font-bold text-hampi-900">Resorts ({resorts.length})</h2>
            {resorts.map((r) => (
              <div key={r._id} className="rounded-xl border border-hampi-100 bg-hampi-50/60 p-3.5 text-xs flex items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-hampi-900">
                    {r.name}{' '}
                    {r.isSampleListing && (
                      <span className="ml-1 rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-hampi-700 border">
                        {r.sampleLabel || 'Sample listing'}
                      </span>
                    )}
                  </p>
                  <p className="text-hampi-700">
                    {r.stayGroup || 'Resorts'} • {r.district} ({r.region}) • ₹{r.startingPricePerNight} • Owner: {r.owner?.name || 'Deleted user'}
                  </p>
                  <p className="mt-1 font-semibold uppercase text-mysore-700">Status: {r.approvalStatus}</p>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => editResortQuick(r)}
                    className="rounded-lg border border-hampi-300 bg-white px-2 py-1 text-[11px] font-bold text-hampi-900"
                    title="Edit Stay"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => reviewResort(r._id, 'approved')}
                    className="rounded-lg bg-ghats-700 p-2 text-white"
                    title="Approve Resort"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => reviewResort(r._id, 'rejected')}
                    className="rounded-lg bg-red-600 p-2 text-white"
                    title="Reject Resort"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteResortListing(r)}
                    className="rounded-lg border border-red-200 bg-red-50 p-2 text-red-700 hover:bg-red-100"
                    title="Remove Resort Listing"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 3: Bookings & Payments + Refunds */}
      {tab === 'bookings' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-hampi-200 bg-white p-5 overflow-x-auto">
            <h2 className="font-serif text-xl font-bold text-hampi-900 mb-3">All Payments & Refunds</h2>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-hampi-200 text-hampi-700">
                  <th className="py-2 pr-3">Booking</th>
                  <th className="py-2 pr-3">Customer</th>
                  <th className="py-2 pr-3">Method</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Action</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => {
                  const displayMethod = p.method?.replace(/_/g, ' ');
                  const displayAmount = p.bookingAmount || p.amount || 0;
                  return (
                    <tr key={p._id} className="border-b border-hampi-100">
                      <td className="py-2 pr-3 font-mono font-bold">{p.booking?.bookingCode}</td>
                      <td className="py-2 pr-3">{p.customer?.name || 'Deleted user'}</td>
                      <td className="py-2 pr-3 uppercase">{displayMethod}</td>
                      <td className="py-2 pr-3 font-bold">₹{Number(displayAmount).toLocaleString('en-IN')}</td>
                      <td className="py-2 pr-3 uppercase font-semibold">{p.status}</td>
                      <td className="py-2">
                        {p.status === 'captured' && (
                          <button
                            type="button"
                            onClick={() => processRefund(p._id)}
                            className="flex items-center gap-1 rounded-lg bg-purple-100 px-2.5 py-1 font-bold text-purple-900"
                          >
                            <RotateCcw className="h-3 w-3" /> Refund
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {payments.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-4 text-center text-hampi-600">
                      No payments recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 4: Users */}
      {tab === 'users' && (
        <div className="rounded-2xl border border-hampi-200 bg-white p-5 overflow-x-auto">
          <h2 className="font-serif text-xl font-bold text-hampi-900 mb-3">Registered Users</h2>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-hampi-200 text-hampi-700">
                <th className="py-2 pr-3">Name</th>
                <th className="py-2 pr-3">Email</th>
                <th className="py-2 pr-3">Role</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u._id} className="border-b border-hampi-100">
                  <td className="py-2 pr-3 font-bold">{u.name}</td>
                  <td className="py-2 pr-3">{u.email}</td>
                  <td className="py-2 pr-3 uppercase">{u.role}</td>
                  <td className="py-2 pr-3">{u.isActive ? 'Active' : 'Disabled'}</td>
                  <td className="py-2">
                    <button
                      type="button"
                      onClick={() => toggleUserActive(u._id)}
                      className="rounded-lg border border-hampi-300 px-2.5 py-1 font-semibold"
                    >
                      {u.isActive ? 'Disable' : 'Enable'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 5: CMS & Reviews & Enquiries */}
      {tab === 'cms' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <form onSubmit={createDestination} className="rounded-2xl border border-hampi-200 bg-white p-5 space-y-3 text-sm">
            <h2 className="font-serif text-xl font-bold text-hampi-900">Add New Karnataka Destination</h2>
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                value={newDest.name}
                onChange={(e) => setNewDest({ ...newDest, name: e.target.value })}
                placeholder="English Name"
                className="rounded-xl border border-hampi-200 px-3 py-2"
              />
              <input
                required
                value={newDest.name_kn}
                onChange={(e) => setNewDest({ ...newDest, name_kn: e.target.value })}
                placeholder="Kannada Name (ಕನ್ನಡ)"
                className="rounded-xl border border-hampi-200 px-3 py-2"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                value={newDest.district}
                onChange={(e) => setNewDest({ ...newDest, district: e.target.value })}
                placeholder="District"
                className="rounded-xl border border-hampi-200 px-3 py-2"
              />
              <select
                value={newDest.region}
                onChange={(e) => setNewDest({ ...newDest, region: e.target.value })}
                className="rounded-xl border border-hampi-200 bg-hampi-50 px-3 py-2"
              >
                {['Coastal', 'Malnad', 'North Karnataka', 'Old Mysore', 'Bengaluru region'].map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
            <textarea
              required
              rows={2}
              value={newDest.short_description}
              onChange={(e) => setNewDest({ ...newDest, short_description: e.target.value })}
              placeholder="Short description"
              className="w-full rounded-xl border border-hampi-200 p-3"
            />
            <button type="submit" className="rounded-xl bg-hampi-900 px-4 py-2 text-xs font-bold text-mysore-400">
              Publish Destination
            </button>
          </form>

          <div className="rounded-2xl border border-hampi-200 bg-white p-5 space-y-3">
            <h2 className="font-serif text-xl font-bold text-hampi-900">Reviews & Enquiries</h2>
            <div className="max-h-56 overflow-y-auto space-y-2">
              {reviews.map((rev) => (
                <div key={rev._id} className="flex items-center justify-between rounded-xl bg-hampi-50 p-2.5 text-xs">
                  <div>
                    <p className="font-bold">{rev.user?.name || 'Deleted user'} • ★{rev.rating}</p>
                    <p className="text-hampi-700">{rev.comment}</p>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => toggleReview(rev._id)}
                      className="rounded-lg bg-white px-2 py-1 font-semibold border"
                    >
                      {rev.isApproved ? 'Hide' : 'Approve'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteReview(rev._id)}
                      className="rounded-lg bg-red-50 p-1.5 text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="border-t border-hampi-100 pt-3">
              <p className="text-xs font-bold text-hampi-900 mb-1.5">Recent Enquiries ({enquiries.length})</p>
              <div className="max-h-36 overflow-y-auto space-y-1.5 text-xs">
                {enquiries.map((e) => (
                  <p key={e._id} className="rounded bg-hampi-50 px-2.5 py-1">
                    <strong>{e.type}:</strong> {e.email} — {e.message || e.subject}
                  </p>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'notifications' && <NotificationPanel />}
    </div>
  );
}
