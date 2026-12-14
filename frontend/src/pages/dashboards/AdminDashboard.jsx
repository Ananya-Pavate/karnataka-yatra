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
import StayPhotoUploader from '../../components/common/StayPhotoUploader';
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
  const [enquiryFilter, setEnquiryFilter] = useState('all');
  const [reviewFilter, setReviewFilter] = useState('all');
  const [deletingReviewId, setDeletingReviewId] = useState('');
  const [deleteReviewReason, setDeleteReviewReason] = useState('');
  const [settings, setSettings] = useState({ commissionPercent: 12, freeCancellationHours: 48, partialRefundPercent: 50 });
  const [msg, setMsg] = useState('');
  const [bookingFilter, setBookingFilter] = useState('all');
  const [bookingActionId, setBookingActionId] = useState('');
  const [rejectingId, setRejectingId] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [approvingBooking, setApprovingBooking] = useState(null);
  const [resortSearch, setResortSearch] = useState('');
  const [listedStays, setListedStays] = useState([]);
  const [listedTotal, setListedTotal] = useState(0);
  const [listedPage, setListedPage] = useState(1);
  const [listedTotalPages, setListedTotalPages] = useState(1);
  const [listedSearch, setListedSearch] = useState('');
  const [listedActiveFilter, setListedActiveFilter] = useState('all');
  const [editingListed, setEditingListed] = useState(null);
  const [makingBookable, setMakingBookable] = useState(null);
  const [makeBookableBusy, setMakeBookableBusy] = useState(false);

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

  const reviewClaim = async (resortId, status) => {
    const rejectionReason = status === 'rejected' ? window.prompt('Claim rejection reason:') || 'Could not verify ownership' : '';
    const { data } = await api.patch(`/resorts/${resortId}/claim-approval`, { status, rejectionReason });
    setMsg(data.message);
    loadAll();
  };

  const openMakeBookableModal = (r) => {
    setMakingBookable({
      _id: r._id,
      name: r.name,
      roomName: 'Standard Room',
      pricePerNight: r.startingPricePerNight ? String(r.startingPricePerNight) : '',
      sourceNote: r.priceSourceNote || r.verifiedUrl || r.website || '',
    });
  };

  const submitMakeBookable = async (e) => {
    e.preventDefault();
    if (!makingBookable || makeBookableBusy) return;
    const pricePerNight = Number(makingBookable.pricePerNight);
    if (!makingBookable.roomName.trim()) {
      setMsg('Room name is required.');
      return;
    }
    if (!Number.isFinite(pricePerNight) || pricePerNight < 500) {
      setMsg('Price per night must be at least ₹500.');
      return;
    }
    if (!makingBookable.sourceNote.trim()) {
      setMsg('Source note explaining where the price came from is required.');
      return;
    }
    try {
      setMakeBookableBusy(true);
      const { data } = await api.post(`/resorts/${makingBookable._id}/verify-listing`, {
        roomName: makingBookable.roomName.trim(),
        pricePerNight,
        sourceNote: makingBookable.sourceNote.trim(),
      });
      setMsg(data.message || `"${makingBookable.name}" is now bookable.`);
      setMakingBookable(null);
      loadListedStays(listedPage, listedSearch, listedActiveFilter);
      loadAll();
    } catch (err) {
      setMsg(err.response?.data?.message || 'Failed to make stay bookable.');
    } finally {
      setMakeBookableBusy(false);
    }
  };

  const searchAdminResorts = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.get(`/admin/resorts?q=${encodeURIComponent(resortSearch.trim())}`);
      setResorts(data.resorts || []);
    } catch {
      // ignore
    }
  };

  const loadListedStays = async (targetPage = listedPage, queryStr = listedSearch, activeFilter = listedActiveFilter) => {
    try {
      const params = new URLSearchParams();
      params.set('listingStatus', 'listed');
      params.set('page', String(targetPage));
      params.set('limit', '30');
      if (queryStr.trim()) params.set('q', queryStr.trim());
      if (activeFilter === 'active') params.set('isActive', 'true');
      if (activeFilter === 'hidden') params.set('hidden', 'true');

      const { data } = await api.get(`/admin/resorts?${params.toString()}`);
      setListedStays(data.resorts || []);
      setListedTotal(data.total || 0);
      setListedPage(data.page || 1);
      setListedTotalPages(data.totalPages || 1);
    } catch {
      setListedStays([]);
    }
  };

  useEffect(() => {
    if (tab === 'listedStays') {
      loadListedStays(listedPage, listedSearch, listedActiveFilter);
    }
  }, [tab, listedPage, listedActiveFilter]);

  const toggleStayVisibility = async (r) => {
    if (r.isActive && !r.hiddenByAdmin) {
      const reason = window.prompt(
        `Reason for hiding "${r.name}" (e.g. Not a public stay / staff quarters):`,
        'Not a public stay'
      );
      if (reason === null) return;
      const { data } = await api.post(`/admin/resorts/${r._id}/hide`, { reason });
      setMsg(data.message);
    } else {
      const { data } = await api.post(`/admin/resorts/${r._id}/unhide`);
      setMsg(data.message);
    }
    loadListedStays(listedPage, listedSearch, listedActiveFilter);
    loadAll();
  };

  const markStayVerified = async (r) => {
    const { data } = await api.patch(`/admin/resorts/${r._id}/verify`, {
      verifiedUrl: r.verifiedUrl || r.website || '',
    });
    setMsg(data.message);
    loadListedStays(listedPage, listedSearch, listedActiveFilter);
    loadAll();
  };

  const saveListedStayEdit = async (e) => {
    e.preventDefault();
    if (!editingListed) return;
    const { data } = await api.patch(`/resorts/${editingListed._id}`, {
      name: editingListed.name.trim(),
      address: editingListed.address.trim(),
      contactPhone: editingListed.contactPhone.trim(),
      website: editingListed.website.trim(),
      verifiedUrl: editingListed.verifiedUrl.trim(),
    });
    setMsg(data.message || 'Listed stay updated.');
    setEditingListed(null);
    loadListedStays(listedPage, listedSearch, listedActiveFilter);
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

  const hideReview = async (id) => {
    try {
      await api.patch(`/admin/reviews/${id}/hide`, {});
      setMsg('Review hidden and ratings recalculated.');
      await loadAll();
    } catch (err) {
      setMsg(err.response?.data?.message || 'Unable to hide review.');
    }
  };

  const unhideReview = async (id) => {
    try {
      await api.patch(`/admin/reviews/${id}/unhide`, {});
      setMsg('Review published and ratings recalculated.');
      await loadAll();
    } catch (err) {
      setMsg(err.response?.data?.message || 'Unable to unhide review.');
    }
  };

  const confirmDeleteReview = async (id) => {
    try {
      await api.delete(`/admin/reviews/${id}`, {
        data: { reason: deleteReviewReason.trim() || 'Removed by moderator' },
      });
      setDeletingReviewId('');
      setDeleteReviewReason('');
      setMsg('Review deleted and ratings recalculated.');
      await loadAll();
    } catch (err) {
      setMsg(err.response?.data?.message || 'Unable to delete review.');
    }
  };

  const updateEnquiryStatus = async (id, status) => {
    try {
      await api.patch(`/admin/enquiries/${id}/status`, { status });
      await loadAll();
    } catch (err) {
      setMsg(err.response?.data?.message || 'Unable to update enquiry status.');
    }
  };

  const toggleUserActive = async (id) => {
    await api.patch(`/admin/users/${id}/toggle-active`);
    loadAll();
  };

  const approveBooking = async (booking) => {
    const needsPrice =
      Boolean(booking.isBookingRequest) ||
      (booking.amount == null && booking.priceBreakdown?.totalAmount == null);

    if (needsPrice) {
      setApprovingBooking({
        _id: booking._id,
        bookingCode: booking.bookingCode,
        resortName: booking.resort?.name || 'Stay',
        nights: booking.nights || 1,
        roomsBooked: booking.roomsBooked || 1,
        pricePerNight: '',
        sourceNote: booking.resort?.verifiedUrl || booking.resort?.website || '',
      });
      return;
    }

    if (bookingActionId) return;
    setBookingActionId(booking._id);
    setMsg('');
    try {
      const { data } = await api.post(`/admin/bookings/${booking._id}/approve`);
      setMsg(data.message);
      await loadAll();
    } catch (err) {
      setMsg(err.response?.data?.message || 'Approval failed.');
    } finally {
      setBookingActionId('');
    }
  };

  const submitApproveBookingWithPrice = async (e) => {
    e.preventDefault();
    if (!approvingBooking || bookingActionId) return;
    const pricePerNight = Number(approvingBooking.pricePerNight);
    if (!Number.isFinite(pricePerNight) || pricePerNight < 500) {
      setMsg('Confirmed price per night must be at least ₹500.');
      return;
    }
    if (!approvingBooking.sourceNote.trim()) {
      setMsg('Please enter a source note explaining where the price came from.');
      return;
    }
    setBookingActionId(approvingBooking._id);
    setMsg('');
    try {
      const { data } = await api.post(`/admin/bookings/${approvingBooking._id}/approve`, {
        pricePerNight,
        sourceNote: approvingBooking.sourceNote.trim(),
      });
      setMsg(data.message);
      setApprovingBooking(null);
      await loadAll();
    } catch (err) {
      setMsg(err.response?.data?.message || 'Approval failed.');
    } finally {
      setBookingActionId('');
    }
  };

  const confirmRejectBooking = async (bookingId) => {
    if (bookingActionId) return;
    setBookingActionId(bookingId);
    setMsg('');
    try {
      const { data } = await api.post(`/admin/bookings/${bookingId}/reject`, {
        reason: rejectReason.trim(),
      });
      setMsg(data.message);
      setRejectingId('');
      setRejectReason('');
      await loadAll();
    } catch (err) {
      setMsg(err.response?.data?.message || 'Rejection failed.');
    } finally {
      setBookingActionId('');
    }
  };

  const verifyQrPayment = async (paymentId) => {
    try {
      const { data } = await api.post(`/admin/payments/${paymentId}/verify`);
      setMsg(data.message);
      await loadAll();
    } catch (err) {
      setMsg(err.response?.data?.message || 'Payment verification failed.');
    }
  };

  const owners = users.filter((u) => u.role === 'resort_owner');
  const kpis = analytics?.kpis || {};
  const pendingBookingCount =
    kpis.pendingBookings ?? bookings.filter((b) => ['pending', 'PENDING_ADMIN_APPROVAL'].includes(b.status)).length;
  const visibleEnquiries = enquiries.filter((e) => e.type !== 'newsletter');
  const newEnquiryCount = visibleEnquiries.filter((e) => e.status === 'new').length;
  const repliedEnquiryCount = visibleEnquiries.filter((e) => e.status === 'replied').length;
  const resolvedEnquiryCount = visibleEnquiries.filter((e) => e.status === 'resolved').length;
  const filteredEnquiries = visibleEnquiries.filter((e) =>
    enquiryFilter === 'all' ? true : e.status === enquiryFilter
  );
  const filteredReviews = reviews.filter((rev) => {
    if (reviewFilter === 'published') return rev.isApproved;
    if (reviewFilter === 'hidden') return rev.moderationStatus === 'hidden';
    if (reviewFilter === 'flagged') {
      return rev.moderationStatus === 'flagged' || (rev.reports?.length || 0) > 0;
    }
    return true;
  });

  const filteredBookings = bookings.filter((b) => {
    if (bookingFilter === 'pending') return ['pending', 'PENDING_ADMIN_APPROVAL'].includes(b.status);
    if (bookingFilter === 'confirmed') {
      return ['confirmed', 'confirmed - payment pending', 'completed'].includes(b.status);
    }
    if (bookingFilter === 'cancelled') return ['cancelled', 'refunded'].includes(b.status);
    return true;
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
      <div className="rounded-3xl bg-hampi-900 p-6 text-white flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-mysore-400">One State Many Worlds Administration</span>
          <h1 className="font-serif text-3xl font-bold">Admin Command Center</h1>
          <Link to="/change-password" className="mt-1 inline-block text-xs underline text-mysore-400">Change Password</Link>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
          <div className="rounded-2xl bg-white/10 px-4 py-2.5">
            <p className="text-[11px] text-hampi-200">Gross Revenue</p>
            <p className="text-lg font-bold">₹{(kpis.grossRevenue || 0).toLocaleString('en-IN')}</p>
          </div>
          <div className="rounded-2xl bg-mysore-400 px-4 py-2.5 text-hampi-900">
            <p className="text-[11px] font-bold">Commission ({settings.commissionPercent}%)</p>
            <p className="text-lg font-bold">₹{(kpis.totalCommission || 0).toLocaleString('en-IN')}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setTab('bookings');
              setBookingFilter('pending');
            }}
            className="rounded-2xl bg-amber-400/20 border border-amber-300/40 px-4 py-2.5 text-center hover:bg-amber-400/30 transition"
          >
            <p className="text-[11px] text-mysore-200">Pending Approvals</p>
            <p className="text-lg font-bold text-mysore-400">{pendingBookingCount}</p>
          </button>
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
          { id: 'listedStays', label: 'Listed stays' },
          { id: 'bookings', label: `Bookings & Payments (${bookings.length}${pendingBookingCount ? ` • ${pendingBookingCount} pending` : ''})` },
          { id: 'users', label: `Users (${users.length})` },
          { id: 'cms', label: `CMS & Reviews${newEnquiryCount ? ` (${newEnquiryCount} new enquiries)` : ''}` },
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
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-xl font-bold text-hampi-900">Stays & Claims ({resorts.length})</h2>
              <form onSubmit={searchAdminResorts} className="flex gap-1.5 text-xs">
                <input
                  value={resortSearch}
                  onChange={(e) => setResortSearch(e.target.value)}
                  placeholder="Search stay / district..."
                  className="rounded-lg border border-hampi-200 px-2.5 py-1"
                />
                <button type="submit" className="rounded-lg bg-hampi-900 px-3 py-1 font-bold text-mysore-400">
                  Find
                </button>
              </form>
            </div>
            <div className="max-h-[540px] space-y-2.5 overflow-y-auto pr-1">
              {resorts.map((r) => {
                const hasClaimPending = r.claimRequest?.status === 'pending';
                const priceText =
                  Number(r.startingPricePerNight) > 0
                    ? `₹${r.startingPricePerNight}`
                    : 'Contact for price';
                return (
                  <div key={r._id} className="rounded-xl border border-hampi-100 bg-hampi-50/60 p-3.5 text-xs flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-hampi-900">
                        {r.name}{' '}
                        <span className="ml-1 rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold uppercase text-hampi-700 border">
                          {r.listingStatus || 'listed'}
                        </span>
                        {r.bookable === false && (
                          <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                            Not bookable
                          </span>
                        )}
                      </p>
                      <p className="text-hampi-700">
                        {r.propertyType} • {r.district} ({r.region}) • {priceText} • Owner: {r.owner?.name || 'Unclaimed'}
                      </p>
                      <p className="mt-1 font-semibold uppercase text-mysore-700">
                        Status: {r.approvalStatus}
                        {r.source ? ` • Source: ${r.source}` : ''}
                      </p>
                      {hasClaimPending && (
                        <p className="mt-1 font-bold text-amber-900">
                          Claim requested by: {r.claimRequest.claimedBy?.name || r.claimRequest.businessName} ({r.claimRequest.claimedBy?.email})
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {hasClaimPending && (
                        <>
                          <button
                            type="button"
                            onClick={() => reviewClaim(r._id, 'approved')}
                            className="rounded-lg bg-ghats-700 px-2.5 py-1 text-[11px] font-bold text-white"
                          >
                            Approve Claim
                          </button>
                          <button
                            type="button"
                            onClick={() => reviewClaim(r._id, 'rejected')}
                            className="rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white"
                          >
                            Reject Claim
                          </button>
                        </>
                      )}
                      {r.listingStatus === 'listed' && (
                        <button
                          type="button"
                          onClick={() => openMakeBookableModal(r)}
                          className="rounded-lg bg-mysore-400 px-2.5 py-1 text-[11px] font-bold text-hampi-900"
                          title="Add verified room, price & source note to make bookable"
                        >
                          Make bookable
                        </button>
                      )}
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
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Tab 2b: Listed Stays Management */}
      {tab === 'listedStays' && (
        <div className="rounded-2xl border border-hampi-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-xl font-bold text-hampi-900">
                Listed Stays ({listedTotal.toLocaleString('en-IN')})
              </h2>
              <p className="text-xs text-hampi-700">
                Review public-source OpenStreetMap stays, edit contact details, hide/unhide, mark verified, or set a verified room & price.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {[
                { id: 'all', label: 'All' },
                { id: 'active', label: 'Visible' },
                { id: 'hidden', label: 'Hidden' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setListedPage(1);
                    setListedActiveFilter(f.id);
                  }}
                  className={`rounded-full px-3 py-1 font-bold border ${
                    listedActiveFilter === f.id
                      ? 'bg-hampi-900 text-mysore-400 border-hampi-900'
                      : 'bg-hampi-50 text-hampi-700 border-hampi-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setListedPage(1);
                  loadListedStays(1, listedSearch, listedActiveFilter);
                }}
                className="flex gap-1.5"
              >
                <input
                  value={listedSearch}
                  onChange={(e) => setListedSearch(e.target.value)}
                  placeholder="Search stay name or district..."
                  className="rounded-lg border border-hampi-200 px-3 py-1.5"
                />
                <button type="submit" className="rounded-lg bg-hampi-900 px-3 py-1.5 font-bold text-mysore-400">
                  Search
                </button>
              </form>
            </div>
          </div>

          <div className="space-y-2.5">
            {listedStays.map((r) => (
              <div key={r._id} className="rounded-xl border border-hampi-100 bg-hampi-50/60 p-4 text-xs space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-hampi-900">{r.name}</span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold uppercase text-hampi-700 border">
                        {r.propertyType}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          r.isActive && !r.hiddenByAdmin ? 'bg-ghats-100 text-ghats-900' : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {r.isActive && !r.hiddenByAdmin ? 'Visible' : 'Hidden'}
                      </span>
                      {r.hiddenReason && (
                        <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-medium text-red-800 border border-red-200">
                          {r.hiddenReason}
                        </span>
                      )}
                      {r.verifiedByAdmin && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-900">
                          Verified
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-hampi-700">
                      {r.district} ({r.region}) • {r.address || 'No street address'} • Phone: {r.contactPhone || '—'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-hampi-600">
                      Source: {r.source || 'OpenStreetMap'} ({r.sourceId || '—'})
                      {r.lastVerified ? ` • Last verified: ${new Date(r.lastVerified).toLocaleDateString('en-IN')}` : ''}
                      {(r.verifiedUrl || r.website) && (
                        <>
                          {' • '}
                          <a
                            href={r.verifiedUrl || r.website}
                            target="_blank"
                            rel="noreferrer"
                            className="text-ghats-700 underline"
                          >
                            Website
                          </a>
                        </>
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setEditingListed(
                          editingListed?._id === r._id
                            ? null
                            : {
                                _id: r._id,
                                name: r.name || '',
                                address: r.address || '',
                                contactPhone: r.contactPhone || '',
                                website: r.website || '',
                                verifiedUrl: r.verifiedUrl || '',
                              }
                        )
                      }
                      className="rounded-lg border border-hampi-300 bg-white px-2.5 py-1.5 font-bold text-hampi-900"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleStayVisibility(r)}
                      className="rounded-lg border border-hampi-300 bg-white px-2.5 py-1.5 font-bold text-hampi-900"
                    >
                      {r.isActive && !r.hiddenByAdmin ? 'Hide' : 'Unhide'}
                    </button>
                    <button
                      type="button"
                      onClick={() => markStayVerified(r)}
                      className="rounded-lg bg-ghats-700 px-2.5 py-1.5 font-bold text-white"
                    >
                      {r.verifiedByAdmin ? 'Re-verify' : 'Mark Verified'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openMakeBookableModal(r)}
                      className="rounded-lg bg-mysore-400 px-2.5 py-1.5 font-bold text-hampi-900"
                    >
                      Make bookable
                    </button>
                  </div>
                </div>

                {editingListed?._id === r._id && (
                  <div className="space-y-2">
                  <form onSubmit={saveListedStayEdit} className="grid gap-2 rounded-xl border border-hampi-200 bg-white p-3 sm:grid-cols-2">
                    <input
                      required
                      value={editingListed.name}
                      onChange={(e) => setEditingListed({ ...editingListed, name: e.target.value })}
                      placeholder="Property Name"
                      className="rounded-lg border border-hampi-200 px-2.5 py-1.5"
                    />
                    <input
                      value={editingListed.contactPhone}
                      onChange={(e) => setEditingListed({ ...editingListed, contactPhone: e.target.value })}
                      placeholder="Phone"
                      className="rounded-lg border border-hampi-200 px-2.5 py-1.5"
                    />
                    <input
                      value={editingListed.address}
                      onChange={(e) => setEditingListed({ ...editingListed, address: e.target.value })}
                      placeholder="Address"
                      className="rounded-lg border border-hampi-200 px-2.5 py-1.5 sm:col-span-2"
                    />
                    <input
                      value={editingListed.website}
                      onChange={(e) => setEditingListed({ ...editingListed, website: e.target.value })}
                      placeholder="Website URL"
                      className="rounded-lg border border-hampi-200 px-2.5 py-1.5"
                    />
                    <input
                      value={editingListed.verifiedUrl}
                      onChange={(e) => setEditingListed({ ...editingListed, verifiedUrl: e.target.value })}
                      placeholder="Verified URL"
                      className="rounded-lg border border-hampi-200 px-2.5 py-1.5"
                    />
                    <div className="flex gap-2 sm:col-span-2">
                      <button type="submit" className="rounded-lg bg-hampi-900 px-3 py-1.5 font-bold text-mysore-400">
                        Save Changes
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingListed(null)}
                        className="rounded-lg border border-hampi-200 px-3 py-1.5 font-semibold text-hampi-700"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                  <StayPhotoUploader
                    resortId={r._id}
                    resortName={r.name}
                    onUploaded={() => loadListedStays(listedPage, listedSearch, listedActiveFilter)}
                  />
                  </div>
                )}
              </div>
            ))}
            {listedStays.length === 0 && (
              <p className="py-6 text-center text-xs text-hampi-600">No listed stays match this filter.</p>
            )}
          </div>

          {listedTotalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-2 text-xs font-bold">
              <button
                type="button"
                disabled={listedPage <= 1}
                onClick={() => setListedPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-hampi-200 bg-white px-3 py-1.5 disabled:opacity-40"
              >
                Previous
              </button>
              <span className="text-hampi-700">
                Page {listedPage} of {listedTotalPages}
              </span>
              <button
                type="button"
                disabled={listedPage >= listedTotalPages}
                onClick={() => setListedPage((p) => Math.min(listedTotalPages, p + 1))}
                className="rounded-lg border border-hampi-200 bg-white px-3 py-1.5 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Bookings & Payments + Refunds */}
      {tab === 'bookings' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-hampi-200 bg-white p-5 space-y-4 overflow-x-auto">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-serif text-xl font-bold text-hampi-900">
                Bookings & Approvals ({filteredBookings.length})
              </h2>
              <div className="flex flex-wrap gap-1.5 text-xs">
                {[
                  { id: 'all', label: `All (${bookings.length})` },
                  { id: 'pending', label: `Pending (${pendingBookingCount})` },
                  { id: 'confirmed', label: 'Booked' },
                  { id: 'cancelled', label: 'Cancelled / Rejected' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setBookingFilter(f.id)}
                    className={`rounded-full px-3 py-1 font-bold border transition ${
                      bookingFilter === f.id
                        ? 'bg-hampi-900 text-mysore-400 border-hampi-900'
                        : 'bg-hampi-50 text-hampi-700 border-hampi-200 hover:bg-hampi-100'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-hampi-200 text-hampi-700">
                  <th className="py-2 pr-3">Booking</th>
                  <th className="py-2 pr-3">Guest</th>
                  <th className="py-2 pr-3">Resort</th>
                  <th className="py-2 pr-3">Dates</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredBookings.map((b) => {
                  const isPending = ['pending', 'PENDING_ADMIN_APPROVAL'].includes(b.status);
                  const hasConfirmedAmount = (b.priceBreakdown?.totalAmount ?? b.amount) != null;
                  const isRequest = Boolean(b.isBookingRequest) || !hasConfirmedAmount;
                  const isRejected = b.status === 'cancelled' && (b.paymentStatus === 'rejected' || b.rejectionReason);
                  const statusLabel = isPending
                    ? isRequest
                      ? 'Pending (request)'
                      : 'Pending'
                    : b.status === 'confirmed' || b.status === 'confirmed - payment pending'
                    ? 'Booked'
                    : isRejected
                    ? 'Rejected'
                    : b.status;

                  const badgeClass = isPending
                    ? 'bg-amber-100 text-amber-900 border border-amber-300'
                    : b.status === 'confirmed' || b.status === 'completed'
                    ? 'bg-ghats-100 text-ghats-900'
                    : b.status === 'confirmed - payment pending'
                    ? 'bg-blue-100 text-blue-800'
                    : 'bg-red-100 text-red-700';

                  return (
                    <tr key={b._id} className="border-b border-hampi-100 align-top">
                      <td className="py-2.5 pr-3">
                        <span className="font-mono font-bold text-hampi-900">{b.bookingCode}</span>
                        {b.paymentStatus && (
                          <p className="mt-0.5 text-[10px] uppercase text-hampi-600">
                            {b.paymentStatus.replace(/_/g, ' ')}
                          </p>
                        )}
                      </td>
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-hampi-900">{b.guestDetails?.name || b.customer?.name || 'Guest'}</p>
                        <p className="text-[11px] text-hampi-600">{b.guestDetails?.phone || b.customer?.phone || ''}</p>
                      </td>
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-hampi-900">{b.resort?.name || 'Resort'}</p>
                        <p className="text-[11px] text-hampi-600">{b.room?.name || (isRequest ? 'Requested stay' : '')}</p>
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        {new Date(b.checkInDate).toLocaleDateString('en-IN')} →{' '}
                        {new Date(b.checkOutDate).toLocaleDateString('en-IN')}
                        <p className="text-[11px] text-hampi-600">{b.nights} night(s) • {b.guestsCount} guest(s)</p>
                      </td>
                      <td className="py-2.5 pr-3 font-bold text-hampi-900">
                        {hasConfirmedAmount
                          ? `₹${Number(b.priceBreakdown?.totalAmount ?? b.amount).toLocaleString('en-IN')}`
                          : 'Price confirmed after approval'}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className={`inline-block rounded-full px-2.5 py-0.5 font-bold uppercase ${badgeClass}`}>
                          {statusLabel}
                        </span>
                        {(b.rejectionReason || b.cancellation?.reason) && b.status === 'cancelled' && (
                          <p className="mt-1 max-w-[180px] text-[11px] text-red-700">
                            {b.rejectionReason || b.cancellation?.reason}
                          </p>
                        )}
                      </td>
                      <td className="py-2.5">
                        {isPending && (
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                disabled={bookingActionId === b._id}
                                onClick={() => approveBooking(b)}
                                className="inline-flex items-center gap-1 rounded-lg bg-ghats-700 px-2.5 py-1.5 font-bold text-white hover:bg-ghats-900 disabled:opacity-50"
                              >
                                <Check className="h-3.5 w-3.5" /> Approve
                              </button>
                              <button
                                type="button"
                                disabled={bookingActionId === b._id}
                                onClick={() => {
                                  setRejectingId(rejectingId === b._id ? '' : b._id);
                                  setRejectReason('');
                                }}
                                className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1.5 font-bold text-white hover:bg-red-700 disabled:opacity-50"
                              >
                                <X className="h-3.5 w-3.5" /> Reject
                              </button>
                            </div>
                            {rejectingId === b._id && (
                              <div className="flex flex-col gap-1.5 rounded-xl border border-red-200 bg-red-50/70 p-2">
                                <input
                                  type="text"
                                  value={rejectReason}
                                  onChange={(e) => setRejectReason(e.target.value)}
                                  placeholder="Optional rejection reason"
                                  className="w-48 rounded-lg border border-red-200 bg-white px-2 py-1 text-xs"
                                />
                                <div className="flex gap-1.5">
                                  <button
                                    type="button"
                                    disabled={bookingActionId === b._id}
                                    onClick={() => confirmRejectBooking(b._id)}
                                    className="rounded-lg bg-red-700 px-2.5 py-1 text-[11px] font-bold text-white"
                                  >
                                    Confirm Reject
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRejectingId('');
                                      setRejectReason('');
                                    }}
                                    className="rounded-lg border border-hampi-200 bg-white px-2 py-1 text-[11px] font-semibold text-hampi-700"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {filteredBookings.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-4 text-center text-hampi-600">
                      No bookings match this filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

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
                  const displayStatus = p.status?.replace(/_/g, ' ');
                  return (
                    <tr key={p._id} className="border-b border-hampi-100">
                      <td className="py-2 pr-3 font-mono font-bold">{p.booking?.bookingCode}</td>
                      <td className="py-2 pr-3">{p.customer?.name || 'Deleted user'}</td>
                      <td className="py-2 pr-3 uppercase">{displayMethod}</td>
                      <td className="py-2 pr-3 font-bold">₹{Number(displayAmount).toLocaleString('en-IN')}</td>
                      <td className="py-2 pr-3 uppercase font-semibold">
                        {displayStatus}
                        {p.verified ? (
                          <span className="ml-1.5 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
                            Verified
                          </span>
                        ) : (
                          <span className="ml-1.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                            Unverified
                          </span>
                        )}
                      </td>
                      <td className="py-2 flex flex-wrap gap-1.5">
                        {!p.verified && ['awaiting_verification', 'SUCCESS'].includes(p.status) && (
                          <button
                            type="button"
                            onClick={() => verifyQrPayment(p._id)}
                            className="rounded-lg bg-ghats-700 px-2.5 py-1 font-bold text-white"
                          >
                            Verify Payment
                          </button>
                        )}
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
                {['North Karnataka', 'South Karnataka'].map((r) => (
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

          <div className="rounded-2xl border border-hampi-200 bg-white p-5 space-y-4">
            <h2 className="font-serif text-xl font-bold text-hampi-900">Reviews & Enquiries</h2>

            {/* Guest Reviews Moderation */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-hampi-700">
                  Reviews ({reviews.length})
                </p>
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  {[
                    { id: 'all', label: 'All' },
                    { id: 'published', label: 'Published' },
                    { id: 'flagged', label: 'Flagged / Reported' },
                    { id: 'hidden', label: 'Hidden' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setReviewFilter(f.id)}
                      className={`rounded-full px-2.5 py-0.5 font-semibold border ${
                        reviewFilter === f.id
                          ? 'bg-hampi-900 text-mysore-400 border-hampi-900'
                          : 'bg-hampi-50 text-hampi-700 border-hampi-200'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="max-h-72 overflow-y-auto space-y-2.5">
                {filteredReviews.length === 0 ? (
                  <p className="text-xs text-hampi-700">No reviews in this view.</p>
                ) : (
                  filteredReviews.map((rev) => {
                    const targetLabel =
                      rev.targetType === 'resort'
                        ? `Resort: ${rev.resort?.name || 'Stay'}`
                        : `Destination: ${rev.destination?.name || 'Place'}`;
                    const bookingRef = rev.booking?.bookingCode || rev.booking?._id || '—';
                    const isHidden = !rev.isApproved || rev.moderationStatus === 'hidden' || rev.moderationStatus === 'flagged';

                    return (
                      <div key={rev._id} className="rounded-xl border border-hampi-100 bg-hampi-50 p-3 text-xs space-y-1.5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-hampi-900">
                                ★{rev.rating} • {targetLabel}
                              </span>
                              {rev.moderationStatus === 'flagged' && (
                                <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-800">
                                  Flagged ({(rev.flaggedWords || []).join(', ') || 'Filter'})
                                </span>
                              )}
                              {rev.moderationStatus === 'hidden' && (
                                <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[10px] font-bold text-stone-800">
                                  Hidden
                                </span>
                              )}
                              {rev.isApproved && (
                                <span className="rounded-full bg-ghats-100 px-2 py-0.5 text-[10px] font-bold text-ghats-900">
                                  Published
                                </span>
                              )}
                              {(rev.reports?.length || 0) > 0 && (
                                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                                  Reported ({rev.reports.length})
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-hampi-800">{rev.comment}</p>
                            <p className="mt-1 text-[11px] text-hampi-700">
                              Reviewer: <strong>{rev.user?.name || 'Deleted user'}</strong>
                              {rev.user?.email ? ` (${rev.user.email})` : ''} • Booking: <strong>{bookingRef}</strong> •{' '}
                              {new Date(rev.createdAt).toLocaleDateString('en-IN')}
                            </p>
                            {rev.ownerReply?.text && (
                              <p className="mt-1 rounded bg-white px-2 py-1 text-[11px] text-ghats-900 border border-ghats-100">
                                <strong>Owner Reply:</strong> {rev.ownerReply.text}
                              </p>
                            )}
                            {(rev.reports || []).map((rep, idx) => (
                              <p key={idx} className="mt-0.5 text-[11px] text-amber-900">
                                Report ({rep.reporterRole || 'user'}): {rep.reason}
                              </p>
                            ))}
                          </div>

                          <div className="flex flex-wrap gap-1.5 shrink-0">
                            {isHidden ? (
                              <button
                                type="button"
                                onClick={() => unhideReview(rev._id)}
                                className="rounded-lg bg-ghats-700 px-2.5 py-1 font-semibold text-white"
                              >
                                Unhide
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => hideReview(rev._id)}
                                className="rounded-lg bg-white px-2.5 py-1 font-semibold border border-hampi-200 text-hampi-900"
                              >
                                Hide
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setDeletingReviewId(deletingReviewId === rev._id ? '' : rev._id);
                                setDeleteReviewReason('');
                              }}
                              aria-label="Delete review"
                              className="rounded-lg bg-red-50 px-2 py-1 font-semibold text-red-700 border border-red-200 flex items-center gap-1"
                            >
                              <Trash2 className="h-3.5 w-3.5" /> Delete
                            </button>
                          </div>
                        </div>

                        {deletingReviewId === rev._id && (
                          <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-white p-2 border border-red-200">
                            <input
                              type="text"
                              value={deleteReviewReason}
                              onChange={(e) => setDeleteReviewReason(e.target.value)}
                              placeholder="Reason for deleting review..."
                              className="flex-1 min-w-[160px] rounded border border-hampi-200 px-2 py-1 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => confirmDeleteReview(rev._id)}
                              className="rounded bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeletingReviewId('');
                                setDeleteReviewReason('');
                              }}
                              className="rounded border px-2 py-1 text-[11px] font-semibold"
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Enquiries Inbox */}
            <div className="border-t border-hampi-100 pt-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-hampi-900">
                  Enquiries ({visibleEnquiries.length} • {newEnquiryCount} new)
                </p>
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  {[
                    { id: 'all', label: `All (${visibleEnquiries.length})` },
                    { id: 'new', label: `New (${newEnquiryCount})` },
                    { id: 'replied', label: `Replied (${repliedEnquiryCount})` },
                    { id: 'resolved', label: `Resolved (${resolvedEnquiryCount})` },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setEnquiryFilter(f.id)}
                      className={`rounded-full px-2.5 py-0.5 font-semibold border ${
                        enquiryFilter === f.id
                          ? 'bg-ghats-700 text-white border-ghats-700'
                          : 'bg-hampi-50 text-hampi-700 border-hampi-200'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="max-h-72 overflow-y-auto space-y-2 text-xs">
                {filteredEnquiries.length === 0 ? (
                  <p className="text-hampi-700">No enquiries matching this status.</p>
                ) : (
                  filteredEnquiries.map((e) => {
                    const replySubject = e.subject || `Re: Your One State Many Worlds enquiry${e.resortName ? ` — ${e.resortName}` : ''}`;
                    const replyBody = `Namaskara ${e.name || 'Traveler'},\n\nThank you for contacting One State Many Worlds regarding "${e.resortName || e.subject || 'your travel enquiry'}".\n\n`;
                    const mailtoUrl = `mailto:${encodeURIComponent(e.email)}?subject=${encodeURIComponent(replySubject)}&body=${encodeURIComponent(replyBody)}`;

                    return (
                      <div key={e._id} className="rounded-xl border border-hampi-100 bg-hampi-50 p-3 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-hampi-900">{e.name || 'Traveler'}</span>
                            <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-hampi-700 border border-hampi-200">
                              {e.type === 'stay_enquiry' ? `Stay Enquiry${e.resortName ? `: ${e.resortName}` : ''}` : 'Contact Enquiry'}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                e.status === 'resolved'
                                  ? 'bg-ghats-100 text-ghats-900'
                                  : e.status === 'replied'
                                  ? 'bg-sky-100 text-sky-900'
                                  : 'bg-amber-100 text-amber-900'
                              }`}
                            >
                              {e.status || 'new'}
                            </span>
                          </div>
                          <span className="text-[11px] text-hampi-700">
                            {new Date(e.createdAt).toLocaleDateString('en-IN')}
                          </span>
                        </div>

                        <p className="text-[11px] text-hampi-700">
                          <strong>Email:</strong> {e.email} • <strong>Phone:</strong> {e.phone || 'Not provided'}
                        </p>
                        <p className="text-hampi-900">{e.message || e.subject}</p>

                        <div className="flex flex-wrap gap-2 pt-1">
                          <a
                            href={mailtoUrl}
                            onClick={() => updateEnquiryStatus(e._id, 'replied')}
                            className="rounded-lg bg-hampi-900 px-3 py-1 text-[11px] font-bold text-mysore-400 hover:bg-hampi-700"
                          >
                            Reply
                          </a>
                          {e.status !== 'resolved' && (
                            <button
                              type="button"
                              onClick={() => updateEnquiryStatus(e._id, 'resolved')}
                              className="rounded-lg bg-ghats-700 px-3 py-1 text-[11px] font-bold text-white hover:bg-ghats-900"
                            >
                              Mark as resolved
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'notifications' && <NotificationPanel />}

      {makingBookable && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={submitMakeBookable}
            className="w-full max-w-md space-y-3 rounded-2xl border border-hampi-200 bg-white p-6 shadow-xl"
          >
            <div>
              <h3 className="font-serif text-xl font-bold text-hampi-900">Make Stay Bookable</h3>
              <p className="mt-0.5 text-xs text-hampi-700">
                Link <strong>{makingBookable.name}</strong> to the resort owner account, create a room, enable booking, and keep the public-source note.
              </p>
            </div>
            <div>
              <label className="block text-xs font-bold text-hampi-900">Room name</label>
              <input
                type="text"
                required
                value={makingBookable.roomName}
                onChange={(e) => setMakingBookable({ ...makingBookable, roomName: e.target.value })}
                placeholder="e.g. Standard Room or Riverfront Cottage"
                className="mt-1 w-full rounded-xl border border-hampi-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-hampi-900">Price per night (₹)</label>
              <input
                type="number"
                required
                min={500}
                step="1"
                value={makingBookable.pricePerNight}
                onChange={(e) => setMakingBookable({ ...makingBookable, pricePerNight: e.target.value })}
                placeholder="Minimum ₹500"
                className="mt-1 w-full rounded-xl border border-hampi-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-hampi-900">Source note</label>
              <input
                type="text"
                required
                value={makingBookable.sourceNote}
                onChange={(e) => setMakingBookable({ ...makingBookable, sourceNote: e.target.value })}
                placeholder="Where the price came from (e.g. property's website)"
                className="mt-1 w-full rounded-xl border border-hampi-200 px-3 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setMakingBookable(null)}
                className="rounded-xl border border-hampi-200 px-4 py-2 text-xs font-semibold text-hampi-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={makeBookableBusy}
                className="rounded-xl bg-hampi-900 px-4 py-2 text-xs font-bold text-mysore-400 hover:bg-hampi-700 disabled:opacity-50"
              >
                {makeBookableBusy ? 'Saving...' : 'Save & Make Bookable'}
              </button>
            </div>
          </form>
        </div>
      )}

      {approvingBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={submitApproveBookingWithPrice}
            className="w-full max-w-md space-y-3 rounded-2xl border border-hampi-200 bg-white p-6 shadow-xl"
          >
            <div>
              <h3 className="font-serif text-xl font-bold text-hampi-900">Confirm Price & Approve Request</h3>
              <p className="mt-0.5 text-xs text-hampi-700">
                Enter the confirmed nightly rate for <strong>{approvingBooking.resortName}</strong> (
                <span className="font-mono">{approvingBooking.bookingCode}</span> • {approvingBooking.nights} night(s) ×{' '}
                {approvingBooking.roomsBooked} room(s)). The server calculates taxes & commission on approval.
              </p>
            </div>
            <div>
              <label className="block text-xs font-bold text-hampi-900">Confirmed price per night (₹)</label>
              <input
                type="number"
                required
                min={500}
                step="1"
                value={approvingBooking.pricePerNight}
                onChange={(e) => setApprovingBooking({ ...approvingBooking, pricePerNight: e.target.value })}
                placeholder="Minimum ₹500"
                className="mt-1 w-full rounded-xl border border-hampi-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-hampi-900">Source note</label>
              <input
                type="text"
                required
                value={approvingBooking.sourceNote}
                onChange={(e) => setApprovingBooking({ ...approvingBooking, sourceNote: e.target.value })}
                placeholder="Where the price came from (e.g. property website or phone confirmation)"
                className="mt-1 w-full rounded-xl border border-hampi-200 px-3 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setApprovingBooking(null)}
                className="rounded-xl border border-hampi-200 px-4 py-2 text-xs font-semibold text-hampi-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={bookingActionId === approvingBooking._id}
                className="rounded-xl bg-ghats-700 px-4 py-2 text-xs font-bold text-white hover:bg-ghats-900 disabled:opacity-50"
              >
                {bookingActionId === approvingBooking._id ? 'Approving...' : 'Confirm Price & Approve'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
