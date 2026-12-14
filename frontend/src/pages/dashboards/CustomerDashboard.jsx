// ==============================================================================
// Customer Dashboard
// My Bookings (with PDF invoice download, 48h cancellation policy, verified-stay
// reviews after completed stay), Saved Wishlist, and Notification Center.
// ==============================================================================
import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Download, XCircle, Star, Heart } from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import NotificationPanel from '../../components/common/NotificationPanel';
import DestinationCard from '../../components/cards/DestinationCard';
import ResortCard from '../../components/cards/ResortCard';

const STATUS_BADGE = {
  pending: 'bg-amber-100 text-amber-900 border border-amber-300',
  PENDING_ADMIN_APPROVAL: 'bg-amber-100 text-amber-900 border border-amber-300',
  confirmed: 'bg-ghats-100 text-ghats-900',
  'confirmed - payment pending': 'bg-blue-100 text-blue-800',
  cancelled: 'bg-red-100 text-red-700',
  completed: 'bg-emerald-100 text-emerald-900',
  refunded: 'bg-purple-100 text-purple-800',
};

const formatBookingStatus = (booking) => {
  if (['pending', 'PENDING_ADMIN_APPROVAL'].includes(booking.status)) return 'Pending';
  if (['confirmed', 'confirmed - payment pending'].includes(booking.status)) return 'Approved';
  if (
    booking.status === 'cancelled' &&
    (booking.paymentStatus === 'rejected' || booking.payment?.status === 'rejected' || booking.rejectionReason)
  ) {
    return 'Rejected';
  }
  return booking.status;
};

export default function CustomerDashboard() {
  const { user, refreshProfile } = useAuth();
  const [bookings, setBookings] = useState([]);
  const [reviewedBookingIds, setReviewedBookingIds] = useState([]);
  const [tab, setTab] = useState('bookings');
  const [statusMessage, setStatusMessage] = useState('');
  const [reviewForm, setReviewForm] = useState({ bookingId: '', resortId: '', rating: 5, comment: '' });

  const loadBookings = async () => {
    try {
      const [bkRes, revRes] = await Promise.all([
        api.get('/bookings/my'),
        api.get('/reviews/my-bookings').catch(() => ({ data: { bookingIds: [] } })),
      ]);
      setBookings(bkRes.data.bookings || []);
      setReviewedBookingIds(revRes.data.bookingIds || []);
    } catch {
      setBookings([]);
    }
  };

  useEffect(() => {
    loadBookings();
    refreshProfile();
  }, []);

  const handleCancel = async (booking) => {
    const isUnapprovedRequest =
      ['pending', 'PENDING_ADMIN_APPROVAL'].includes(booking.status) &&
      (booking.isBookingRequest || (booking.amount == null && booking.priceBreakdown?.totalAmount == null));
    const confirmCopy = isUnapprovedRequest
      ? 'Cancel this booking request? Cancelling before approval is free at no cost.'
      : 'Cancel this booking? Free cancellation applies 48+ hours before check-in; 50% partial refund within 48 hours.';
    if (!window.confirm(confirmCopy)) {
      return;
    }
    try {
      const { data } = await api.post(`/bookings/${booking._id}/cancel`, {
        reason: 'Customer requested cancellation',
      });
      setStatusMessage(data.message);
      loadBookings();
    } catch (err) {
      setStatusMessage(err.response?.data?.message || 'Unable to cancel booking.');
    }
  };

  const downloadInvoice = async (bookingId, bookingCode) => {
    const res = await api.get(`/bookings/${bookingId}/invoice`, { responseType: 'blob' });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `One-State-Many-Worlds-Invoice-${bookingCode}.pdf`);
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleVerifiedReview = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.post('/reviews', {
        targetType: 'resort',
        resortId: reviewForm.resortId,
        bookingId: reviewForm.bookingId,
        rating: reviewForm.rating,
        comment: reviewForm.comment,
      });
      setStatusMessage(data.message);
      setReviewForm({ bookingId: '', resortId: '', rating: 5, comment: '' });
      await loadBookings();
    } catch (err) {
      setStatusMessage(err.response?.data?.message || 'Unable to submit review.');
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
      <div className="rounded-3xl bg-hampi-900 p-6 text-white flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-mysore-400">Traveler Account</span>
          <h1 className="font-serif text-3xl font-bold">Namaskara, {user?.name}</h1>
          <p className="text-xs text-hampi-100 mt-1">{user?.email} • {user?.phone}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/change-password" className="rounded-xl border border-white/30 px-4 py-2 text-xs font-bold text-white hover:bg-white/10">
            Change Password
          </Link>
          <Link to="/resorts" className="rounded-xl bg-mysore-400 px-4 py-2 text-xs font-bold text-hampi-900">
            Book Another Stay
          </Link>
        </div>
      </div>

      {statusMessage && (
        <div className="rounded-2xl border border-ghats-500/30 bg-ghats-50 p-3.5 text-sm font-semibold text-ghats-900">
          {statusMessage}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'bookings', label: `My Bookings (${bookings.length})` },
          { id: 'wishlist', label: `Wishlist (${(user?.wishlistDestinations?.length || 0) + (user?.wishlistResorts?.length || 0)})` },
          { id: 'notifications', label: 'Notifications' },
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

      {tab === 'bookings' && (
        <div className="space-y-4">
          {bookings.length === 0 ? (
            <div className="rounded-2xl border border-hampi-200 bg-white p-10 text-center">
              <p className="font-serif text-xl font-bold text-hampi-900">No bookings yet</p>
              <Link to="/resorts" className="mt-3 inline-block text-xs font-bold text-ghats-700 underline">
                Explore Karnataka Resorts →
              </Link>
            </div>
          ) : (
            bookings.map((b) => {
              const paymentStatus = b.payment?.status || b.paymentStatus;
              const hasConfirmedAmount = (b.priceBreakdown?.totalAmount ?? b.amount) != null;
              const isRequest = Boolean(b.isBookingRequest) || !hasConfirmedAmount;
              const isPaid =
                ['SUCCESS', 'captured'].includes(paymentStatus) ||
                (['confirmed', 'completed'].includes(b.status) && b.paymentMethod !== 'pay_at_property');
              const paymentLabel =
                paymentStatus === 'not_applicable' || isRequest
                  ? 'Not Applicable'
                  : isPaid
                  ? 'Paid'
                  : paymentStatus === 'awaiting_verification'
                  ? 'Awaiting Verification'
                  : paymentStatus === 'rejected'
                  ? 'Rejected'
                  : b.paymentMethod === 'pay_at_property'
                  ? 'Pay at Property'
                  : paymentStatus === 'failed'
                  ? 'Failed'
                  : 'Payment Pending';

              const isRejected =
                b.status === 'cancelled' && (paymentStatus === 'rejected' || b.rejectionReason);
              const reasonText = b.rejectionReason || b.cancellation?.reason;

              return (
                <div key={b._id} className="rounded-2xl border border-hampi-200 bg-white p-5 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-hampi-900">{b.bookingCode}</span>
                        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${STATUS_BADGE[b.status] || 'bg-gray-100'}`}>
                          {formatBookingStatus(b)}
                        </span>
                        {['pending', 'PENDING_ADMIN_APPROVAL'].includes(b.status) && (
                          <span className="text-xs font-semibold text-amber-800">
                            {isRequest
                              ? 'Waiting for admin approval & price confirmation'
                              : 'Waiting for admin approval'}
                          </span>
                        )}
                      </div>
                      <h2 className="mt-1 font-serif text-xl font-bold text-hampi-900">
                        {b.resort?.name}
                      </h2>
                      <p className="text-xs text-hampi-700">
                        {b.room?.name ? `${b.room.name}${b.room.roomType ? ` (${b.room.roomType})` : ''} • ` : ''}
                        {b.roomsBooked} room(s) • {b.guestsCount} guests
                      </p>
                      <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-ghats-700">
                        <Calendar className="h-3.5 w-3.5" />
                        {new Date(b.checkInDate).toLocaleDateString('en-IN')} →{' '}
                        {new Date(b.checkOutDate).toLocaleDateString('en-IN')} ({b.nights} nights)
                      </p>
                      {b.status === 'cancelled' && reasonText && (
                        <p className="mt-1.5 text-xs font-semibold text-red-700">
                          {isRejected ? 'Rejected reason' : 'Reason'}: {reasonText}
                        </p>
                      )}
                    </div>

                    <div className="text-right space-y-1">
                      {hasConfirmedAmount ? (
                        <p className="text-xl font-bold text-hampi-900">
                          ₹{Number(b.priceBreakdown?.totalAmount ?? b.amount).toLocaleString('en-IN')}
                        </p>
                      ) : (
                        <p className="text-sm font-bold text-amber-900">
                          Price confirmed after approval
                        </p>
                      )}
                      <div className="flex items-center justify-end gap-1.5">
                        <span className="text-[11px] text-hampi-500 uppercase">
                          {isRequest ? 'Booking Request' : b.paymentMethod?.replace(/_/g, ' ')}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            isPaid
                              ? 'bg-emerald-100 text-emerald-900'
                              : paymentStatus === 'rejected' || paymentStatus === 'failed'
                              ? 'bg-red-100 text-red-700'
                              : b.paymentMethod === 'pay_at_property'
                              ? 'bg-blue-100 text-blue-800'
                              : paymentStatus === 'not_applicable' || isRequest
                              ? 'bg-stone-100 text-stone-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {paymentLabel}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-hampi-100 pt-3">
                    {hasConfirmedAmount && (
                      <button
                        type="button"
                        onClick={() => downloadInvoice(b._id, b.bookingCode)}
                        className="flex items-center gap-1.5 rounded-xl bg-hampi-100 px-3 py-1.5 text-xs font-bold text-hampi-900 hover:bg-hampi-200"
                      >
                        <Download className="h-3.5 w-3.5" /> PDF Invoice
                      </button>
                    )}

                  {['pending', 'PENDING_ADMIN_APPROVAL', 'confirmed', 'confirmed - payment pending'].includes(b.status) && (
                    <button
                      type="button"
                      onClick={() => handleCancel(b)}
                      className="flex items-center gap-1.5 rounded-xl bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Cancel Booking
                    </button>
                  )}

                  {b.status === 'completed' && !reviewedBookingIds.includes(String(b._id)) && (
                    <button
                      type="button"
                      onClick={() =>
                        setReviewForm({
                          bookingId: b._id,
                          resortId: b.resort?._id,
                          rating: 5,
                          comment: '',
                        })
                      }
                      className="flex items-center gap-1.5 rounded-xl bg-mysore-100 px-3 py-1.5 text-xs font-bold text-hampi-900"
                    >
                      <Star className="h-3.5 w-3.5 fill-mysore-500 text-mysore-500" /> Leave Verified Review
                    </button>
                  )}
                  {b.status === 'completed' && reviewedBookingIds.includes(String(b._id)) && (
                    <span className="rounded-xl bg-ghats-50 px-3 py-1.5 text-xs font-semibold text-ghats-800">
                      Review submitted
                    </span>
                  )}
                </div>

                {reviewForm.bookingId === b._id && (
                  <form onSubmit={handleVerifiedReview} className="mt-4 rounded-xl bg-hampi-50 p-4 space-y-2.5">
                    <p className="text-xs font-bold text-hampi-900">Review your completed stay at {b.resort?.name}</p>
                    <select
                      value={reviewForm.rating}
                      onChange={(e) => setReviewForm({ ...reviewForm, rating: Number(e.target.value) })}
                      className="rounded-lg border border-hampi-200 bg-white px-2.5 py-1 text-xs"
                    >
                      {[5, 4, 3, 2, 1].map((r) => (
                        <option key={r} value={r}>{r} Stars</option>
                      ))}
                    </select>
                    <textarea
                      required
                      rows={2}
                      value={reviewForm.comment}
                      onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })}
                      placeholder="How was your stay?"
                      className="w-full rounded-xl border border-hampi-200 bg-white p-2.5 text-xs"
                    />
                    <div className="flex gap-2">
                      <button type="submit" className="rounded-lg bg-hampi-900 px-4 py-1.5 text-xs font-bold text-mysore-400">
                        Submit Review
                      </button>
                      <button
                        type="button"
                        onClick={() => setReviewForm({ bookingId: '', resortId: '', rating: 5, comment: '' })}
                        className="text-xs text-hampi-700"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'wishlist' && (
        <div className="space-y-8">
          <section>
            <h2 className="flex items-center gap-2 font-serif text-xl font-bold text-hampi-900 mb-3">
              <Heart className="h-5 w-5 text-red-500" /> Saved Destinations
            </h2>
            {(user?.wishlistDestinations || []).length === 0 ? (
              <p className="text-sm text-hampi-700">No saved destinations yet.</p>
            ) : (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {user.wishlistDestinations.map((d) => (
                  <DestinationCard key={d._id} destination={d} />
                ))}
              </div>
            )}
          </section>

          <section>
            <h2 className="font-serif text-xl font-bold text-hampi-900 mb-3">Saved Resorts</h2>
            {(user?.wishlistResorts || []).length === 0 ? (
              <p className="text-sm text-hampi-700">No saved resorts yet.</p>
            ) : (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {user.wishlistResorts.map((r) => (
                  <ResortCard key={r._id} resort={r} />
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'notifications' && <NotificationPanel />}
    </div>
  );
}
