// ==============================================================================
// Resort Owner Dashboard
// Earnings report, Add/Edit Resort & Rooms, Availability Calendar Date Blocker,
// Booking confirmation/completion, and Notification Center.
// ==============================================================================
import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { IndianRupee, PlusCircle, CalendarOff, CheckCircle, Trash2, Pencil, Clock } from 'lucide-react';
import api from '../../api/client';
import StayPhotoUploader from '../../components/common/StayPhotoUploader';
import { useAuth } from '../../context/AuthContext';
import NotificationPanel from '../../components/common/NotificationPanel';

const DISTRICTS = [
  'Bagalkot', 'Ballari', 'Belagavi', 'Bengaluru Rural', 'Bengaluru Urban', 'Bidar',
  'Chamarajanagar', 'Chikkaballapur', 'Chikkamagaluru', 'Chitradurga', 'Dakshina Kannada',
  'Davanagere', 'Dharwad', 'Gadag', 'Hassan', 'Haveri', 'Kalaburagi', 'Kodagu', 'Kolar',
  'Koppal', 'Mandya', 'Mysuru', 'Raichur', 'Ramanagara', 'Shivamogga', 'Tumakuru', 'Udupi',
  'Uttara Kannada', 'Vijayanagara', 'Vijayapura', 'Yadgir',
];
const REGIONS = ['North Karnataka', 'South Karnataka'];

export default function OwnerDashboard() {
  const { user } = useAuth();
  const [tab, setTab] = useState('bookings');
  const [resorts, setResorts] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [earnings, setEarnings] = useState({ grossAmount: 0, platformCommission: 0, netOwnerPayout: 0, activeBookings: 0 });
  const [msg, setMsg] = useState('');
  const [showAddResort, setShowAddResort] = useState(false);
  const [editingResort, setEditingResort] = useState(null);
  const [editingRoom, setEditingRoom] = useState(null);

  // Add Resort Form
  const [newResort, setNewResort] = useState({
    name: '',
    district: 'Kodagu',
    region: 'South Karnataka',
    address: '',
    latitude: '12.4244',
    longitude: '75.7382',
    propertyType: 'Coffee Estate Stay',
    stayGroup: 'Homestays',
    budgetLevel: 'mid-range',
    shortDescription: '',
    description: '',
    contactPhone: user?.phone || '9845000002',
    amenitiesText: 'Free Wi-Fi, Parking, Breakfast Included',
    imageUrl: '/images/resorts/new-resort.jpg',
    supportsPayAtProperty: true,
  });

  // Add Room Form
  const [newRoom, setNewRoom] = useState({
    resort: '',
    name: '',
    roomType: 'Deluxe',
    pricePerNight: 4500,
    totalUnits: 4,
    maxGuests: 2,
    taxPercent: 12,
  });

  // Block Dates State
  const [blockForm, setBlockForm] = useState({ roomId: '', date: '', blockedUnits: 1, reason: 'Offline reservation / Maintenance' });
  const [selectedRoomCalendar, setSelectedRoomCalendar] = useState(null);

  // Claim Public Listed Stay State
  const [claimQuery, setClaimQuery] = useState('');
  const [claimResults, setClaimResults] = useState([]);
  const [claimBusyId, setClaimBusyId] = useState('');

  // Guest Reviews State
  const [ownerReviews, setOwnerReviews] = useState([]);
  const [replyDrafts, setReplyDrafts] = useState({});
  const [reportDrafts, setReportDrafts] = useState({});
  const [reportingId, setReportingId] = useState('');

  const loadData = async () => {
    try {
      const [resortsRes, bookingsRes, reviewsRes] = await Promise.all([
        api.get('/resorts/owner/my-resorts'),
        api.get('/bookings/owner'),
        api.get('/reviews/owner/my-resort-reviews').catch(() => ({ data: { reviews: [] } })),
      ]);
      const rList = resortsRes.data.resorts || [];
      setResorts(rList);
      setBookings(bookingsRes.data.bookings || []);
      setOwnerReviews(reviewsRes.data.reviews || []);
      setEarnings(bookingsRes.data.earnings || earnings);
      if (rList.length > 0 && !newRoom.resort) {
        setNewRoom((prev) => ({ ...prev, resort: rList[0]._id }));
      }
      if (rList[0]?.rooms?.[0] && !blockForm.roomId) {
        setBlockForm((prev) => ({ ...prev, roomId: rList[0].rooms[0]._id }));
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const loadRoomCalendar = async (roomId) => {
    if (!roomId) return;
    try {
      const { data } = await api.get(`/rooms/${roomId}/calendar?days=21`);
      setSelectedRoomCalendar(data);
    } catch {
      setSelectedRoomCalendar(null);
    }
  };

  useEffect(() => {
    if (blockForm.roomId) loadRoomCalendar(blockForm.roomId);
  }, [blockForm.roomId]);

  const handleCreateResort = async (e) => {
    e.preventDefault();
    setMsg('');
    try {
      const { data } = await api.post('/resorts', {
        ...newResort,
        latitude: parseFloat(newResort.latitude),
        longitude: parseFloat(newResort.longitude),
        amenities: newResort.amenitiesText.split(',').map((s) => s.trim()).filter(Boolean),
        images: [{ url: newResort.imageUrl, alt: `${newResort.name} in ${newResort.district}` }],
      });
      setMsg(data.message);
      loadData();
    } catch (err) {
      setMsg(err.response?.data?.message || 'Could not create resort.');
    }
  };

  const handleCreateRoom = async (e) => {
    e.preventDefault();
    setMsg('');
    try {
      const { data } = await api.post('/rooms', newRoom);
      setMsg(data.message);
      setNewRoom({ ...newRoom, name: '' });
      loadData();
    } catch (err) {
      setMsg(err.response?.data?.message || 'Could not add room.');
    }
  };

  const searchListedStays = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.get(`/resorts?listingStatus=listed&limit=10&q=${encodeURIComponent(claimQuery.trim())}`);
      setClaimResults(data.resorts || []);
    } catch {
      setClaimResults([]);
    }
  };

  const handleClaimResort = async (resortId) => {
    if (claimBusyId) return;
    setClaimBusyId(resortId);
    setMsg('');
    try {
      const { data } = await api.post(`/resorts/${resortId}/claim`, {
        businessName: user?.ownerProfile?.businessName || user?.name,
      });
      setMsg(data.message);
      setClaimResults((prev) => prev.filter((r) => r._id !== resortId));
      loadData();
    } catch (err) {
      setMsg(err.response?.data?.message || 'Could not submit claim.');
    } finally {
      setClaimBusyId('');
    }
  };

  const handleBlockDate = async (e) => {
    e.preventDefault();
    if (!blockForm.roomId || !blockForm.date) return;
    try {
      const { data } = await api.post(`/rooms/${blockForm.roomId}/block-dates`, {
        dates: [blockForm.date],
        blockedUnits: Number(blockForm.blockedUnits),
        reason: blockForm.reason,
      });
      setMsg(data.message);
      loadRoomCalendar(blockForm.roomId);
    } catch (err) {
      setMsg(err.response?.data?.message || 'Failed to block date.');
    }
  };

  const handleUnblockDate = async (roomId, blockId) => {
    try {
      await api.delete(`/rooms/${roomId}/block-dates/${blockId}`);
      setMsg('Date unblocked.');
      loadRoomCalendar(roomId);
    } catch (err) {
      setMsg(err.response?.data?.message || 'Failed to unblock date.');
    }
  };

  const handleBookingStatus = async (bookingId, status) => {
    try {
      const { data } = await api.patch(`/bookings/${bookingId}/status`, { status });
      setMsg(data.message);
      loadData();
    } catch (err) {
      setMsg(err.response?.data?.message || 'Failed to update status.');
    }
  };

  const startEditResort = (r) => {
    setEditingResort({
      _id: r._id,
      name: r.name || '',
      address: r.address || '',
      shortDescription: r.shortDescription || '',
      description: r.description || '',
      startingPricePerNight: r.startingPricePerNight || 2500,
      imageUrl: r.images?.[0]?.url || '',
    });
  };

  const handleUpdateResort = async (e) => {
    e.preventDefault();
    if (!editingResort) return;
    setMsg('');
    try {
      const payload = {
        name: editingResort.name.trim(),
        address: editingResort.address.trim(),
        shortDescription: editingResort.shortDescription.trim(),
        description: editingResort.description.trim(),
        startingPricePerNight: Number(editingResort.startingPricePerNight),
      };
      if (editingResort.imageUrl.trim()) {
        payload.images = [{ url: editingResort.imageUrl.trim(), alt: editingResort.name.trim() }];
      }
      const { data } = await api.patch(`/resorts/${editingResort._id}`, payload);
      setMsg(data.message || 'Resort updated.');
      setEditingResort(null);
      loadData();
    } catch (err) {
      setMsg(err.response?.data?.message || 'Could not update resort.');
    }
  };

  const startEditRoom = (rm) => {
    setEditingRoom({
      _id: rm._id,
      name: rm.name || '',
      pricePerNight: rm.pricePerNight || 2500,
      totalUnits: rm.totalUnits || 1,
      maxGuests: rm.maxGuests || 2,
    });
  };

  const handleUpdateRoom = async (e) => {
    e.preventDefault();
    if (!editingRoom) return;
    setMsg('');
    try {
      const { data } = await api.patch(`/rooms/${editingRoom._id}`, {
        name: editingRoom.name.trim(),
        pricePerNight: Number(editingRoom.pricePerNight),
        totalUnits: Number(editingRoom.totalUnits),
        maxGuests: Number(editingRoom.maxGuests),
      });
      setMsg(data.message || 'Room updated.');
      setEditingRoom(null);
      loadData();
    } catch (err) {
      setMsg(err.response?.data?.message || 'Could not update room.');
    }
  };

  const approvalStatus = user?.ownerProfile?.approvalStatus || 'pending';
  const isApprovedOwner = approvalStatus === 'approved' || user?.role === 'admin';
  const allOwnerRooms = resorts.flatMap((r) => (r.rooms || []).map((rm) => ({ ...rm, resortName: r.name })));

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
      {/* Header & Earnings */}
      <div className="rounded-3xl bg-hampi-900 p-6 text-white">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-mysore-400">
              Resort Partner Portal
            </span>
            <h1 className="font-serif text-3xl font-bold">
              {user?.ownerProfile?.businessName || user?.name}
            </h1>
            <p className="mt-1 text-xs text-hampi-100">
              Account Status:{' '}
              <span className="rounded-full bg-mysore-400 px-2.5 py-0.5 font-bold uppercase text-hampi-900">
                {approvalStatus}
              </span>
              <Link to="/change-password" className="ml-3 underline text-mysore-400">Change Password</Link>
            </p>
          </div>
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-2xl bg-white/10 p-3">
              <p className="text-[11px] text-hampi-200">Gross Bookings</p>
              <p className="text-lg font-bold text-white">₹{earnings.grossAmount.toLocaleString('en-IN')}</p>
            </div>
            <div className="rounded-2xl bg-white/10 p-3">
              <p className="text-[11px] text-hampi-200">Commission</p>
              <p className="text-lg font-bold text-mysore-400">₹{earnings.platformCommission.toLocaleString('en-IN')}</p>
            </div>
            <div className="rounded-2xl bg-ghats-700 p-3">
              <p className="text-[11px] text-ghats-100">Net Payout</p>
              <p className="text-lg font-bold text-white">₹{earnings.netOwnerPayout.toLocaleString('en-IN')}</p>
            </div>
          </div>
        </div>
      </div>

      {!isApprovedOwner && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 shrink-0 text-amber-700" />
            <span>
              <strong>Waiting for admin approval</strong>
              {approvalStatus === 'rejected'
                ? ' — Your resort owner application was rejected. Contact support or update details.'
                : ' — Your resort owner account is under review. You can add resorts once approved by an admin.'}
            </span>
          </div>
          <span className="rounded-full bg-amber-200 px-3 py-1 text-xs font-bold uppercase text-amber-900">
            Waiting for admin approval
          </span>
        </div>
      )}

      {msg && (
        <div className="rounded-2xl border border-ghats-500/30 bg-ghats-50 p-3.5 text-sm font-semibold text-ghats-900">
          {msg}
        </div>
      )}

      {/* Tabs & Primary Owner Action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'bookings', label: `Bookings (${bookings.length})` },
            { id: 'properties', label: `My Resorts & Rooms (${resorts.length})` },
            { id: 'reviews', label: `Guest Reviews (${ownerReviews.length})` },
            { id: 'calendar', label: 'Availability & Block Dates' },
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

        {isApprovedOwner ? (
          <button
            type="button"
            onClick={() => {
              setTab('properties');
              setShowAddResort(true);
            }}
            className="flex items-center gap-1.5 rounded-full bg-ghats-700 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-ghats-900"
          >
            <PlusCircle className="h-4 w-4" /> Add New Resort
          </button>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-bold text-amber-900">
            <Clock className="h-3.5 w-3.5" /> Waiting for admin approval
          </span>
        )}
      </div>

      {/* Bookings Tab */}
      {tab === 'bookings' && (
        <div className="space-y-3">
          {bookings.length === 0 ? (
            <div className="rounded-2xl border border-hampi-200 bg-white p-8 text-center text-sm text-hampi-700">
              No incoming bookings yet.
            </div>
          ) : (
            bookings.map((b) => {
              const isPending = ['pending', 'PENDING_ADMIN_APPROVAL'].includes(b.status);
              const hasConfirmedAmount = (b.priceBreakdown?.totalAmount ?? b.amount) != null;
              const isRequest = Boolean(b.isBookingRequest) || !hasConfirmedAmount;
              const isRejected =
                b.status === 'cancelled' && (b.paymentStatus === 'rejected' || b.rejectionReason);
              const badgeClass = isPending
                ? 'bg-amber-100 text-amber-900 border border-amber-300'
                : b.status === 'confirmed'
                ? 'bg-ghats-100 text-ghats-900'
                : b.status === 'confirmed - payment pending'
                ? 'bg-blue-100 text-blue-800'
                : b.status === 'completed'
                ? 'bg-emerald-100 text-emerald-900'
                : 'bg-red-100 text-red-700';

              const statusLabel = isPending
                ? isRequest
                  ? 'Pending (request)'
                  : 'Pending approval'
                : b.status === 'confirmed'
                ? 'Booked'
                : b.status === 'confirmed - payment pending'
                ? 'Booked (Pay at Property)'
                : isRejected
                ? 'Rejected'
                : b.status;

              return (
                <div key={b._id} className="rounded-2xl border border-hampi-200 bg-white p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-hampi-900">{b.bookingCode}</span>
                      <span className={`rounded-full px-2.5 py-0.5 font-bold uppercase ${badgeClass}`}>
                        {statusLabel}
                      </span>
                    </div>
                    <h3 className="mt-1 font-serif text-lg font-bold text-hampi-900">
                      {b.resort?.name}
                      {b.room?.name ? ` — ${b.room.name}` : ''}
                    </h3>
                    <p className="text-xs text-hampi-700">
                      Guest: <strong>{b.guestDetails?.name || b.customer?.name || 'Deleted user'}</strong> ({b.guestDetails?.phone}) • {b.guestsCount} guests • {b.roomsBooked} room(s)
                    </p>
                    <p className="text-xs text-ghats-700 font-semibold mt-0.5">
                      {new Date(b.checkInDate).toLocaleDateString('en-IN')} → {new Date(b.checkOutDate).toLocaleDateString('en-IN')}
                    </p>
                    {isPending && (
                      <p className="mt-1 text-xs font-medium text-amber-800">
                        {isRequest
                          ? 'Dates held. Price will be confirmed by admin on approval.'
                          : 'Room dates are held while awaiting admin approval.'}
                      </p>
                    )}
                    {(b.rejectionReason || b.cancellation?.reason) && b.status === 'cancelled' && (
                      <p className="mt-1 text-xs font-medium text-red-700">
                        Reason: {b.rejectionReason || b.cancellation?.reason}
                      </p>
                    )}
                  </div>

                  <div className="text-right space-y-2">
                    <div>
                      {hasConfirmedAmount ? (
                        <>
                          <p className="text-lg font-bold text-hampi-900">
                            Total: ₹{Number(b.priceBreakdown?.totalAmount ?? b.amount).toLocaleString('en-IN')}
                          </p>
                          <p className="text-xs font-semibold text-ghats-700">
                            Your Payout: ₹{Number(b.priceBreakdown?.ownerPayout || 0).toLocaleString('en-IN')}
                          </p>
                        </>
                      ) : (
                        <p className="text-sm font-bold text-amber-900">
                          Price confirmed after approval
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap justify-end gap-2">
                      {b.status === 'confirmed - payment pending' && (
                        <button
                          type="button"
                          onClick={() => handleBookingStatus(b._id, 'confirmed')}
                          className="flex items-center gap-1 rounded-xl bg-ghats-700 px-3 py-1.5 text-xs font-bold text-white"
                        >
                          <IndianRupee className="h-3.5 w-3.5" /> Confirm Payment Received
                        </button>
                      )}
                      {b.status === 'confirmed' && (
                        <button
                          type="button"
                          onClick={() => handleBookingStatus(b._id, 'completed')}
                          className="flex items-center gap-1 rounded-xl bg-hampi-900 px-3 py-1.5 text-xs font-bold text-mysore-400"
                        >
                          <CheckCircle className="h-3.5 w-3.5" /> Mark Stay Completed
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Resorts & Rooms Tab */}
      {tab === 'properties' && (
        <div className="grid gap-8 lg:grid-cols-2">
          <div className="space-y-6">
            <div className="rounded-2xl border border-hampi-200 bg-white p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="font-serif text-xl font-bold text-hampi-900">Your Listed Resorts</h2>
                {isApprovedOwner && (
                  <button
                    type="button"
                    onClick={() => setShowAddResort((prev) => !prev)}
                    className="flex items-center gap-1 rounded-full bg-hampi-900 px-3 py-1.5 text-xs font-bold text-mysore-400"
                  >
                    <PlusCircle className="h-3.5 w-3.5" /> {showAddResort ? 'Hide Form' : 'Add New Resort'}
                  </button>
                )}
              </div>
              {resorts.map((r) => (
                <div key={r._id} className="mb-3 rounded-xl border border-hampi-100 bg-hampi-50/60 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-bold text-hampi-900">{r.name}</h3>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => startEditResort(r)}
                        className="inline-flex items-center gap-1 rounded-lg border border-hampi-200 bg-white px-2.5 py-1 text-[11px] font-bold text-hampi-900 hover:bg-hampi-100"
                      >
                        <Pencil className="h-3 w-3" /> Edit
                      </button>
                      <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold uppercase text-hampi-900">
                        {r.approvalStatus}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-hampi-700">{r.district} • {r.region} • Starts ₹{r.startingPricePerNight}</p>
                  {r.approvalStatus === 'rejected' && r.rejectionReason && (
                    <p className="mt-1 text-xs font-semibold text-red-700">Reason: {r.rejectionReason}</p>
                  )}
                  <StayPhotoUploader
                    resortId={r._id}
                    resortName={r.name}
                    onUploaded={() => loadData()}
                  />

                  {editingResort?._id === r._id && (
                    <form onSubmit={handleUpdateResort} className="mt-3 space-y-2 rounded-xl border border-hampi-200 bg-white p-3 text-xs">
                      <p className="font-bold text-hampi-900">Edit Resort Details & Photo</p>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          required
                          value={editingResort.name}
                          onChange={(e) => setEditingResort({ ...editingResort, name: e.target.value })}
                          placeholder="Resort Name"
                          className="rounded-lg border border-hampi-200 px-2.5 py-1.5"
                        />
                        <input
                          type="number"
                          min="500"
                          required
                          value={editingResort.startingPricePerNight}
                          onChange={(e) => setEditingResort({ ...editingResort, startingPricePerNight: e.target.value })}
                          placeholder="Starting Price"
                          className="rounded-lg border border-hampi-200 px-2.5 py-1.5"
                        />
                      </div>
                      <input
                        value={editingResort.address}
                        onChange={(e) => setEditingResort({ ...editingResort, address: e.target.value })}
                        placeholder="Address"
                        className="w-full rounded-lg border border-hampi-200 px-2.5 py-1.5"
                      />
                      <input
                        value={editingResort.imageUrl}
                        onChange={(e) => setEditingResort({ ...editingResort, imageUrl: e.target.value })}
                        placeholder="Primary Photo URL (/images/resorts/...)"
                        className="w-full rounded-lg border border-hampi-200 px-2.5 py-1.5"
                      />
                      <input
                        value={editingResort.shortDescription}
                        onChange={(e) => setEditingResort({ ...editingResort, shortDescription: e.target.value })}
                        placeholder="Short Description"
                        className="w-full rounded-lg border border-hampi-200 px-2.5 py-1.5"
                      />
                      <div className="flex gap-2">
                        <button type="submit" className="rounded-lg bg-ghats-700 px-3 py-1.5 font-bold text-white">
                          Save Resort
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingResort(null)}
                          className="rounded-lg border border-hampi-200 px-3 py-1.5 font-semibold text-hampi-700"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="mt-2 space-y-1.5">
                    {(r.rooms || []).map((rm) => (
                      <div key={rm._id} className="rounded-lg bg-white/80 px-2.5 py-1.5 text-xs text-ghats-900">
                        <div className="flex items-center justify-between gap-2">
                          <span>
                            • {rm.name} ({rm.roomType}) — ₹{rm.pricePerNight}/night ({rm.totalUnits} units)
                          </span>
                          <button
                            type="button"
                            onClick={() => startEditRoom(rm)}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-hampi-700 hover:text-hampi-900"
                          >
                            <Pencil className="h-3 w-3" /> Edit Room
                          </button>
                        </div>
                        {editingRoom?._id === rm._id && (
                          <form onSubmit={handleUpdateRoom} className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2 border-t border-hampi-100 pt-2">
                            <input
                              required
                              value={editingRoom.name}
                              onChange={(e) => setEditingRoom({ ...editingRoom, name: e.target.value })}
                              placeholder="Room Name"
                              className="rounded border border-hampi-200 px-2 py-1"
                            />
                            <input
                              type="number"
                              min="500"
                              required
                              value={editingRoom.pricePerNight}
                              onChange={(e) => setEditingRoom({ ...editingRoom, pricePerNight: e.target.value })}
                              placeholder="Price"
                              className="rounded border border-hampi-200 px-2 py-1"
                            />
                            <input
                              type="number"
                              min="1"
                              required
                              value={editingRoom.totalUnits}
                              onChange={(e) => setEditingRoom({ ...editingRoom, totalUnits: e.target.value })}
                              placeholder="Units"
                              className="rounded border border-hampi-200 px-2 py-1"
                            />
                            <div className="flex gap-1">
                              <button type="submit" className="rounded bg-ghats-700 px-2.5 py-1 font-bold text-white">Save</button>
                              <button type="button" onClick={() => setEditingRoom(null)} className="rounded border border-hampi-200 px-2 py-1 text-hampi-700">✕</button>
                            </div>
                          </form>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Add Room Form */}
            {resorts.length > 0 && (
              <form onSubmit={handleCreateRoom} className="rounded-2xl border border-hampi-200 bg-white p-5 space-y-3 text-sm">
                <h2 className="flex items-center gap-2 font-serif text-xl font-bold text-hampi-900">
                  <PlusCircle className="h-5 w-5 text-ghats-700" /> Add Room Type
                </h2>
                <select
                  value={newRoom.resort}
                  onChange={(e) => setNewRoom({ ...newRoom, resort: e.target.value })}
                  className="w-full rounded-xl border border-hampi-200 bg-hampi-50 px-3 py-2"
                >
                  {resorts.map((r) => (
                    <option key={r._id} value={r._id}>{r.name}</option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    required
                    value={newRoom.name}
                    onChange={(e) => setNewRoom({ ...newRoom, name: e.target.value })}
                    placeholder="Room Name (e.g. Valley Cottage)"
                    className="rounded-xl border border-hampi-200 px-3 py-2"
                  />
                  <select
                    value={newRoom.roomType}
                    onChange={(e) => setNewRoom({ ...newRoom, roomType: e.target.value })}
                    className="rounded-xl border border-hampi-200 px-3 py-2"
                  >
                    {['Standard', 'Deluxe', 'Suite', 'Cottage', 'Villa', 'Tent'].map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    min="500"
                    value={newRoom.pricePerNight}
                    onChange={(e) => setNewRoom({ ...newRoom, pricePerNight: Number(e.target.value) })}
                    placeholder="Price/Night"
                    className="rounded-xl border border-hampi-200 px-3 py-2"
                  />
                  <input
                    type="number"
                    min="1"
                    value={newRoom.totalUnits}
                    onChange={(e) => setNewRoom({ ...newRoom, totalUnits: Number(e.target.value) })}
                    placeholder="Units"
                    className="rounded-xl border border-hampi-200 px-3 py-2"
                  />
                  <input
                    type="number"
                    min="1"
                    max="12"
                    value={newRoom.maxGuests}
                    onChange={(e) => setNewRoom({ ...newRoom, maxGuests: Number(e.target.value) })}
                    placeholder="Max Guests"
                    className="rounded-xl border border-hampi-200 px-3 py-2"
                  />
                </div>
                <button type="submit" className="rounded-xl bg-ghats-700 px-4 py-2 text-xs font-bold text-white">
                  Add Room Type
                </button>
              </form>
            )}

            {/* Claim Existing Public Stay */}
            {isApprovedOwner && (
              <div className="rounded-2xl border border-hampi-200 bg-white p-5 space-y-3 text-sm">
                <h2 className="font-serif text-xl font-bold text-hampi-900">Claim a Listed Stay</h2>
                <p className="text-xs text-hampi-700">
                  If your property is already listed from OpenStreetMap, claim it here for admin approval.
                </p>
                <form onSubmit={searchListedStays} className="flex gap-2">
                  <input
                    value={claimQuery}
                    onChange={(e) => setClaimQuery(e.target.value)}
                    placeholder="Search stay name or district..."
                    className="flex-1 rounded-xl border border-hampi-200 px-3 py-2 text-xs"
                  />
                  <button type="submit" className="rounded-xl bg-hampi-900 px-4 py-2 text-xs font-bold text-mysore-400">
                    Search
                  </button>
                </form>
                {claimResults.length > 0 && (
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {claimResults.map((st) => (
                      <div key={st._id} className="flex items-center justify-between gap-2 rounded-xl border border-hampi-100 bg-hampi-50/70 p-3 text-xs">
                        <div>
                          <p className="font-bold text-hampi-900">{st.name}</p>
                          <p className="text-hampi-700">{st.propertyType} • {st.district} ({st.region})</p>
                        </div>
                        <button
                          type="button"
                          disabled={claimBusyId === st._id}
                          onClick={() => handleClaimResort(st._id)}
                          className="rounded-lg bg-ghats-700 px-3 py-1.5 font-bold text-white disabled:opacity-50"
                        >
                          {claimBusyId === st._id ? 'Submitting...' : 'Claim'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Add New Resort Form (Approved owners only) */}
          {!isApprovedOwner ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-amber-300 bg-amber-50 p-8 text-center">
              <Clock className="h-8 w-8 text-amber-700 mb-2" />
              <h2 className="font-serif text-xl font-bold text-amber-900">Waiting for admin approval</h2>
              <p className="mt-2 text-sm text-amber-800 max-w-md">
                Once an admin approves your Resort Owner account, the Add New Resort form will unlock here and any submitted stay will go live after admin verification.
              </p>
            </div>
          ) : (
            <form onSubmit={handleCreateResort} className={`rounded-2xl border border-hampi-200 bg-white p-5 space-y-3 text-sm ${showAddResort ? 'ring-2 ring-ghats-700' : ''}`}>
              <h2 className="flex items-center gap-2 font-serif text-xl font-bold text-hampi-900">
                <PlusCircle className="h-5 w-5 text-mysore-700" /> Add New Resort
              </h2>
            <input
              required
              value={newResort.name}
              onChange={(e) => setNewResort({ ...newResort, name: e.target.value })}
              placeholder="Resort Name"
              className="w-full rounded-xl border border-hampi-200 px-3 py-2"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={newResort.district}
                onChange={(e) => setNewResort({ ...newResort, district: e.target.value })}
                className="rounded-xl border border-hampi-200 bg-hampi-50 px-3 py-2"
              >
                {DISTRICTS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
              <select
                value={newResort.region}
                onChange={(e) => setNewResort({ ...newResort, region: e.target.value })}
                className="rounded-xl border border-hampi-200 bg-hampi-50 px-3 py-2"
              >
                {REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={newResort.stayGroup}
                onChange={(e) => setNewResort({ ...newResort, stayGroup: e.target.value })}
                className="rounded-xl border border-hampi-200 bg-hampi-50 px-3 py-2"
              >
                {['Resorts', 'Hotels', 'Homestays', 'Budget stays'].map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
              <select
                value={newResort.propertyType}
                onChange={(e) => setNewResort({ ...newResort, propertyType: e.target.value })}
                className="rounded-xl border border-hampi-200 bg-hampi-50 px-3 py-2"
              >
                {['Resort', 'Heritage Resort', 'Eco Lodge', 'Coffee Estate Stay', 'Beach Resort', 'Boutique Homestay', 'Homestay', 'Luxury Palace', 'Forest Camp', 'Hotel', 'Boutique Hotel', 'Hostel', 'Lodge', 'Budget Stay'].map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <input
              required
              value={newResort.address}
              onChange={(e) => setNewResort({ ...newResort, address: e.target.value })}
              placeholder="Full Address"
              className="w-full rounded-xl border border-hampi-200 px-3 py-2"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                value={newResort.latitude}
                onChange={(e) => setNewResort({ ...newResort, latitude: e.target.value })}
                placeholder="Latitude (e.g. 12.4244)"
                className="rounded-xl border border-hampi-200 px-3 py-2"
              />
              <input
                required
                value={newResort.longitude}
                onChange={(e) => setNewResort({ ...newResort, longitude: e.target.value })}
                placeholder="Longitude (e.g. 75.7382)"
                className="rounded-xl border border-hampi-200 px-3 py-2"
              />
            </div>
            <input
              required
              value={newResort.shortDescription}
              onChange={(e) => setNewResort({ ...newResort, shortDescription: e.target.value })}
              placeholder="Short Tagline"
              className="w-full rounded-xl border border-hampi-200 px-3 py-2"
            />
            <textarea
              required
              rows={3}
              value={newResort.description}
              onChange={(e) => setNewResort({ ...newResort, description: e.target.value })}
              placeholder="Full Property Description"
              className="w-full rounded-xl border border-hampi-200 p-3"
            />
            <input
              value={newResort.imageUrl}
              onChange={(e) => setNewResort({ ...newResort, imageUrl: e.target.value })}
              placeholder="Primary Photo URL (e.g. /images/resorts/my-resort.jpg)"
              className="w-full rounded-xl border border-hampi-200 px-3 py-2"
            />
            <input
              value={newResort.amenitiesText}
              onChange={(e) => setNewResort({ ...newResort, amenitiesText: e.target.value })}
              placeholder="Comma-separated amenities"
              className="w-full rounded-xl border border-hampi-200 px-3 py-2"
            />
            <button type="submit" className="w-full rounded-xl bg-hampi-900 py-2.5 text-xs font-bold text-mysore-400">
              Submit Resort for Admin Approval
            </button>
          </form>
          )}
        </div>
      )}

      {/* Availability & Date Blocker Tab */}
      {tab === 'calendar' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <form onSubmit={handleBlockDate} className="rounded-2xl border border-hampi-200 bg-white p-5 space-y-3 text-sm">
            <h2 className="flex items-center gap-2 font-serif text-xl font-bold text-hampi-900">
              <CalendarOff className="h-5 w-5 text-red-600" /> Block Room Dates
            </h2>
            <select
              value={blockForm.roomId}
              onChange={(e) => setBlockForm({ ...blockForm, roomId: e.target.value })}
              className="w-full rounded-xl border border-hampi-200 bg-hampi-50 px-3 py-2"
            >
              {allOwnerRooms.map((rm) => (
                <option key={rm._id} value={rm._id}>
                  {rm.resortName} — {rm.name}
                </option>
              ))}
            </select>
            <input
              type="date"
              required
              value={blockForm.date}
              onChange={(e) => setBlockForm({ ...blockForm, date: e.target.value })}
              className="w-full rounded-xl border border-hampi-200 px-3 py-2"
            />
            <input
              type="number"
              min="1"
              value={blockForm.blockedUnits}
              onChange={(e) => setBlockForm({ ...blockForm, blockedUnits: e.target.value })}
              placeholder="Units to block"
              className="w-full rounded-xl border border-hampi-200 px-3 py-2"
            />
            <input
              value={blockForm.reason}
              onChange={(e) => setBlockForm({ ...blockForm, reason: e.target.value })}
              placeholder="Reason"
              className="w-full rounded-xl border border-hampi-200 px-3 py-2"
            />
            <button type="submit" className="w-full rounded-xl bg-hampi-900 py-2.5 text-xs font-bold text-mysore-400">
              Block Selected Date
            </button>
          </form>

          <div className="lg:col-span-2 rounded-2xl border border-hampi-200 bg-white p-5">
            <h3 className="font-serif text-lg font-bold text-hampi-900 mb-3">
              21-Day Inventory Calendar {selectedRoomCalendar ? `— ${selectedRoomCalendar.roomName}` : ''}
            </h3>
            {selectedRoomCalendar?.calendar && (
              <div className="grid grid-cols-3 sm:grid-cols-7 gap-2 text-center text-xs">
                {selectedRoomCalendar.calendar.map((d) => (
                  <div
                    key={d.date}
                    className={`rounded-xl border p-2 ${
                      d.isAvailable ? 'border-ghats-100 bg-ghats-50' : 'border-red-200 bg-red-50'
                    }`}
                  >
                    <p className="font-bold">{d.date.slice(5)}</p>
                    <p className="text-[10px]">Open: {d.availableUnits}/{d.totalUnits}</p>
                    {d.blockedUnits > 0 && <p className="text-[10px] text-red-700">Blocked: {d.blockedUnits}</p>}
                  </div>
                ))}
              </div>
            )}

            {selectedRoomCalendar?.blockedDates?.length > 0 && (
              <div className="mt-5 border-t border-hampi-100 pt-4 space-y-2">
                <p className="text-xs font-bold text-hampi-900">Active Date Blocks</p>
                {selectedRoomCalendar.blockedDates.map((blk) => (
                  <div key={blk._id} className="flex items-center justify-between rounded-xl bg-hampi-50 px-3 py-2 text-xs">
                    <span>
                      <strong>{new Date(blk.date).toISOString().split('T')[0]}</strong> • {blk.blockedUnits} unit(s) ({blk.reason})
                    </span>
                    <button
                      type="button"
                      onClick={() => handleUnblockDate(selectedRoomCalendar.roomId, blk._id)}
                      className="flex items-center gap-1 text-red-600 font-semibold"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Unblock
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'reviews' && (
        <div className="rounded-2xl border border-hampi-200 bg-white p-5 space-y-4">
          <div>
            <h2 className="font-serif text-xl font-bold text-hampi-900">Guest Reviews</h2>
            <p className="text-xs text-hampi-700">
              Post one public reply per verified guest review or report an inappropriate review to admins.
            </p>
          </div>
          {ownerReviews.length === 0 ? (
            <p className="text-sm text-hampi-700">No published reviews for your resorts yet.</p>
          ) : (
            <div className="space-y-3">
              {ownerReviews.map((rev) => (
                <div key={rev._id} className="rounded-xl border border-hampi-100 bg-hampi-50/70 p-4 text-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-hampi-900">
                      {rev.resort?.name} • ★{rev.rating} by {rev.user?.name || 'Guest'}
                    </span>
                    <span className="text-[11px] text-hampi-700">
                      Booking {rev.booking?.bookingCode || rev.booking?._id} • {new Date(rev.createdAt).toLocaleDateString('en-IN')}
                    </span>
                  </div>
                  <p className="text-sm text-hampi-900">{rev.comment}</p>

                  {rev.ownerReply?.text ? (
                    <div className="rounded-lg border border-ghats-100 bg-white p-2.5 text-xs text-ghats-900">
                      <strong>Your Public Reply:</strong> {rev.ownerReply.text}
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={replyDrafts[rev._id] || ''}
                        onChange={(e) => setReplyDrafts({ ...replyDrafts, [rev._id]: e.target.value })}
                        placeholder="Write one public reply..."
                        className="flex-1 min-w-[200px] rounded-lg border border-hampi-200 bg-white px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          setMsg('');
                          try {
                            await api.post(`/reviews/${rev._id}/reply`, { text: replyDrafts[rev._id] || '' });
                            setMsg('Public reply posted.');
                            setReplyDrafts({ ...replyDrafts, [rev._id]: '' });
                            await loadData();
                          } catch (err) {
                            setMsg(err.response?.data?.message || 'Unable to post reply.');
                          }
                        }}
                        className="rounded-lg bg-hampi-900 px-3 py-1.5 font-bold text-mysore-400"
                      >
                        Post Reply
                      </button>
                    </div>
                  )}

                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setReportingId(reportingId === rev._id ? '' : rev._id)}
                      className="text-[11px] font-semibold text-red-700 underline"
                    >
                      Report review to admin
                    </button>
                    {reportingId === rev._id && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        <input
                          type="text"
                          value={reportDrafts[rev._id] || ''}
                          onChange={(e) => setReportDrafts({ ...reportDrafts, [rev._id]: e.target.value })}
                          placeholder="Reason for reporting..."
                          className="flex-1 rounded border border-hampi-200 bg-white px-2.5 py-1 text-xs"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await api.post(`/reviews/${rev._id}/report`, { reason: reportDrafts[rev._id] || 'Inappropriate content' });
                              setMsg('Review reported to admin team.');
                              setReportingId('');
                            } catch (err) {
                              setMsg(err.response?.data?.message || 'Unable to report review.');
                            }
                          }}
                          className="rounded bg-red-600 px-3 py-1 font-bold text-white"
                        >
                          Submit Report
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'notifications' && <NotificationPanel />}
    </div>
  );
}
