// ==============================================================================
// Booking Submitted / Pending Admin Approval Success Page
// ==============================================================================
import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { Clock, Calendar, Building2, CheckCircle2 } from 'lucide-react';
import api from '../../api/client';

export default function BookingSubmittedPage() {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const bookingId = searchParams.get('id');

  const [booking, setBooking] = useState(location.state?.booking || null);
  const [resort, setResort] = useState(location.state?.resort || location.state?.booking?.resort || null);
  const [loading, setLoading] = useState(!location.state?.booking && Boolean(bookingId));

  useEffect(() => {
    if (!booking && bookingId) {
      setLoading(true);
      api
        .get(`/bookings/${bookingId}`)
        .then((res) => {
          setBooking(res.data.booking || null);
          setResort(res.data.booking?.resort || null);
        })
        .catch(() => setBooking(null))
        .finally(() => setLoading(false));
    }
  }, [booking, bookingId]);

  if (loading) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center text-sm text-hampi-700">
        Loading booking summary...
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <p className="font-serif text-2xl font-bold text-hampi-900">Booking summary unavailable</p>
        <Link
          to="/dashboard/customer"
          className="inline-block rounded-xl bg-hampi-900 px-5 py-2.5 text-xs font-bold text-mysore-400"
        >
          View My Bookings
        </Link>
      </div>
    );
  }

  const isConfirmed = booking.status === 'confirmed';
  const isRequest =
    Boolean(booking.isBookingRequest) ||
    (booking.amount == null && booking.priceBreakdown?.totalAmount == null);
  const displayAmount = booking.priceBreakdown?.totalAmount ?? booking.amount;
  const resortName = resort?.name || booking.resort?.name || 'Selected Resort';

  return (
    <div className="mx-auto max-w-xl px-4 py-12 sm:px-6">
      <div className="rounded-3xl border border-hampi-200 bg-white p-6 sm:p-8 shadow-xl space-y-6">
        <div className="text-center space-y-2">
          {isConfirmed ? (
            <CheckCircle2 className="mx-auto h-12 w-12 text-ghats-600" />
          ) : (
            <Clock className="mx-auto h-12 w-12 text-amber-600" />
          )}
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-hampi-900">
            {isConfirmed
              ? 'Booking Confirmed!'
              : isRequest
              ? 'Booking request submitted. Pending admin approval.'
              : 'Booking submitted. Your booking is pending admin approval.'}
          </h1>
          <p className="text-xs text-hampi-700">
            Booking ID:{' '}
            <strong className="font-mono text-sm text-hampi-900">{booking.bookingCode}</strong>
          </p>
        </div>

        <div className="rounded-2xl bg-hampi-50 p-5 text-xs sm:text-sm space-y-3 text-hampi-800">
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-hampi-600">
              <Building2 className="h-4 w-4 text-hampi-500" /> Stay
            </span>
            <strong className="text-right text-hampi-900">{resortName}</strong>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-hampi-600">
              <Calendar className="h-4 w-4 text-hampi-500" /> Dates
            </span>
            <strong className="text-right text-hampi-900">
              {new Date(booking.checkInDate).toLocaleDateString('en-IN')} →{' '}
              {new Date(booking.checkOutDate).toLocaleDateString('en-IN')} ({booking.nights} night
              {booking.nights > 1 ? 's' : ''})
            </strong>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-hampi-600">Amount</span>
            <strong className="text-base text-hampi-900">
              {displayAmount != null
                ? `₹${Number(displayAmount).toLocaleString('en-IN')}`
                : 'Price confirmed after approval'}
            </strong>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-hampi-200 pt-3">
            <span className="text-hampi-600">Status</span>
            <span
              className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${
                isConfirmed
                  ? 'bg-ghats-100 text-ghats-900'
                  : 'bg-amber-100 text-amber-900 border border-amber-300'
              }`}
            >
              {isConfirmed ? 'Booked' : isRequest ? 'Pending (request)' : 'Pending'}
            </span>
          </div>
        </div>

        <p className="text-center text-xs text-hampi-700">
          {isRequest
            ? 'Booking request. Details come from public sources and are confirmed on approval.'
            : 'Your selected room and dates are held while our admin verifies and approves your booking.'}
        </p>

        <div className="flex flex-col sm:flex-row gap-3">
          <Link
            to="/dashboard/customer"
            className="flex-1 rounded-xl bg-hampi-900 px-4 py-3 text-center text-xs font-bold text-mysore-400 hover:bg-hampi-700"
          >
            View in My Bookings
          </Link>
          <Link
            to="/resorts"
            className="flex-1 rounded-xl border border-hampi-200 bg-white px-4 py-3 text-center text-xs font-bold text-hampi-900 hover:bg-hampi-50"
          >
            Explore More Resorts
          </Link>
        </div>
      </div>
    </div>
  );
}
