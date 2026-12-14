// ==============================================================================
// Automated Security, Auth, RBAC & Payment Integrity Tests (node:test)
// Runs against an isolated MongoDB test database (karnataka_yatra_test).
// ==============================================================================
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const http = require('node:http');
const mongoose = require('mongoose');

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/karnataka_yatra_test';

const app = require('../app');
const User = require('../models/User');
const Destination = require('../models/Destination');
const Resort = require('../models/Resort');
const Room = require('../models/Room');
const Booking = require('../models/Booking');
const Payment = require('../models/Payment');
const Notification = require('../models/Notification');
const Review = require('../models/Review');
const Enquiry = require('../models/Enquiry');
const RoomNightLedger = require('../models/RoomNightLedger');
const SecurityLog = require('../models/SecurityLog');
const PlatformSettings = require('../models/PlatformSettings');
const { ROLES, OWNER_APPROVAL_STATUS, RESORT_APPROVAL_STATUS } = require('../config/constants');
const { haversineDistanceKm, hasValidCoordinates } = require('../utils/haversine');
const osmDiscoveryService = require('../services/osmDiscoveryService');
const { restoreDemoSampleStays, DEMO_RESTORE_CONFIG } = require('../data/restoreDemoStays');

let server;
let baseUrl;

const request = async (path, { method = 'GET', body, token, headers = {} } = {}) => {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = {};
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, headers: res.headers, body: json };
};

describe('One State Many Worlds Auth, RBAC & Booking Integrity Tests', () => {
  before(async () => {
    await mongoose.connect(process.env.MONGODB_URI);
    await Promise.all([
      User.deleteMany({}),
      Destination.deleteMany({}),
      Resort.deleteMany({}),
      Room.deleteMany({}),
      Booking.deleteMany({}),
      Payment.deleteMany({}),
      RoomNightLedger.deleteMany({}),
      SecurityLog.deleteMany({}),
      PlatformSettings.deleteMany({}),
    ]);
    await PlatformSettings.getSettings();

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.connection.close();
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('1. Rejects weak, personal-info, and blocklisted passwords on signup', async () => {
    const cases = [
      { label: 'short', password: 'Ab1!' },
      { label: 'common Password123!', password: 'Password123!' },
      { label: 'contains name', password: 'Kaveri@2026#' },
      { label: 'contains email prefix', password: 'mytraveler@2026#' },
      { label: 'contains space', password: 'Valid Pass@2026' },
    ];

    for (const c of cases) {
      const res = await request('/api/auth/signup', {
        method: 'POST',
        body: {
          name: 'Kaveri Rao',
          email: 'mytraveler@example.com',
          phone: '9845012345',
          password: c.password,
          confirmPassword: c.password,
          acceptTerms: true,
        },
      });
      assert.equal(res.status, 400, `Expected 400 for ${c.label}`);
    }
  });

  it('2. Blocks admin signup unconditionally (403)', async () => {
    const res = await request('/api/auth/signup', {
      method: 'POST',
      body: {
        name: 'Rogue Admin',
        email: 'rogue@example.com',
        phone: '9845012346',
        password: 'KrnStrong#2026!',
        confirmPassword: 'KrnStrong#2026!',
        role: 'admin',
        acceptTerms: true,
      },
    });
    assert.equal(res.status, 403);
    assert.match(res.body.message, /admin accounts cannot be created/i);
  });

  it('3. Rejects duplicate email on signup (409)', async () => {
    const payload = {
      name: 'Siddharth Hegde',
      email: 'siddharth@example.com',
      phone: '9845012347',
      password: 'GhatsTrail#2026!',
      confirmPassword: 'GhatsTrail#2026!',
      acceptTerms: true,
    };

    const first = await request('/api/auth/signup', { method: 'POST', body: payload });
    assert.equal(first.status, 201);
    assert.ok(first.body.token);

    const dup = await request('/api/auth/signup', { method: 'POST', body: payload });
    assert.equal(dup.status, 409);
    assert.match(dup.body.message, /You are already registered\. Please log in\./i);
  });

  it('4. Wrong password and unknown email both return identical generic error', async () => {
    const unknownRes = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'nobody@example.com', password: 'WrongPassword#99' },
    });
    assert.equal(unknownRes.status, 401);
    assert.equal(unknownRes.body.message, 'Invalid email or password');

    const wrongPwdRes = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'siddharth@example.com', password: 'WrongPassword#99' },
    });
    assert.equal(wrongPwdRes.status, 401);
    assert.equal(wrongPwdRes.body.message, 'Invalid email or password');
  });

  it('5. Locks account for 15 minutes after 5 failed login attempts', async () => {
    await User.create({
      name: 'Lockout Tester',
      email: 'lockout@example.com',
      phone: '9845012348',
      password: 'KrnValid#2026!',
      role: ROLES.CUSTOMER,
    });

    // Attempts 1..4 -> 401 generic error (attempt 1 was not run yet for this user)
    for (let i = 1; i <= 4; i += 1) {
      const r = await request('/api/auth/login', {
        method: 'POST',
        body: { email: 'lockout@example.com', password: 'BadPassword#1' },
      });
      assert.equal(r.status, 401, `Attempt ${i} should be 401`);
      assert.equal(r.body.message, 'Invalid email or password');
    }

    // Attempt 5 -> triggers 15-minute lockout (423)
    const fifth = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'lockout@example.com', password: 'BadPassword#1' },
    });
    assert.equal(fifth.status, 423);
    assert.match(fifth.body.message, /locked/i);

    // Even correct password is blocked during active lockout
    const duringLock = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'lockout@example.com', password: 'KrnValid#2026!' },
    });
    assert.equal(duringLock.status, 423);
  });

  it('6. Rejects expired password reset token and revokes sessions on valid reset', async () => {
    const expiredRawToken = crypto.randomBytes(32).toString('hex');
    const expiredHash = crypto.createHash('sha256').update(expiredRawToken).digest('hex');

    const user = await User.create({
      name: 'Reset Tester',
      email: 'resettester@example.com',
      phone: '9845012349',
      password: 'OldStrong#2026!',
      role: ROLES.CUSTOMER,
      passwordResetTokenHash: expiredHash,
      passwordResetExpiresAt: new Date(Date.now() - 60 * 1000), // Expired 1 minute ago
    });

    const expiredRes = await request('/api/auth/reset-password', {
      method: 'POST',
      body: {
        token: expiredRawToken,
        newPassword: 'NewStrong#2026!',
        confirmPassword: 'NewStrong#2026!',
      },
    });
    assert.equal(expiredRes.status, 400);
    assert.match(expiredRes.body.message, /expired/i);

    // Now test valid token -> revokes prior access token
    const loginBefore = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'resettester@example.com', password: 'OldStrong#2026!' },
    });
    assert.equal(loginBefore.status, 200);
    const oldToken = loginBefore.body.token;

    const validRawToken = crypto.randomBytes(32).toString('hex');
    user.passwordResetTokenHash = crypto.createHash('sha256').update(validRawToken).digest('hex');
    user.passwordResetExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
    await user.save({ validateBeforeSave: false });

    const resetOk = await request('/api/auth/reset-password', {
      method: 'POST',
      body: {
        token: validRawToken,
        newPassword: 'FreshStrong#2026!',
        confirmPassword: 'FreshStrong#2026!',
      },
    });
    assert.equal(resetOk.status, 200);

    // Old JWT issued prior to password reset must now be rejected
    const meWithOldToken = await request('/api/auth/me', { token: oldToken });
    assert.equal(meWithOldToken.status, 401);
  });

  it('7. Prevents customer from accessing Admin or Resort Owner routes (403)', async () => {
    await User.create({
      name: 'Regular Customer',
      email: 'cust@example.com',
      phone: '9845012350',
      password: 'CustStrong#2026!',
      role: ROLES.CUSTOMER,
    });

    const loginRes = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'cust@example.com', password: 'CustStrong#2026!' },
    });
    const custToken = loginRes.body.token;

    const adminAnalytics = await request('/api/admin/analytics', { token: custToken });
    assert.equal(adminAnalytics.status, 403);

    const adminUsers = await request('/api/admin/users', { token: custToken });
    assert.equal(adminUsers.status, 403);

    const ownerResorts = await request('/api/resorts/owner/my-resorts', { token: custToken });
    assert.equal(ownerResorts.status, 403);

    const ownerBookings = await request('/api/bookings/owner', { token: custToken });
    assert.equal(ownerBookings.status, 403);

    const createResort = await request('/api/resorts', {
      method: 'POST',
      token: custToken,
      body: { name: 'Unauthorized Resort' },
    });
    assert.equal(createResort.status, 403);
  });

  it('8. Ignores frontend price tampering, allows immediate signup -> login -> booking (no OTP), & supports Pay at Property', async () => {
    const owner = await User.create({
      name: 'Approved Partner',
      email: 'partner@example.com',
      phone: '9845012351',
      password: 'OwnerStrong#2026!',
      role: ROLES.RESORT_OWNER,
      ownerProfile: { businessName: 'Test Stay', approvalStatus: OWNER_APPROVAL_STATUS.APPROVED },
    });

    const resort = await Resort.create({
      owner: owner._id,
      name: 'Hampi Stone Haven',
      slug: 'hampi-stone-haven-test',
      district: 'Vijayanagara',
      region: 'North Karnataka',
      address: 'Hampi Road',
      latitude: 15.335,
      longitude: 76.46,
      shortDescription: 'Stone resort',
      description: 'Stone resort description',
      contactPhone: '9845012351',
      supportsPayAtProperty: true,
      approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
    });

    const room = await Room.create({
      resort: resort._id,
      name: 'Boulder Cottage',
      pricePerNight: 4000,
      taxPercent: 12,
      totalUnits: 3,
      maxGuests: 2,
    });

    // Fresh customer signs up -> logs in -> books immediately
    const signupRes = await request('/api/auth/signup', {
      method: 'POST',
      body: {
        name: 'Quick Booker',
        email: 'quickbooker@example.com',
        phone: '9845012352',
        password: 'HampiSunset#2026!',
        confirmPassword: 'HampiSunset#2026!',
        acceptTerms: true,
      },
    });
    assert.equal(signupRes.status, 201);
    assert.ok(signupRes.body.token);

    const custLogin = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'quickbooker@example.com', password: 'HampiSunset#2026!' },
    });
    assert.equal(custLogin.status, 200);
    assert.ok(custLogin.body.token);

    const checkIn = new Date(Date.now() + 5 * 86400000).toISOString().split('T')[0];
    const checkOut = new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0];

    // Customer sends tampered totalAmount: 1 -> server ignores and calculates 2 * 4000 + 12% = 8960
    const bookRes = await request('/api/bookings', {
      method: 'POST',
      token: custLogin.body.token,
      body: {
        resortId: resort._id,
        roomId: room._id,
        checkInDate: checkIn,
        checkOutDate: checkOut,
        roomsBooked: 1,
        guestsCount: 2,
        paymentMethod: 'pay_at_property',
        priceBreakdown: { totalAmount: 1 },
      },
    });

    assert.equal(bookRes.status, 201);
    assert.equal(bookRes.body.booking.status, 'confirmed - payment pending');
    assert.equal(bookRes.body.booking.priceBreakdown.roomSubtotal, 8000);
    assert.equal(bookRes.body.booking.priceBreakdown.taxes, 960);
    assert.equal(bookRes.body.booking.priceBreakdown.totalAmount, 8960);
  });

  it('9. Enforces strict email format, rejects disposable domains, and normalizes uppercase emails', async () => {
    const invalidEmails = [
      { label: 'missing @', email: 'missingatgmail.com' },
      { label: 'missing domain', email: 'useronly@' },
      { label: 'missing dot in domain', email: 'user@localhost' },
      { label: 'invalid ending (.demo)', email: 'user@karnataka.demo' },
      { label: 'spaces inside', email: 'user name@gmail.com' },
      { label: 'double dots local', email: 'user..name@gmail.com' },
      { label: 'double dots domain', email: 'user@gmail..com' },
    ];

    for (const c of invalidEmails) {
      const signupRes = await request('/api/auth/signup', {
        method: 'POST',
        body: {
          name: 'Email Tester',
          email: c.email,
          phone: '9845012355',
          password: 'ValidEmail#2026!',
          confirmPassword: 'ValidEmail#2026!',
          acceptTerms: true,
        },
      });
      assert.equal(signupRes.status, 400, `Signup should reject ${c.label}`);
      assert.equal(signupRes.body.message, 'Enter a valid email address');

      const loginBadRes = await request('/api/auth/login', {
        method: 'POST',
        body: { email: c.email, password: 'ValidEmail#2026!' },
      });
      assert.equal(loginBadRes.status, 400, `Login should reject ${c.label}`);
      assert.equal(loginBadRes.body.message, 'Enter a valid email address');
    }

    // Disposable email domain rejected on signup
    const disposableRes = await request('/api/auth/signup', {
      method: 'POST',
      body: {
        name: 'Temp User',
        email: 'tempuser@mailinator.com',
        phone: '9845012356',
        password: 'ValidEmail#2026!',
        confirmPassword: 'ValidEmail#2026!',
        acceptTerms: true,
      },
    });
    assert.equal(disposableRes.status, 400);
    assert.match(disposableRes.body.message, /disposable/i);

    // Uppercase + padded @gmail.com passes, stores lowercased, and works on login
    const upperSignup = await request('/api/auth/signup', {
      method: 'POST',
      body: {
        name: 'Kaveri Shetty',
        email: '  KARNATAKA.TRAVELER@GMAIL.COM  ',
        phone: '9845012357',
        password: 'CoorgHills#2026!',
        confirmPassword: 'CoorgHills#2026!',
        acceptTerms: true,
      },
    });
    assert.equal(upperSignup.status, 201);
    assert.equal(upperSignup.body.user.email, 'karnataka.traveler@gmail.com');

    const upperLogin = await request('/api/auth/login', {
      method: 'POST',
      body: {
        email: '  KARNATAKA.TRAVELER@GMAIL.COM ',
        password: 'CoorgHills#2026!',
      },
    });
    assert.equal(upperLogin.status, 200);
    assert.equal(upperLogin.body.user.email, 'karnataka.traveler@gmail.com');
  });

  it('10. Enforces strict ownership isolation: Owner A cannot view or edit Owner B resort, rooms, or bookings', async () => {
    const ownerA = await User.create({
      name: 'Owner Alpha',
      email: 'owner.alpha@example.com',
      phone: '9845012401',
      password: 'AlphaOwner#2026!',
      role: ROLES.RESORT_OWNER,
      ownerProfile: {
        businessName: 'Alpha Estate',
        approvalStatus: OWNER_APPROVAL_STATUS.APPROVED,
      },
    });
    const ownerB = await User.create({
      name: 'Owner Beta',
      email: 'owner.beta@example.com',
      phone: '9845012402',
      password: 'BetaOwner#2026!',
      role: ROLES.RESORT_OWNER,
      ownerProfile: {
        businessName: 'Beta Estate',
        approvalStatus: OWNER_APPROVAL_STATUS.APPROVED,
      },
    });
    const guest = await User.create({
      name: 'Guest Rakesh',
      email: 'guest.rakesh@example.com',
      phone: '9845012403',
      password: 'GuestUser#2026!',
      role: ROLES.CUSTOMER,
    });

    const loginA = await request('/api/auth/login', {
      method: 'POST',
      body: { email: ownerA.email, password: 'AlphaOwner#2026!' },
    });
    const loginB = await request('/api/auth/login', {
      method: 'POST',
      body: { email: ownerB.email, password: 'BetaOwner#2026!' },
    });
    const loginGuest = await request('/api/auth/login', {
      method: 'POST',
      body: { email: guest.email, password: 'GuestUser#2026!' },
    });
    const tokenA = loginA.body.token;
    const tokenB = loginB.body.token;
    const tokenGuest = loginGuest.body.token;

    // Owner B submits a resort (saved as pending)
    const createRes = await request('/api/resorts', {
      method: 'POST',
      token: tokenB,
      body: {
        name: 'Beta Misty Estate',
        district: 'Kodagu',
        region: 'Malnad',
        address: 'Madikeri Road, Kodagu',
        latitude: 12.42,
        longitude: 75.73,
        propertyType: 'Coffee Estate Stay',
        stayGroup: 'Resorts',
        shortDescription: 'Quiet estate retreat in Kodagu.',
        description: 'A scenic stay surrounded by coffee plantations.',
        contactPhone: '9845012402',
      },
    });
    assert.equal(createRes.status, 201);
    assert.equal(createRes.body.resort.approvalStatus, RESORT_APPROVAL_STATUS.PENDING);
    const resortB = createRes.body.resort;

    // Owner A cannot view Owner B's pending resort or list it in my-resorts
    const viewPendingByA = await request(`/api/resorts/${resortB.slug}`, { token: tokenA });
    assert.equal(viewPendingByA.status, 404);
    const listA = await request('/api/resorts/owner/my-resorts', { token: tokenA });
    assert.equal(listA.status, 200);
    assert.equal(listA.body.resorts.some((r) => String(r._id) === String(resortB._id)), false);

    // Owner A cannot edit or delete Owner B's resort
    const patchByA = await request(`/api/resorts/${resortB._id}`, {
      method: 'PATCH',
      token: tokenA,
      body: { name: 'Hijacked Resort' },
    });
    assert.equal(patchByA.status, 403);
    const delByA = await request(`/api/resorts/${resortB._id}`, {
      method: 'DELETE',
      token: tokenA,
    });
    assert.equal(delByA.status, 403);

    // Approve Resort B so Owner B adds a room and receives a booking
    await Resort.findByIdAndUpdate(resortB._id, {
      approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
    });
    const roomRes = await request('/api/rooms', {
      method: 'POST',
      token: tokenB,
      body: {
        resort: resortB._id,
        name: 'Beta Cedar Villa',
        roomType: 'Villa',
        pricePerNight: 4200,
        totalUnits: 2,
        maxGuests: 4,
      },
    });
    assert.equal(roomRes.status, 201);
    const roomB = roomRes.body.room;

    // Owner A cannot add, edit, or block dates on Owner B's room
    const addRoomByA = await request('/api/rooms', {
      method: 'POST',
      token: tokenA,
      body: {
        resort: resortB._id,
        name: 'Unauthorized Room',
        roomType: 'Standard',
        pricePerNight: 2500,
        totalUnits: 1,
        maxGuests: 2,
      },
    });
    assert.equal(addRoomByA.status, 403);

    const editRoomByA = await request(`/api/rooms/${roomB._id}`, {
      method: 'PATCH',
      token: tokenA,
      body: { pricePerNight: 999 },
    });
    assert.equal(editRoomByA.status, 403);

    const blockRoomByA = await request(`/api/rooms/${roomB._id}/block-dates`, {
      method: 'POST',
      token: tokenA,
      body: { dates: ['2027-02-10'], blockedUnits: 1, reason: 'Cross-owner test' },
    });
    assert.equal(blockRoomByA.status, 403);

    // Guest creates a booking for Resort B
    const bookingRes = await request('/api/bookings', {
      method: 'POST',
      token: tokenGuest,
      body: {
        resortId: resortB._id,
        roomId: roomB._id,
        checkInDate: '2027-02-15',
        checkOutDate: '2027-02-16',
        guestsCount: 2,
        roomsBooked: 1,
        paymentMethod: 'pay_at_property',
        guestDetails: { name: 'Guest Rakesh', phone: '9845012403', email: 'guest.rakesh@example.com' },
      },
    });
    assert.equal(bookingRes.status, 201);
    const bookingB = bookingRes.body.booking;

    // Owner A cannot inspect Owner B's bookings via list, resort filter, detail, or status update
    const ownerABookings = await request('/api/bookings/owner', { token: tokenA });
    assert.equal(ownerABookings.status, 200);
    assert.equal(ownerABookings.body.bookings.some((b) => String(b._id) === String(bookingB._id)), false);

    const filteredByResortB = await request(`/api/bookings/owner?resortId=${resortB._id}`, { token: tokenA });
    assert.equal(filteredByResortB.status, 403);

    const viewBookingByA = await request(`/api/bookings/${bookingB._id}`, { token: tokenA });
    assert.equal(viewBookingByA.status, 403);

    const updateBookingByA = await request(`/api/bookings/${bookingB._id}/status`, {
      method: 'PATCH',
      token: tokenA,
      body: { status: 'confirmed' },
    });
    assert.equal(updateBookingByA.status, 403);
  });

  it('11. Blocks customer accounts from all owner and admin endpoints', async () => {
    const cust = await User.create({
      name: 'Customer Protected',
      email: 'cust.protected@example.com',
      phone: '9845012499',
      password: 'CustProtected#2026!',
      role: ROLES.CUSTOMER,
    });
    const loginRes = await request('/api/auth/login', {
      method: 'POST',
      body: { email: cust.email, password: 'CustProtected#2026!' },
    });
    const token = loginRes.body.token;
    const fakeId = new mongoose.Types.ObjectId().toString();

    const blockedRoutes = [
      { method: 'GET', path: '/api/resorts/owner/my-resorts' },
      { method: 'POST', path: '/api/resorts' },
      { method: 'PATCH', path: `/api/resorts/${fakeId}` },
      { method: 'DELETE', path: `/api/resorts/${fakeId}` },
      { method: 'POST', path: '/api/rooms' },
      { method: 'PATCH', path: `/api/rooms/${fakeId}` },
      { method: 'GET', path: '/api/bookings/owner' },
      { method: 'GET', path: '/api/admin/analytics' },
      { method: 'GET', path: '/api/admin/users' },
      { method: 'GET', path: '/api/admin/resorts' },
      { method: 'PATCH', path: `/api/auth/owners/${fakeId}/approval` },
      { method: 'PATCH', path: `/api/resorts/${fakeId}/approval` },
    ];

    for (const r of blockedRoutes) {
      const res = await request(r.path, {
        method: r.method,
        token,
        body: r.method === 'GET' ? undefined : {},
      });
      assert.equal(res.status, 403, `Customer should get 403 on ${r.method} ${r.path}`);
    }
  });

  it('12. Manual checkout submits pending booking + awaiting_verification payment, holds dates, enforces admin-only approve/reject, handles double-clicks, expires after PENDING_APPROVAL_HOURS, counts only approved revenue, respects MANUAL_PAYMENTS=false, & preserves Razorpay', async () => {
    const { releaseExpiredPendingBookings } = require('../services/bookingCleanupJob');
    const prevManual = process.env.MANUAL_PAYMENTS;
    const prevDisplayAmt = process.env.PAYMENT_DISPLAY_AMOUNT;
    const prevApprovalHours = process.env.PENDING_APPROVAL_HOURS;
    const prevNodeEnv = process.env.NODE_ENV;
    const prevRzpId = process.env.RAZORPAY_KEY_ID;
    const prevRzpSecret = process.env.RAZORPAY_KEY_SECRET;

    try {
      process.env.NODE_ENV = 'test';
      process.env.MANUAL_PAYMENTS = 'true';
      process.env.PAYMENT_DISPLAY_AMOUNT = '0';
      process.env.PENDING_APPROVAL_HOURS = '48';

      const [adminUser, ownerUser, custA, custB] = await Promise.all([
        User.create({
          name: 'Revenue Audit Admin',
          email: 'rev.admin@example.com',
          phone: '9845012601',
          password: 'RevAdmin#2026!',
          role: ROLES.ADMIN,
        }),
        User.create({
          name: 'Coorg Stay Owner',
          email: 'coorg.owner@example.com',
          phone: '9845012602',
          password: 'CoorgOwner#2026!',
          role: ROLES.RESORT_OWNER,
          ownerProfile: { businessName: 'Kaveri Estate', approvalStatus: OWNER_APPROVAL_STATUS.APPROVED },
        }),
        User.create({
          name: 'Meera Nair',
          email: 'meera.nair@example.com',
          phone: '9845012603',
          password: 'MeeraPass#2026!',
          role: ROLES.CUSTOMER,
        }),
        User.create({
          name: 'Vikram Shetty',
          email: 'vikram.shetty@example.com',
          phone: '9845012604',
          password: 'VikramPass#2026!',
          role: ROLES.CUSTOMER,
        }),
      ]);

      const resort = await Resort.create({
        owner: ownerUser._id,
        name: 'Kaveri Mist Retreat',
        slug: 'kaveri-mist-retreat-pay-test',
        district: 'Kodagu',
        region: 'Malnad',
        address: 'Madikeri Bypass, Kodagu',
        latitude: 12.4244,
        longitude: 75.7382,
        shortDescription: 'Misty valley stay',
        description: 'Peaceful misty valley resort for instant payment integrity testing.',
        contactPhone: '9845012602',
        supportsPayAtProperty: true,
        approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
      });

      const roomSingle = await Room.create({
        resort: resort._id,
        name: 'Valley Villa',
        roomType: 'Villa',
        pricePerNight: 5000,
        taxPercent: 12,
        totalUnits: 1,
        maxGuests: 3,
      });

      const roomMulti = await Room.create({
        resort: resort._id,
        name: 'Garden Suite',
        roomType: 'Suite',
        pricePerNight: 3000,
        taxPercent: 12,
        totalUnits: 3,
        maxGuests: 2,
      });

      const [loginAdmin, loginOwner, loginA, loginB] = await Promise.all([
        request('/api/auth/login', {
          method: 'POST',
          body: { email: adminUser.email, password: 'RevAdmin#2026!' },
        }),
        request('/api/auth/login', {
          method: 'POST',
          body: { email: ownerUser.email, password: 'CoorgOwner#2026!' },
        }),
        request('/api/auth/login', {
          method: 'POST',
          body: { email: custA.email, password: 'MeeraPass#2026!' },
        }),
        request('/api/auth/login', {
          method: 'POST',
          body: { email: custB.email, password: 'VikramPass#2026!' },
        }),
      ]);
      const adminToken = loginAdmin.body.token;
      const ownerToken = loginOwner.body.token;
      const tokenA = loginA.body.token;
      const tokenB = loginB.body.token;

      // Baseline admin revenue before booking
      const baselineAnalytics = await request('/api/admin/analytics', { token: adminToken });
      assert.equal(baselineAnalytics.status, 200);
      const baselineGross = baselineAnalytics.body.kpis.grossRevenue;
      const baselineCommission = baselineAnalytics.body.kpis.totalCommission;

      // Config reflects MANUAL_PAYMENTS=true & PAYMENT_DISPLAY_AMOUNT=0
      const cfgRes = await request('/api/payments/config');
      assert.equal(cfgRes.status, 200);
      assert.equal(cfgRes.body.manualPayments, true);
      assert.equal(cfgRes.body.paymentDisplayAmount, 0);

      const d1 = new Date(Date.now() + 20 * 86400000).toISOString().split('T')[0];
      const d2 = new Date(Date.now() + 21 * 86400000).toISOString().split('T')[0];

      // 1. Submit at checkout creates a PENDING booking + AWAITING_VERIFICATION UPI payment
      const beforeSubmitMs = Date.now();
      const payRes = await request('/api/payments/manual/submit', {
        method: 'POST',
        token: tokenA,
        body: {
          resortId: resort._id,
          roomId: roomSingle._id,
          checkInDate: d1,
          checkOutDate: d2,
          roomsBooked: 1,
          guestsCount: 2,
          priceBreakdown: { totalAmount: 1 }, // tampered client amount ignored
          guestDetails: { name: 'Meera Nair', email: custA.email, phone: custA.phone },
        },
      });
      assert.equal(payRes.status, 201);
      const createdBooking = payRes.body.booking;
      const createdPayment = payRes.body.payment;
      assert.equal(createdBooking.status, 'pending');
      assert.equal(createdBooking.paymentMethod, 'UPI');
      assert.equal(String(createdBooking.owner), String(ownerUser._id));
      assert.equal(createdBooking.priceBreakdown.totalAmount, 5600);
      assert.ok(createdBooking.paymentExpiresAt);
      const expiresHours =
        (new Date(createdBooking.paymentExpiresAt).getTime() - beforeSubmitMs) / 3600000;
      assert.ok(expiresHours > 47.9 && expiresHours <= 48.1, 'Expected ~48h expiry from PENDING_APPROVAL_HOURS');
      assert.equal(createdPayment.method, 'UPI');
      assert.equal(createdPayment.status, 'awaiting_verification');
      assert.equal(createdPayment.verified, false);
      assert.equal(createdPayment.amountCharged, 0);
      assert.equal(createdPayment.bookingAmount, 5600);

      // Submit notifications sent to Customer (pending), Owner (awaiting approval), and Admin (needs approval)
      const submitNotifs = await Notification.find({
        relatedBooking: createdBooking._id,
        type: 'BOOKING_PENDING_APPROVAL',
      }).lean();
      const submitRoles = new Set(submitNotifs.map((n) => n.recipientRole));
      assert.ok(submitRoles.has(ROLES.CUSTOMER), 'Customer pending notification missing');
      assert.ok(submitRoles.has(ROLES.RESORT_OWNER), 'Owner awaiting-approval notification missing');
      assert.ok(submitRoles.has(ROLES.ADMIN), 'Admin approval-needed notification missing');

      // 2. Pending booking holds room & dates (cannot be double-booked by same user or another user)
      const repeatSameUser = await request('/api/payments/manual/submit', {
        method: 'POST',
        token: tokenA,
        body: {
          resortId: resort._id,
          roomId: roomSingle._id,
          checkInDate: d1,
          checkOutDate: d2,
          roomsBooked: 1,
          guestsCount: 2,
        },
      });
      assert.equal(repeatSameUser.status, 409);

      const soldOutOtherUser = await request('/api/payments/manual/submit', {
        method: 'POST',
        token: tokenB,
        body: {
          resortId: resort._id,
          roomId: roomSingle._id,
          checkInDate: d1,
          checkOutDate: d2,
          roomsBooked: 1,
          guestsCount: 2,
        },
      });
      assert.equal(soldOutOtherUser.status, 409);

      // Concurrent double-click on multi-unit room allows only 1 pending booking
      const d3 = new Date(Date.now() + 25 * 86400000).toISOString().split('T')[0];
      const d4 = new Date(Date.now() + 26 * 86400000).toISOString().split('T')[0];
      const [click1, click2] = await Promise.all([
        request('/api/payments/manual/submit', {
          method: 'POST',
          token: tokenB,
          body: {
            resortId: resort._id,
            roomId: roomMulti._id,
            checkInDate: d3,
            checkOutDate: d4,
            roomsBooked: 1,
            guestsCount: 2,
          },
        }),
        request('/api/payments/manual/submit', {
          method: 'POST',
          token: tokenB,
          body: {
            resortId: resort._id,
            roomId: roomMulti._id,
            checkInDate: d3,
            checkOutDate: d4,
            roomsBooked: 1,
            guestsCount: 2,
          },
        }),
      ]);
      const statuses = [click1.status, click2.status].sort();
      assert.deepEqual(statuses, [201, 409]);
      const pendingBookingB = click1.status === 201 ? click1.body.booking : click2.body.booking;

      // 3. Before approval: revenue & commission DO NOT count pending bookings; pending count updates
      const pendingAnalytics = await request('/api/admin/analytics', { token: adminToken });
      assert.equal(pendingAnalytics.status, 200);
      assert.equal(pendingAnalytics.body.kpis.grossRevenue, baselineGross);
      assert.equal(pendingAnalytics.body.kpis.totalCommission, baselineCommission);
      assert.ok(pendingAnalytics.body.kpis.pendingBookings >= 2);

      const ownerPendingRes = await request('/api/bookings/owner', { token: ownerToken });
      assert.equal(ownerPendingRes.status, 200);
      assert.equal(ownerPendingRes.body.earnings.grossAmount, 0);
      const ownerPendingRow = ownerPendingRes.body.bookings.find(
        (b) => String(b._id) === String(createdBooking._id)
      );
      assert.equal(ownerPendingRow.status, 'pending');

      // Customer sees booking as pending + awaiting_verification
      const custPendingRes = await request('/api/bookings/my', { token: tokenA });
      const custPendingRow = custPendingRes.body.bookings.find(
        (b) => String(b._id) === String(createdBooking._id)
      );
      assert.equal(custPendingRow.status, 'pending');
      assert.equal(custPendingRow.paymentStatus, 'awaiting_verification');

      // Admin bookings list returns pending bookings first
      const adminListRes = await request('/api/admin/bookings', { token: adminToken });
      assert.equal(adminListRes.status, 200);
      assert.equal(adminListRes.body.bookings[0].status, 'pending');

      // 4. Customer and Resort Owner CANNOT approve or reject pending bookings (403)
      const [custTryApprove, ownerTryApprove, ownerTryStatus, ownerTryReject] = await Promise.all([
        request(`/api/admin/bookings/${createdBooking._id}/approve`, {
          method: 'POST',
          token: tokenA,
        }),
        request(`/api/admin/bookings/${createdBooking._id}/approve`, {
          method: 'POST',
          token: ownerToken,
        }),
        request(`/api/bookings/${createdBooking._id}/status`, {
          method: 'PATCH',
          token: ownerToken,
          body: { status: 'confirmed' },
        }),
        request(`/api/admin/bookings/${createdBooking._id}/reject`, {
          method: 'POST',
          token: ownerToken,
          body: { reason: 'Owner trying to reject' },
        }),
      ]);
      assert.equal(custTryApprove.status, 403);
      assert.equal(ownerTryApprove.status, 403);
      assert.equal(ownerTryStatus.status, 403);
      assert.equal(ownerTryReject.status, 403);

      // 5. Admin approves booking A (idempotent against repeated clicks)
      const [approve1, approve2] = await Promise.all([
        request(`/api/admin/bookings/${createdBooking._id}/approve`, {
          method: 'POST',
          token: adminToken,
        }),
        request(`/api/admin/bookings/${createdBooking._id}/approve`, {
          method: 'POST',
          token: adminToken,
        }),
      ]);
      assert.equal(approve1.status, 200);
      assert.equal(approve2.status, 200);
      const approveRepeat = await request(`/api/admin/bookings/${createdBooking._id}/approve`, {
        method: 'POST',
        token: adminToken,
      });
      assert.equal(approveRepeat.status, 200);
      assert.equal(approveRepeat.body.alreadyProcessed, true);
      assert.equal(approveRepeat.body.booking.status, 'confirmed');
      assert.equal(approveRepeat.body.payment.status, 'SUCCESS');
      assert.equal(approveRepeat.body.payment.verified, true);

      // Customer & Owner receive exactly 1 confirmation notification each (no duplicates on repeat click)
      const confirmNotifs = await Notification.find({
        relatedBooking: createdBooking._id,
        type: 'BOOKING_CONFIRMED',
      }).lean();
      assert.equal(
        confirmNotifs.filter((n) => n.recipientRole === ROLES.CUSTOMER).length,
        1
      );
      assert.equal(
        confirmNotifs.filter((n) => n.recipientRole === ROLES.RESORT_OWNER).length,
        1
      );

      // Rejecting an already-approved booking is rejected safely (400)
      const rejectAfterApprove = await request(`/api/admin/bookings/${createdBooking._id}/reject`, {
        method: 'POST',
        token: adminToken,
        body: { reason: 'Too late' },
      });
      assert.equal(rejectAfterApprove.status, 400);

      // 6. Owner & Customer see approved booking as confirmed ("Booked") + revenue counts ONLY approved payment
      const ownerBookingsRes = await request('/api/bookings/owner', { token: ownerToken });
      assert.equal(ownerBookingsRes.status, 200);
      const ownerRow = ownerBookingsRes.body.bookings.find(
        (b) => String(b._id) === String(createdBooking._id)
      );
      assert.ok(ownerRow);
      assert.equal(ownerRow.status, 'confirmed');
      // Only Booking A (5600) is approved; pendingBookingB (3360) is NOT counted yet
      assert.equal(ownerBookingsRes.body.earnings.grossAmount, 5600);
      assert.ok(ownerBookingsRes.body.earnings.netOwnerPayout > 0);

      const custBookingsRes = await request('/api/bookings/my', { token: tokenA });
      assert.equal(custBookingsRes.status, 200);
      const custRow = custBookingsRes.body.bookings.find(
        (b) => String(b._id) === String(createdBooking._id)
      );
      assert.ok(custRow);
      assert.equal(custRow.status, 'confirmed');
      assert.equal(custRow.paymentStatus, 'SUCCESS');

      const adminPaymentsRes = await request('/api/admin/payments', { token: adminToken });
      assert.equal(adminPaymentsRes.status, 200);
      const payRow = adminPaymentsRes.body.payments.find(
        (p) => String(p._id) === String(createdPayment._id)
      );
      assert.ok(payRow);
      assert.equal(payRow.status, 'SUCCESS');
      assert.equal(payRow.method, 'UPI');
      assert.equal(payRow.bookingAmount, 5600);
      assert.equal(payRow.verified, true);
      assert.equal(payRow.customer.name, 'Meera Nair');

      const afterApproveAnalytics = await request('/api/admin/analytics', { token: adminToken });
      assert.equal(afterApproveAnalytics.status, 200);
      assert.equal(afterApproveAnalytics.body.kpis.grossRevenue, baselineGross + 5600);
      assert.ok(afterApproveAnalytics.body.kpis.totalCommission > baselineCommission);

      // 7. Admin rejects pendingBookingB with reason -> cancels booking, marks payment rejected,
      //    releases dates once (safe against repeated clicks), notifies customer & owner, and keeps revenue unchanged
      const rejectRes = await request(`/api/admin/bookings/${pendingBookingB._id}/reject`, {
        method: 'POST',
        token: adminToken,
        body: { reason: 'Payment screenshot unclear' },
      });
      assert.equal(rejectRes.status, 200);
      assert.equal(rejectRes.body.booking.status, 'cancelled');
      assert.equal(rejectRes.body.booking.rejectionReason, 'Payment screenshot unclear');
      assert.equal(rejectRes.body.payment.status, 'rejected');

      // Repeated reject call is idempotent & does not double-release room inventory
      const rejectRepeat = await request(`/api/admin/bookings/${pendingBookingB._id}/reject`, {
        method: 'POST',
        token: adminToken,
        body: { reason: 'Duplicate click' },
      });
      assert.equal(rejectRepeat.status, 200);
      assert.equal(rejectRepeat.body.alreadyProcessed, true);

      const rejectNotifs = await Notification.find({
        relatedBooking: pendingBookingB._id,
        type: 'BOOKING_REJECTED',
      }).lean();
      assert.equal(rejectNotifs.filter((n) => n.recipientRole === ROLES.CUSTOMER).length, 1);
      assert.match(
        rejectNotifs.find((n) => n.recipientRole === ROLES.CUSTOMER).message,
        /Payment screenshot unclear/
      );
      assert.equal(rejectNotifs.filter((n) => n.recipientRole === ROLES.RESORT_OWNER).length, 1);

      // Rejected booking does not add revenue/commission
      const afterRejectAnalytics = await request('/api/admin/analytics', { token: adminToken });
      assert.equal(afterRejectAnalytics.body.kpis.grossRevenue, baselineGross + 5600);

      // Released dates on roomMulti are immediately available again (full 3 units open!)
      const availAfterReject = await request(
        `/api/rooms/${roomMulti._id}/availability?checkIn=${d3}&checkOut=${d4}&rooms=3`
      );
      assert.equal(availAfterReject.status, 200);
      assert.equal(availAfterReject.body.available, true);
      assert.equal(availAfterReject.body.minAvailableUnits, 3);

      // Customer A can book those released dates now (and let's test PENDING_APPROVAL_HOURS expiry)
      const rebookRes = await request('/api/payments/manual/submit', {
        method: 'POST',
        token: tokenA,
        body: {
          resortId: resort._id,
          roomId: roomMulti._id,
          checkInDate: d3,
          checkOutDate: d4,
          roomsBooked: 3,
          guestsCount: 4,
        },
      });
      assert.equal(rebookRes.status, 201);
      const expiringBooking = rebookRes.body.booking;

      // Fast-forward expiry past PENDING_APPROVAL_HOURS window and run cleanup job
      await Booking.updateOne(
        { _id: expiringBooking._id },
        { $set: { paymentExpiresAt: new Date(Date.now() - 60000) } }
      );
      const expiredCount = await releaseExpiredPendingBookings();
      assert.equal(expiredCount, 1);

      const expiredDoc = await Booking.findById(expiringBooking._id).lean();
      assert.equal(expiredDoc.status, 'cancelled');
      assert.match(expiredDoc.cancellation.reason, /48 hours/);

      // Customer & Owner notified of expiry cancellation and room dates released
      const expiredNotifs = await Notification.find({
        relatedBooking: expiringBooking._id,
        type: 'BOOKING_EXPIRED',
      }).lean();
      assert.equal(expiredNotifs.filter((n) => n.recipientRole === ROLES.CUSTOMER).length, 1);
      assert.equal(expiredNotifs.filter((n) => n.recipientRole === ROLES.RESORT_OWNER).length, 1);

      const availAfterExpire = await request(
        `/api/rooms/${roomMulti._id}/availability?checkIn=${d3}&checkOut=${d4}&rooms=3`
      );
      assert.equal(availAfterExpire.body.available, true);
      assert.equal(availAfterExpire.body.minAvailableUnits, 3);

      // 6. Refused (403) when MANUAL_PAYMENTS is false or NODE_ENV=production without MANUAL_PAYMENTS=true
      const d5 = new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0];
      const d6 = new Date(Date.now() + 31 * 86400000).toISOString().split('T')[0];

      process.env.MANUAL_PAYMENTS = 'false';
      const disabledCfg = await request('/api/payments/config');
      assert.equal(disabledCfg.body.manualPayments, false);

      const disabledPay = await request('/api/payments/manual/confirm', {
        method: 'POST',
        token: tokenA,
        body: {
          resortId: resort._id,
          roomId: roomSingle._id,
          checkInDate: d5,
          checkOutDate: d6,
          roomsBooked: 1,
          guestsCount: 2,
        },
      });
      assert.equal(disabledPay.status, 403);

      delete process.env.MANUAL_PAYMENTS;
      process.env.NODE_ENV = 'production';
      const prodDefaultPay = await request('/api/payments/manual/confirm', {
        method: 'POST',
        token: tokenA,
        body: {
          resortId: resort._id,
          roomId: roomSingle._id,
          checkInDate: d5,
          checkOutDate: d6,
          roomsBooked: 1,
          guestsCount: 2,
        },
      });
      assert.equal(prodDefaultPay.status, 403);

      // 7. Old /demo/* endpoints are gone (404) & Razorpay verify still works
      process.env.NODE_ENV = 'test';
      process.env.MANUAL_PAYMENTS = 'true';
      const oldDemoPayRes = await request('/api/payments/demo/pay', {
        method: 'POST',
        token: tokenA,
        body: {
          resortId: resort._id,
          roomId: roomSingle._id,
          checkInDate: d5,
          checkOutDate: d6,
          roomsBooked: 1,
          guestsCount: 2,
        },
      });
      assert.equal(oldDemoPayRes.status, 404);

      process.env.RAZORPAY_KEY_ID = 'rzp_test_unit_key123';
      process.env.RAZORPAY_KEY_SECRET = 'rzp_secret_unit_key456';

      const rzpCfg = await request('/api/payments/config');
      assert.equal(rzpCfg.status, 200);
      assert.equal(rzpCfg.body.razorpayEnabled, true);

      const realOrderId = 'order_unit_rzp_001';
      const realPaymentId = 'pay_unit_rzp_001';
      const rzpBooking = await Booking.create({
        bookingCode: `KY-RZP-${Date.now().toString(36).slice(-4).toUpperCase()}`,
        customer: custA._id,
        resort: resort._id,
        room: roomSingle._id,
        owner: ownerUser._id,
        guestDetails: { name: custA.name, email: custA.email, phone: custA.phone },
        checkInDate: new Date(Date.now() + 35 * 86400000),
        checkOutDate: new Date(Date.now() + 36 * 86400000),
        nights: 1,
        roomsBooked: 1,
        guestsCount: 2,
        priceBreakdown: {
          pricePerNight: 5000,
          roomSubtotal: 5000,
          taxPercent: 12,
          taxes: 600,
          totalAmount: 5600,
          commissionPercent: 12,
          platformCommission: 600,
          ownerPayout: 4400,
        },
        paymentMethod: 'upi',
        isDemoBooking: false,
        status: 'pending',
      });
      await Payment.create({
        booking: rzpBooking._id,
        customer: custA._id,
        resort: resort._id,
        amount: 5600,
        bookingAmount: 5600,
        isDemo: false,
        currency: 'INR',
        method: 'upi',
        razorpayOrderId: realOrderId,
        status: 'created',
      });

      const validSig = crypto
        .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
        .update(`${realOrderId}|${realPaymentId}`)
        .digest('hex');

      const verifyRes = await request('/api/payments/verify', {
        method: 'POST',
        token: tokenA,
        body: {
          bookingId: rzpBooking._id,
          razorpay_order_id: realOrderId,
          razorpay_payment_id: realPaymentId,
          razorpay_signature: validSig,
          method: 'upi',
        },
      });
      assert.equal(verifyRes.status, 200);
      assert.equal(verifyRes.body.booking.status, 'confirmed');
      assert.equal(verifyRes.body.payment.status, 'captured');
      assert.equal(verifyRes.body.payment.amountCharged, 5600);
      assert.equal(verifyRes.body.payment.signatureVerified, true);
      assert.equal(verifyRes.body.payment.verified, true);
    } finally {
      if (prevManual === undefined) delete process.env.MANUAL_PAYMENTS;
      else process.env.MANUAL_PAYMENTS = prevManual;
      if (prevDisplayAmt === undefined) delete process.env.PAYMENT_DISPLAY_AMOUNT;
      else process.env.PAYMENT_DISPLAY_AMOUNT = prevDisplayAmt;
      if (prevApprovalHours === undefined) delete process.env.PENDING_APPROVAL_HOURS;
      else process.env.PENDING_APPROVAL_HOURS = prevApprovalHours;
      if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevNodeEnv;
      if (prevRzpId === undefined) delete process.env.RAZORPAY_KEY_ID;
      else process.env.RAZORPAY_KEY_ID = prevRzpId;
      if (prevRzpSecret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
      else process.env.RAZORPAY_KEY_SECRET = prevRzpSecret;
    }
  });

  it('13. Enforces production deployment settings: trust proxy, SameSite=None+Secure cookies, strict CORS, & startup env validation', async () => {
    const envModule = require('../config/env');
    assert.equal(app.get('trust proxy'), 1);

    const prevNodeEnv = process.env.NODE_ENV;
    const prevClientUrl = process.env.CLIENT_URL;
    const prevJwtSecret = process.env.JWT_SECRET;
    const prevMongo = process.env.MONGODB_URI;
    const prevAdminEmail = process.env.ADMIN_EMAIL;
    const prevAdminPwd = process.env.ADMIN_PASSWORD;

    try {
      await User.create({
        name: 'Prod Cookie User',
        email: 'prodcookie@example.com',
        phone: '9845098765',
        password: 'ProdCookie#2026!',
        role: ROLES.CUSTOMER,
      });

      // Local / test mode -> SameSite=Lax without Secure
      const devLogin = await request('/api/auth/login', {
        method: 'POST',
        body: { email: 'prodcookie@example.com', password: 'ProdCookie#2026!' },
      });
      assert.equal(devLogin.status, 200);
      const devCookie = devLogin.headers.get('set-cookie') || '';
      assert.match(devCookie, /HttpOnly/i);
      assert.match(devCookie, /SameSite=Lax/i);

      // Production mode -> HttpOnly + Secure + SameSite=None + strict CORS
      process.env.NODE_ENV = 'production';
      process.env.CLIENT_URL = 'https://karnataka-yatra.vercel.app';

      const prodLogin = await request('/api/auth/login', {
        method: 'POST',
        headers: { Origin: 'https://karnataka-yatra.vercel.app' },
        body: { email: 'prodcookie@example.com', password: 'ProdCookie#2026!' },
      });
      assert.equal(prodLogin.status, 200);
      const prodCookie = prodLogin.headers.get('set-cookie') || '';
      assert.match(prodCookie, /HttpOnly/i);
      assert.match(prodCookie, /Secure/i);
      assert.match(prodCookie, /SameSite=None/i);
      assert.equal(
        prodLogin.headers.get('access-control-allow-origin'),
        'https://karnataka-yatra.vercel.app'
      );
      assert.equal(prodLogin.headers.get('access-control-allow-credentials'), 'true');

      const blockedCors = await request('/api/health', {
        headers: { Origin: 'https://evil-attacker.example.com' },
      });
      assert.equal(blockedCors.headers.get('access-control-allow-origin'), null);

      // Startup env validator rejects placeholders & missing required keys
      process.env.JWT_SECRET = 'replace_with_a_long_random_64_char_secret_string';
      assert.throws(() => envModule.validateStartupEnv(), /JWT_SECRET/i);

      delete process.env.CLIENT_URL;
      process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
      assert.throws(() => envModule.validateStartupEnv(), /CLIENT_URL is missing/i);
    } finally {
      if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevNodeEnv;
      if (prevClientUrl === undefined) delete process.env.CLIENT_URL;
      else process.env.CLIENT_URL = prevClientUrl;
      if (prevJwtSecret === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = prevJwtSecret;
      if (prevMongo === undefined) delete process.env.MONGODB_URI;
      else process.env.MONGODB_URI = prevMongo;
      if (prevAdminEmail === undefined) delete process.env.ADMIN_EMAIL;
      else process.env.ADMIN_EMAIL = prevAdminEmail;
      if (prevAdminPwd === undefined) delete process.env.ADMIN_PASSWORD;
      else process.env.ADMIN_PASSWORD = prevAdminPwd;
    }
  });

  it('14. Enforces listed real-stay rules (unbookable until claimed/verified, enquiry notifies admin, archived sample stays hidden)', async () => {
    const adminUser = await User.create({
      name: 'Listing Audit Admin',
      email: 'listing.admin@example.com',
      phone: '9845012701',
      password: 'ListAdmin#2026!',
      role: ROLES.ADMIN,
    });
    const ownerUser = await User.create({
      name: 'Claiming Owner',
      email: 'claim.owner@example.com',
      phone: '9845012702',
      password: 'ClaimOwner#2026!',
      role: ROLES.RESORT_OWNER,
      ownerProfile: { businessName: 'Badami Heritage Stay', approvalStatus: OWNER_APPROVAL_STATUS.APPROVED },
    });
    const custUser = await User.create({
      name: 'Enquiry Traveler',
      email: 'enq.traveler@example.com',
      phone: '9845012703',
      password: 'EnqTravel#2026!',
      role: ROLES.CUSTOMER,
    });

    const [loginAdmin, loginOwner, loginCust] = await Promise.all([
      request('/api/auth/login', { method: 'POST', body: { email: adminUser.email, password: 'ListAdmin#2026!' } }),
      request('/api/auth/login', { method: 'POST', body: { email: ownerUser.email, password: 'ClaimOwner#2026!' } }),
      request('/api/auth/login', { method: 'POST', body: { email: custUser.email, password: 'EnqTravel#2026!' } }),
    ]);
    const adminToken = loginAdmin.body.token;
    const ownerToken = loginOwner.body.token;
    const custToken = loginCust.body.token;

    // 1. Public-source listed stay (no owner, no fake price/rating/amenities/images)
    const listedStay = await Resort.create({
      name: 'Hotel Heritage Inn OSM',
      slug: 'hotel-heritage-inn-osm-test',
      district: 'Bagalkot',
      region: 'North Karnataka',
      latitude: 15.918,
      longitude: 75.676,
      propertyType: 'Hotel',
      stayGroup: 'Hotels',
      listingStatus: 'listed',
      isSampleListing: false,
      bookable: false,
      source: 'OpenStreetMap',
      sourceId: 'node/999000111',
      approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
      isActive: true,
    });
    assert.equal(listedStay.startingPricePerNight, null);
    assert.equal(listedStay.averageRating, null);
    assert.equal(listedStay.bookable, false);

    // 2. Archived sample stay is preserved in DB (not deleted) but hidden from public listing
    const archivedSample = await Resort.create({
      owner: ownerUser._id,
      name: 'Old Sample Resort Preserved',
      slug: 'old-sample-resort-preserved-test',
      district: 'Bagalkot',
      region: 'North Karnataka',
      latitude: 15.92,
      longitude: 75.68,
      isSampleListing: true,
      sampleLabel: 'Archived sample listing',
      isActive: false,
      approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
    });

    const publicResorts = await request('/api/resorts?district=Bagalkot');
    assert.equal(publicResorts.status, 200);
    assert.ok(publicResorts.body.resorts.some((r) => String(r._id) === String(listedStay._id)));
    assert.ok(!publicResorts.body.resorts.some((r) => String(r._id) === String(archivedSample._id)));

    // 3. Booking listed stay directly is rejected (400)
    const dummyRoom = await Room.create({
      resort: listedStay._id,
      name: 'Placeholder Room',
      pricePerNight: 2000,
      totalUnits: 1,
      maxGuests: 2,
    });
    const d1 = new Date(Date.now() + 40 * 86400000).toISOString().split('T')[0];
    const d2 = new Date(Date.now() + 42 * 86400000).toISOString().split('T')[0];
    const tryBookListed = await request('/api/payments/manual/submit', {
      method: 'POST',
      token: custToken,
      body: {
        resortId: listedStay._id,
        roomId: dummyRoom._id,
        checkInDate: d1,
        checkOutDate: d2,
      },
    });
    assert.equal(tryBookListed.status, 400);

    // 4. Visitor enquiry on listed stay notifies admin
    const enqRes = await request('/api/content/enquiries', {
      method: 'POST',
      body: {
        resortId: listedStay._id,
        name: 'Traveler Enquirer',
        email: 'enquirer@example.com',
        phone: '9845001122',
        message: 'Please share current room availability for next weekend.',
      },
    });
    assert.equal(enqRes.status, 201);
    const adminEnqNotif = await Notification.findOne({
      recipient: adminUser._id,
      type: 'STAY_ENQUIRY',
      relatedResort: listedStay._id,
    }).lean();
    assert.ok(adminEnqNotif);

    // 5. Owner claims listed stay -> Admin approves -> becomes partnered & bookable
    const claimRes = await request(`/api/resorts/${listedStay._id}/claim`, {
      method: 'POST',
      token: ownerToken,
      body: { notes: 'Registered owner verification' },
    });
    assert.equal(claimRes.status, 200);

    // Customer cannot approve claim (403)
    const custClaimApprove = await request(`/api/resorts/${listedStay._id}/claim-approval`, {
      method: 'PATCH',
      token: custToken,
      body: { status: 'approved' },
    });
    assert.equal(custClaimApprove.status, 403);

    const approveClaimRes = await request(`/api/resorts/${listedStay._id}/claim-approval`, {
      method: 'PATCH',
      token: adminToken,
      body: { status: 'approved' },
    });
    assert.equal(approveClaimRes.status, 200);
    assert.equal(approveClaimRes.body.resort.listingStatus, 'partnered');
    assert.equal(approveClaimRes.body.resort.bookable, true);
    assert.equal(String(approveClaimRes.body.resort.owner), String(ownerUser._id));

    // 6. Or Admin verifies price & room by hand on another listed stay -> becomes bookable
    const listedStay2 = await Resort.create({
      name: 'Hampi Guesthouse OSM',
      slug: 'hampi-guesthouse-osm-test',
      district: 'Vijayanagara',
      region: 'North Karnataka',
      latitude: 15.335,
      longitude: 76.46,
      propertyType: 'Guest House',
      stayGroup: 'Homestays',
      listingStatus: 'listed',
      isSampleListing: false,
      bookable: false,
      source: 'OpenStreetMap',
      sourceId: 'node/999000222',
      approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
      isActive: true,
    });
    const verifyRes = await request(`/api/resorts/${listedStay2._id}/verify-listing`, {
      method: 'POST',
      token: adminToken,
      body: {
        roomName: 'Garden Deluxe',
        pricePerNight: 2400,
        totalUnits: 2,
        maxGuests: 2,
        priceSourceUrl: 'https://example.com/rates',
      },
    });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.body.resort.listingStatus, 'partnered');
    assert.equal(verifyRes.body.resort.bookable, true);
    assert.equal(verifyRes.body.resort.startingPricePerNight, 2400);
  });

  it('15. Stage 3 & 4: Hides archived sample stays from destinations/analytics while keeping bookings, widens nearby radius 5->10->15->25 km, and supports admin toggle-active & verify', async () => {
    const loginAdmin = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'listing.admin@example.com', password: 'ListAdmin#2026!' },
    });
    assert.equal(loginAdmin.status, 200);
    const adminToken = loginAdmin.body.token;

    const archivedSample = await Resort.findOne({ slug: 'old-sample-resort-preserved-test' });
    assert.ok(archivedSample, 'Archived sample stay from test 14 should exist');
    const custUser = await User.findOne({ email: 'enq.traveler@example.com' });
    const ownerUser = await User.findOne({ email: 'claim.owner@example.com' });

    const sampleRoom = await Room.create({
      resort: archivedSample._id,
      name: 'Preserved Heritage Suite',
      maxGuests: 2,
      pricePerNight: 4200,
      totalUnits: 2,
      isActive: true,
    });

    const linkedBooking = await Booking.create({
      bookingCode: `KY-SAMP-${Date.now().toString(36).slice(-4).toUpperCase()}`,
      customer: custUser._id,
      resort: archivedSample._id,
      room: sampleRoom._id,
      owner: ownerUser._id,
      guestDetails: { name: custUser.name, email: custUser.email, phone: custUser.phone },
      checkInDate: new Date(Date.now() + 45 * 86400000),
      checkOutDate: new Date(Date.now() + 46 * 86400000),
      nights: 1,
      roomsBooked: 1,
      guestsCount: 2,
      priceBreakdown: {
        pricePerNight: 4200,
        roomSubtotal: 4200,
        taxPercent: 12,
        taxes: 504,
        totalAmount: 4704,
        commissionPercent: 12,
        platformCommission: 504,
        ownerPayout: 3696,
      },
      paymentMethod: 'upi',
      status: 'confirmed',
    });

    // Existing booking still resolves its linked hidden sample stay
    const bookingFetch = await Booking.findById(linkedBooking._id).populate('resort', 'name isSampleListing isActive');
    assert.equal(String(bookingFetch.resort._id), String(archivedSample._id));
    assert.equal(bookingFetch.resort.isActive, false);

    // 1. Admin analytics excludes hidden sample stays from default counts/popularResorts
    const analyticsRes = await request('/api/admin/analytics', { token: adminToken });
    assert.equal(analyticsRes.status, 200);
    assert.ok(
      !analyticsRes.body.popularResorts.some((r) => String(r._id) === String(archivedSample._id)),
      'Hidden sample stay must not appear in admin analytics popularResorts'
    );

    // 2. Destination near 15.92, 75.68 (Bagalkot district) excludes archivedSample and stops at 5 km when >= 3 stays exist within 5 km
    const destWithThree = await Destination.create({
      name: 'Badami Test Spot',
      name_kn: 'ಬಾದಾಮಿ',
      slug: 'badami-test-spot',
      district: 'Bagalkot',
      region: 'North Karnataka',
      latitude: 15.918,
      longitude: 75.676,
      category: 'Heritage',
      best_season: 'Winter',
      budget_level: 'mid-range',
      short_description: 'Test heritage destination in Bagalkot.',
      image: '/images/hero/badami.jpg',
    });

    // Ensure >= 3 active stays within 5 km of 15.918, 75.676 (~0-3 km away) + 1 stay ~8 km away (~0.072 deg lat)
    await Resort.create([
      {
        name: 'Near Stay One',
        slug: 'near-stay-one-test',
        district: 'Bagalkot',
        region: 'North Karnataka',
        latitude: 15.920,
        longitude: 75.677,
        propertyType: 'Hotel',
        stayGroup: 'Hotels',
        listingStatus: 'listed',
        isSampleListing: false,
        bookable: false,
        source: 'OpenStreetMap',
        sourceId: 'node/999000301',
        approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
        isActive: true,
      },
      {
        name: 'Near Stay Two',
        slug: 'near-stay-two-test',
        district: 'Bagalkot',
        region: 'North Karnataka',
        latitude: 15.930,
        longitude: 75.680,
        propertyType: 'Hotel',
        stayGroup: 'Hotels',
        listingStatus: 'listed',
        isSampleListing: false,
        bookable: false,
        source: 'OpenStreetMap',
        sourceId: 'node/999000302',
        approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
        isActive: true,
      },
      {
        name: 'Stay At 8 Km Test',
        slug: 'stay-at-8km-test',
        district: 'Bagalkot',
        region: 'North Karnataka',
        latitude: 15.990, // ~8.0 km north
        longitude: 75.676,
        propertyType: 'Hotel',
        stayGroup: 'Hotels',
        listingStatus: 'listed',
        isSampleListing: false,
        bookable: false,
        source: 'OpenStreetMap',
        sourceId: 'node/999000303',
        approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
        isActive: true,
      },
    ]);

    const destRes1 = await request(`/api/destinations/${destWithThree.slug}`);
    assert.equal(destRes1.status, 200);
    assert.equal(destRes1.body.staySearchMeta.effectiveRadiusKm, 5);
    assert.equal(destRes1.body.staySearchMeta.beyond25Fallback, false);
    assert.ok(destRes1.body.nearbyResorts.length >= 3);
    assert.ok(
      !destRes1.body.nearbyResorts.some((r) => String(r._id) === String(archivedSample._id)),
      'Hidden sample stay must not appear on destination page'
    );
    assert.ok(
      !destRes1.body.nearbyResorts.some((r) => r.slug === 'stay-at-8km-test'),
      '8 km stay should not be included when >= 3 stays exist within 5 km'
    );

    // 3. Widening test (5->10->15->25 km) + >15 km nearbyLabel + >25 km exclusion + >25 km empty fallback
    const destSparse = await Destination.create({
      name: 'Sparse Spot Test',
      name_kn: 'ಸ್ಪಾರ್ಸ್',
      slug: 'sparse-spot-test',
      district: 'Chitradurga',
      region: 'North Karnataka',
      latitude: 14.225,
      longitude: 76.400,
      category: 'Offbeat',
      best_season: 'All Year',
      budget_level: 'budget',
      short_description: 'Test sparse destination.',
      image: '/images/hero/hampi.jpg',
    });

    const stayAt18Km = await Resort.create({
      name: 'Sparse 18km Inn',
      slug: 'sparse-18km-inn-test',
      district: 'Chitradurga',
      region: 'North Karnataka',
      latitude: 14.387, // ~18 km north of 14.225
      longitude: 76.400,
      propertyType: 'Guest House',
      stayGroup: 'Homestays',
      listingStatus: 'listed',
      isSampleListing: false,
      bookable: false,
      source: 'OpenStreetMap',
      sourceId: 'node/999000401',
      approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
      isActive: true,
    });
    await Resort.create({
      name: 'Far 35km Stay',
      slug: 'far-35km-stay-test',
      district: 'Chitradurga',
      region: 'North Karnataka',
      latitude: 14.540, // ~35 km north of 14.225
      longitude: 76.400,
      propertyType: 'Hotel',
      stayGroup: 'Hotels',
      listingStatus: 'listed',
      isSampleListing: false,
      bookable: false,
      source: 'OpenStreetMap',
      sourceId: 'node/999000402',
      approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
      isActive: true,
    });

    const sparseRes = await request(`/api/destinations/${destSparse.slug}`);
    assert.equal(sparseRes.status, 200);
    assert.equal(sparseRes.body.staySearchMeta.effectiveRadiusKm, 25);
    assert.equal(sparseRes.body.staySearchMeta.beyond25Fallback, false);
    assert.equal(sparseRes.body.nearbyResorts.length, 1);
    assert.equal(sparseRes.body.nearbyResorts[0].slug, 'sparse-18km-inn-test');
    assert.equal(sparseRes.body.nearbyResorts[0].isNearbyWidened, true);
    assert.ok(sparseRes.body.nearbyResorts[0].nearbyLabel.startsWith('Stays nearby ('));

    // 4. Admin markResortVerified & toggleResortActive -> hides 18km stay, triggering beyond25Fallback on sparse spot
    const adminVerifyRes = await request(`/api/admin/resorts/${stayAt18Km._id}/verify`, {
      method: 'PATCH',
      token: adminToken,
      body: { verifiedUrl: 'https://sparse-inn.example.com' },
    });
    assert.equal(adminVerifyRes.status, 200);
    assert.equal(adminVerifyRes.body.resort.verifiedByAdmin, true);
    assert.equal(adminVerifyRes.body.resort.verifiedUrl, 'https://sparse-inn.example.com');

    const hideRes = await request(`/api/admin/resorts/${stayAt18Km._id}/toggle-active`, {
      method: 'PATCH',
      token: adminToken,
    });
    assert.equal(hideRes.status, 200);
    assert.equal(hideRes.body.resort.isActive, false);

    // Public list excludes hidden stay, and sparse destination never falls back to > 25 km stays
    const hiddenCheck = await request('/api/resorts?q=Sparse%2018km');
    assert.equal(hiddenCheck.body.resorts.length, 0);

    const sparseFallbackRes = await request(`/api/destinations/${destSparse.slug}`);
    assert.equal(sparseFallbackRes.status, 200);
    assert.equal(sparseFallbackRes.body.staySearchMeta.beyond25Fallback, false);
    assert.equal(sparseFallbackRes.body.staySearchMeta.noNearbyWithin25, true);
    assert.equal(sparseFallbackRes.body.nearbyResorts.length, 0);
    assert.ok(!sparseFallbackRes.body.nearbyResorts.some((r) => r.slug === 'far-35km-stay-test'));

    // Unhide restores it
    const unhideRes = await request(`/api/admin/resorts/${stayAt18Km._id}/toggle-active`, {
      method: 'PATCH',
      token: adminToken,
    });
    assert.equal(unhideRes.status, 200);
    assert.equal(unhideRes.body.resort.isActive, true);
  });

  it('16. Strictly enforces 5/10/15/25 km distance filters, type combinations, owner & OSM stays, destination reference coords, and invalid-coordinate exclusion', async () => {
    // Direct unit checks for invalid/missing coordinate validation
    assert.equal(hasValidCoordinates(17.5, 77.0), true);
    assert.equal(hasValidCoordinates(0, 0), false);
    assert.equal(hasValidCoordinates(NaN, 77.0), false);
    assert.equal(hasValidCoordinates(91, 77.0), false);
    assert.equal(hasValidCoordinates(17.5, 181), false);
    assert.equal(hasValidCoordinates(null, 77.0), false);
    assert.equal(hasValidCoordinates('17.5', 77.0), false);
    assert.equal(haversineDistanceKm(17.5, 77.0, NaN, 77.0), Infinity);

    const ownerUser = await User.findOne({ email: 'claim.owner@example.com' });
    assert.ok(ownerUser);

    const anchorDest = await Destination.create({
      name: 'Filter Anchor Test',
      name_kn: 'ಫಿಲ್ಟರ್ ಪರೀಕ್ಷೆ',
      slug: 'filter-anchor-test',
      district: 'Bidar',
      region: 'North Karnataka',
      latitude: 17.5,
      longitude: 77.0,
      category: 'Heritage',
      best_season: 'Winter',
      budget_level: 'mid-range',
      short_description: 'Isolated destination anchor for distance filtering tests.',
      image: '/images/hero/badami.jpg',
    });

    // Clear all stays within 100 km of (17.5, 77.0)? Bidar/Kalaburagi wasn't used in earlier tests,
    // and just in case, verify stays across 3 km, 7.8 km, 12.2 km, 21.1 km, and 44.5 km.
    const stay3KmOsmHotel = await Resort.create({
      name: '3km Hotel OSM',
      slug: 'stay-3km-hotel-osm-test',
      district: 'Bidar',
      region: 'North Karnataka',
      latitude: 17.527, // ~3.0 km
      longitude: 77.0,
      propertyType: 'Hotel',
      stayGroup: 'Hotels',
      listingStatus: 'listed',
      isSampleListing: false,
      bookable: false,
      source: 'OpenStreetMap',
      sourceId: 'node/999000501',
      approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
      isActive: true,
    });

    // Owner stay with propertyType='Eco Lodge' and omitted stayGroup -> infers 'Resorts'
    const stay78KmOwnerResort = await Resort.create({
      owner: ownerUser._id,
      name: '7.8km Eco Resort Owner',
      slug: 'stay-78km-eco-resort-owner-test',
      district: 'Bidar',
      region: 'North Karnataka',
      latitude: 17.57, // ~7.8 km
      longitude: 77.0,
      propertyType: 'Eco Lodge',
      listingStatus: 'partnered',
      isSampleListing: false,
      bookable: true,
      approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
      isActive: true,
    });
    assert.equal(stay78KmOwnerResort.stayGroup, 'Resorts');

    const stay122KmOsmHomestay = await Resort.create({
      name: '12.2km Homestay OSM',
      slug: 'stay-122km-homestay-osm-test',
      district: 'Bidar',
      region: 'North Karnataka',
      latitude: 17.61, // ~12.2 km
      longitude: 77.0,
      propertyType: 'Guest House',
      stayGroup: 'Homestays',
      listingStatus: 'listed',
      isSampleListing: false,
      bookable: false,
      source: 'OpenStreetMap',
      sourceId: 'node/999000503',
      approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
      isActive: true,
    });

    const stay211KmOwnerBudget = await Resort.create({
      owner: ownerUser._id,
      name: '21.1km Budget Camp Owner',
      slug: 'stay-211km-budget-owner-test',
      district: 'Bidar',
      region: 'North Karnataka',
      latitude: 17.69, // ~21.1 km
      longitude: 77.0,
      propertyType: 'Budget Stay',
      stayGroup: 'Budget stays',
      listingStatus: 'partnered',
      isSampleListing: false,
      bookable: true,
      approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
      isActive: true,
    });

    await Resort.create({
      name: '44.5km Far Stay',
      slug: 'stay-445km-far-test',
      district: 'Bidar',
      region: 'North Karnataka',
      latitude: 17.9, // ~44.5 km
      longitude: 77.0,
      propertyType: 'Resort',
      stayGroup: 'Resorts',
      listingStatus: 'listed',
      isSampleListing: false,
      bookable: false,
      source: 'OpenStreetMap',
      sourceId: 'node/999000505',
      approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
      isActive: true,
    });

    // Missing / invalid coordinate stays (0,0; NaN; out-of-range)
    await Resort.collection.insertMany([
      {
        name: 'Zero Island Invalid Stay',
        slug: 'zero-island-invalid-test',
        district: 'Bidar',
        region: 'North Karnataka',
        latitude: 0,
        longitude: 0,
        propertyType: 'Hotel',
        stayGroup: 'Hotels',
        listingStatus: 'listed',
        approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
        isActive: true,
      },
      {
        name: 'NaN Lat Invalid Stay',
        slug: 'nan-lat-invalid-test',
        district: 'Bidar',
        region: 'North Karnataka',
        latitude: NaN,
        longitude: 77.0,
        propertyType: 'Resort',
        stayGroup: 'Resorts',
        listingStatus: 'listed',
        approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
        isActive: true,
      },
      {
        name: 'Out Of Bounds Invalid Stay',
        slug: 'out-of-bounds-invalid-test',
        district: 'Bidar',
        region: 'North Karnataka',
        latitude: 120,
        longitude: 77.0,
        propertyType: 'Hotel',
        stayGroup: 'Hotels',
        listingStatus: 'listed',
        approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
        isActive: true,
      },
    ]);

    const badQuery = await request(`/api/destinations/${anchorDest.slug}?maxDistance=-5`);
    assert.equal(badQuery.status, 400);

    // 1. 5 km filter: only 3km Hotel OSM
    const res5 = await request(`/api/destinations/${anchorDest.slug}?maxDistance=5`);
    assert.equal(res5.status, 200);
    assert.equal(res5.body.staySearchMeta.beyond25Fallback, false);
    assert.equal(res5.body.staySearchMeta.effectiveRadiusKm, 5);
    assert.deepEqual(
      res5.body.nearbyResorts.map((r) => r.slug),
      [stay3KmOsmHotel.slug]
    );
    const expected3Km = haversineDistanceKm(17.5, 77.0, 17.527, 77.0);
    assert.equal(res5.body.nearbyResorts[0].distanceKm, expected3Km);
    assert.equal(res5.body.nearbyResorts[0].distancePlaceName, anchorDest.name);
    assert.equal(res5.body.nearbyResorts[0].nearbyLabel, `${expected3Km} km from ${anchorDest.name}`);

    // 2. 10 km filter: 3km + 7.8km
    const res10 = await request(`/api/destinations/${anchorDest.slug}?maxDistance=10`);
    assert.equal(res10.status, 200);
    assert.deepEqual(
      res10.body.nearbyResorts.map((r) => r.slug),
      [stay3KmOsmHotel.slug, stay78KmOwnerResort.slug]
    );

    // 3. 15 km filter: 3km + 7.8km + 12.2km (excludes 21.1km, 44.5km, and all invalid coords)
    const res15 = await request(`/api/destinations/${anchorDest.slug}?maxDistance=15`);
    assert.equal(res15.status, 200);
    assert.deepEqual(
      res15.body.nearbyResorts.map((r) => r.slug),
      [stay3KmOsmHotel.slug, stay78KmOwnerResort.slug, stay122KmOsmHomestay.slug]
    );
    assert.ok(res15.body.nearbyResorts.every((r) => typeof r.distanceKm === 'number' && r.distanceKm <= 15));

    // 4. 25 km filter: includes all 4 up to 21.1km (labeled 'Stays nearby'), excludes 44.5km and invalid coords
    const res25 = await request(`/api/destinations/${anchorDest.slug}?maxDistance=25`);
    assert.equal(res25.status, 200);
    assert.deepEqual(
      res25.body.nearbyResorts.map((r) => r.slug),
      [
        stay3KmOsmHotel.slug,
        stay78KmOwnerResort.slug,
        stay122KmOsmHomestay.slug,
        stay211KmOwnerBudget.slug,
      ]
    );
    const budgetCard25 = res25.body.nearbyResorts.find((r) => r.slug === stay211KmOwnerBudget.slug);
    assert.equal(budgetCard25.isNearbyWidened, true);
    assert.equal(budgetCard25.nearbyLabel, `Stays nearby (${budgetCard25.distanceKm} km away)`);

    // 5. Type + distance combinations
    const [onlyHotels15, onlyResorts5, onlyResorts10, onlyHomestays15, onlyBudget15, onlyBudget25] =
      await Promise.all([
        request(`/api/destinations/${anchorDest.slug}?maxDistance=15&stayGroup=Hotels`),
        request(`/api/destinations/${anchorDest.slug}?maxDistance=5&stayGroup=Resorts`),
        request(`/api/destinations/${anchorDest.slug}?maxDistance=10&stayGroup=Resorts`),
        request(`/api/destinations/${anchorDest.slug}?maxDistance=15&stayGroup=Homestays`),
        request(`/api/destinations/${anchorDest.slug}?maxDistance=15&stayGroup=${encodeURIComponent('Budget stays')}`),
        request(`/api/destinations/${anchorDest.slug}?maxDistance=25&stayGroup=${encodeURIComponent('Budget stays')}`),
      ]);
    assert.deepEqual(onlyHotels15.body.nearbyResorts.map((r) => r.slug), [stay3KmOsmHotel.slug]);
    assert.deepEqual(onlyResorts5.body.nearbyResorts.map((r) => r.slug), []);
    assert.deepEqual(onlyResorts10.body.nearbyResorts.map((r) => r.slug), [stay78KmOwnerResort.slug]);
    assert.deepEqual(onlyHomestays15.body.nearbyResorts.map((r) => r.slug), [stay122KmOsmHomestay.slug]);
    assert.deepEqual(onlyBudget15.body.nearbyResorts.map((r) => r.slug), []);
    assert.deepEqual(onlyBudget25.body.nearbyResorts.map((r) => r.slug), [stay211KmOwnerBudget.slug]);

    // 6. Remote destination where nearest valid stay is >25km returns empty results (never unrelated >25km fallback)
    const remoteDest = await Destination.create({
      name: 'Remote Fallback Anchor',
      name_kn: 'ದೂರ ಪರೀಕ್ಷೆ',
      slug: 'remote-fallback-anchor-test',
      district: 'Bidar',
      region: 'North Karnataka',
      latitude: 18.2,
      longitude: 77.0,
      category: 'Offbeat',
      best_season: 'All Year',
      budget_level: 'budget',
      short_description: 'Destination with zero stays within 25 km.',
      image: '/images/hero/hampi.jpg',
    });
    const remoteDefault = await request(`/api/destinations/${remoteDest.slug}`);
    assert.equal(remoteDefault.status, 200);
    assert.equal(remoteDefault.body.staySearchMeta.beyond25Fallback, false);
    assert.equal(remoteDefault.body.staySearchMeta.noNearbyWithin25, true);
    assert.equal(remoteDefault.body.nearbyResorts.length, 0);

    const remoteStrict15 = await request(`/api/destinations/${remoteDest.slug}?maxDistance=15`);
    assert.equal(remoteStrict15.status, 200);
    assert.equal(remoteStrict15.body.staySearchMeta.beyond25Fallback, false);
    assert.equal(remoteStrict15.body.nearbyResorts.length, 0);

    // 7. Smart search also excludes invalid coordinates & honors explicit 15 km radius
    const search15 = await request('/api/search?q=Filter%20Anchor%20Test&distance=15');
    assert.equal(search15.status, 200);
    const searchSlugs = search15.body.resorts.map((r) => r.slug);
    assert.ok(searchSlugs.includes(stay3KmOsmHotel.slug));
    assert.ok(searchSlugs.includes(stay78KmOwnerResort.slug));
    assert.ok(searchSlugs.includes(stay122KmOsmHomestay.slug));
    assert.ok(!searchSlugs.includes(stay211KmOwnerBudget.slug));
    assert.ok(!searchSlugs.includes('stay-445km-far-test'));
    assert.ok(!searchSlugs.includes('zero-island-invalid-test'));
    assert.ok(!searchSlugs.includes('nan-lat-invalid-test'));
    assert.ok(!searchSlugs.includes('out-of-bounds-invalid-test'));
  });

  it('17. Destination-specific OSM Overpass discovery, caching, deduplication, empty unknown search, and Agumbe sample exclusion across Hampi, Coorg, Gokarna & Mysuru', async () => {
    osmDiscoveryService.clearOsmDiscoveryCache();

    // Seed synthetic active sample stay ("Agumbe Rainforest") to prove it NEVER leaks into Hampi/Coorg/Gokarna/Mysuru or public endpoints
    await Resort.create({
      name: 'Agumbe Rainforest Research Homestay',
      slug: 'agumbe-rainforest-sample-leak-test',
      district: 'Shivamogga',
      region: 'Malnad',
      latitude: 13.509,
      longitude: 75.094,
      propertyType: 'Homestay',
      stayGroup: 'Homestays',
      listingStatus: 'listed',
      isSampleListing: true,
      approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
      isActive: true,
    });

    const [hampi, coorg, gokarna, mysuru, agumbe] = await Destination.create([
      {
        name: 'Hampi',
        name_kn: 'ಹಂಪಿ',
        slug: 'hampi-osm-test',
        district: 'Vijayanagara',
        region: 'North Karnataka',
        latitude: 15.335,
        longitude: 76.46,
        category: 'Heritage',
        best_season: 'Winter',
        budget_level: 'mid-range',
        short_description: 'UNESCO ruins.',
        image: '/images/hero/hampi.jpg',
      },
      {
        name: 'Madikeri (Coorg)',
        name_kn: 'ಮಡಿಕೇರಿ',
        slug: 'coorg-osm-test',
        district: 'Kodagu',
        region: 'Malnad',
        latitude: 12.4244,
        longitude: 75.7382,
        category: 'Hill Stations',
        best_season: 'Winter',
        budget_level: 'mid-range',
        short_description: 'Coorg hills.',
        image: '/images/hero/coorg.jpg',
      },
      {
        name: 'Gokarna',
        name_kn: 'ಗೋಕರ್ಣ',
        slug: 'gokarna-osm-test',
        district: 'Uttara Kannada',
        region: 'Coastal',
        latitude: 14.5479,
        longitude: 74.3188,
        category: 'Beaches',
        best_season: 'Winter',
        budget_level: 'budget',
        short_description: 'Coastal sanctuary.',
        image: '/images/hero/gokarna.jpg',
      },
      {
        name: 'Mysuru',
        name_kn: 'ಮೈಸೂರು',
        slug: 'mysuru-osm-test',
        district: 'Mysuru',
        region: 'Old Mysore',
        latitude: 12.3052,
        longitude: 76.6552,
        category: 'Heritage',
        best_season: 'Winter',
        budget_level: 'mid-range',
        short_description: 'Royal heritage city.',
        image: '/images/hero/mysore-palace.jpg',
      },
      {
        name: 'Agumbe',
        name_kn: 'ಆಗುಂಬೆ',
        slug: 'agumbe-osm-test',
        district: 'Shivamogga',
        region: 'Malnad',
        latitude: 13.5087,
        longitude: 75.0956,
        category: 'Hill Stations',
        best_season: 'Monsoon',
        budget_level: 'budget',
        short_description: 'Western Ghats rainforest.',
        image: '/images/hero/jog-falls.jpg',
      },
    ]);

    // Real genuine stays near each destination (including Overpass-discovered + DB stays)
    let overpassCallCount = 0;
    const mockOverpassFetch = async (_url, opts) => {
      overpassCallCount += 1;
      const bodyStr = decodeURIComponent(String(opts?.body || ''));
      const elements = [];
      if (bodyStr.includes('15.335,76.46')) {
        elements.push(
          { type: 'node', id: 1001, lat: 15.336, lon: 76.461, tags: { name: 'Hampi Heritage Guest House OSM', tourism: 'guest_house' } },
          { type: 'node', id: 1001, lat: 15.336, lon: 76.461, tags: { name: 'Hampi Heritage Guest House OSM', tourism: 'guest_house' } }, // duplicate sourceId
          { type: 'way', id: 1002, center: { lat: 15.34, lon: 76.465 }, tags: { name: 'Vijayanagara Courtyard Hotel OSM', tourism: 'hotel', website: 'example-hampi.com' } },
          { type: 'node', id: 1003, lat: 15.342, lon: 76.467, tags: { tourism: 'hotel' } } // nameless -> dropped
        );
      } else if (bodyStr.includes('12.4244,75.7382')) {
        elements.push(
          { type: 'node', id: 2001, lat: 12.425, lon: 75.739, tags: { name: 'Madikeri Coffee Homestay OSM', tourism: 'guest_house' } },
          { type: 'node', id: 2002, lat: 12.43, lon: 75.742, tags: { name: 'Kodagu Ridge Resort OSM', tourism: 'resort' } }
        );
      } else if (bodyStr.includes('14.5479,74.3188')) {
        elements.push(
          { type: 'node', id: 3001, lat: 14.548, lon: 74.319, tags: { name: 'Kudle Sea Hostel OSM', tourism: 'hostel' } }
        );
      } else if (bodyStr.includes('12.3052,76.6552')) {
        elements.push(
          { type: 'node', id: 4001, lat: 12.306, lon: 76.656, tags: { name: 'Mysuru Palace Hotel OSM', tourism: 'hotel' } }
        );
      } else if (bodyStr.includes('13.5087,75.0956')) {
        elements.push(
          { type: 'node', id: 5001, lat: 13.509, lon: 75.096, tags: { name: 'Agumbe Village Cottage OSM', tourism: 'chalet' } }
        );
      }
      return { ok: true, status: 200, json: async () => ({ elements }) };
    };

    // 1. Test Overpass caching, deduplication, and genuine per-destination output
    const firstHampi = await osmDiscoveryService.discoverStaysForCoordinates(hampi, {
      useOverpass: true,
      useSnapshot: false,
      fetchFn: mockOverpassFetch,
    });
    assert.equal(firstHampi.overpassStatus, 'live');
    assert.equal(firstHampi.stays.length, 2); // dropped duplicate + dropped nameless
    assert.equal(overpassCallCount, 1);
    assert.equal(firstHampi.stays[1].osmUrl, 'https://www.openstreetmap.org/way/1002');
    assert.equal(firstHampi.stays[1].startingPricePerNight, null);

    // Second call for same coords uses cache (no extra HTTP Overpass call)
    const cachedHampi = await osmDiscoveryService.discoverStaysForCoordinates(hampi, {
      useOverpass: true,
      useSnapshot: false,
      fetchFn: mockOverpassFetch,
    });
    assert.equal(cachedHampi.overpassStatus, 'cached');
    assert.equal(overpassCallCount, 1);

    // Clicking cached stay slug resolves via findBySlugOrId
    const resolvedOsmDetail = await request(`/api/resorts/${firstHampi.stays[0].slug}`);
    assert.equal(resolvedOsmDetail.status, 200);
    assert.equal(resolvedOsmDetail.body.resort.source, 'OpenStreetMap');
    assert.ok(resolvedOsmDetail.body.resort.osmUrl.includes('openstreetmap.org/node/1001'));

    // 2. Discover distinct stays for Coorg, Gokarna, Mysuru, Agumbe (each uses its own coords; no Agumbe leakage!)
    const [coorgDisc, gokarnaDisc, mysuruDisc, agumbeDisc] = await Promise.all([
      osmDiscoveryService.discoverStaysForCoordinates(coorg, { useOverpass: true, useSnapshot: false, fetchFn: mockOverpassFetch }),
      osmDiscoveryService.discoverStaysForCoordinates(gokarna, { useOverpass: true, useSnapshot: false, fetchFn: mockOverpassFetch }),
      osmDiscoveryService.discoverStaysForCoordinates(mysuru, { useOverpass: true, useSnapshot: false, fetchFn: mockOverpassFetch }),
      osmDiscoveryService.discoverStaysForCoordinates(agumbe, { useOverpass: true, useSnapshot: false, fetchFn: mockOverpassFetch }),
    ]);

    assert.ok(coorgDisc.stays.some((s) => s.name === 'Madikeri Coffee Homestay OSM'));
    assert.ok(!coorgDisc.stays.some((s) => /agumbe/i.test(s.name)));
    assert.ok(gokarnaDisc.stays.some((s) => s.name === 'Kudle Sea Hostel OSM'));
    assert.ok(!gokarnaDisc.stays.some((s) => /agumbe/i.test(s.name)));
    assert.ok(mysuruDisc.stays.some((s) => s.name === 'Mysuru Palace Hotel OSM'));
    assert.ok(!mysuruDisc.stays.some((s) => /agumbe/i.test(s.name)));
    assert.ok(agumbeDisc.stays.some((s) => s.name === 'Agumbe Village Cottage OSM'));

    // 3. Seeded real DB stays near Hampi, Coorg, Gokarna, Mysuru verify endpoint + exclude active Agumbe sample listing
    await Resort.create([
      { name: 'Hampi Genuine Stay DB', slug: 'hampi-genuine-db-test', district: 'Vijayanagara', region: 'North Karnataka', latitude: 15.337, longitude: 76.462, propertyType: 'Guest House', listingStatus: 'listed', isSampleListing: false, source: 'OpenStreetMap', sourceId: 'node/88001', approvalStatus: RESORT_APPROVAL_STATUS.APPROVED, isActive: true },
      { name: 'Coorg Genuine Stay DB', slug: 'coorg-genuine-db-test', district: 'Kodagu', region: 'Malnad', latitude: 12.426, longitude: 75.739, propertyType: 'Homestay', listingStatus: 'listed', isSampleListing: false, source: 'OpenStreetMap', sourceId: 'node/88002', approvalStatus: RESORT_APPROVAL_STATUS.APPROVED, isActive: true },
      { name: 'Gokarna Genuine Stay DB', slug: 'gokarna-genuine-db-test', district: 'Uttara Kannada', region: 'Coastal', latitude: 14.549, longitude: 74.32, propertyType: 'Hostel', listingStatus: 'listed', isSampleListing: false, source: 'OpenStreetMap', sourceId: 'node/88003', approvalStatus: RESORT_APPROVAL_STATUS.APPROVED, isActive: true },
      { name: 'Mysuru Genuine Stay DB', slug: 'mysuru-genuine-db-test', district: 'Mysuru', region: 'Old Mysore', latitude: 12.307, longitude: 76.657, propertyType: 'Hotel', listingStatus: 'listed', isSampleListing: false, source: 'OpenStreetMap', sourceId: 'node/88004', approvalStatus: RESORT_APPROVAL_STATUS.APPROVED, isActive: true },
    ]);

    const [hampiApi, coorgApi, gokarnaApi, mysuruApi, unknownSearch, publicList] = await Promise.all([
      request(`/api/destinations/${hampi.slug}`),
      request(`/api/destinations/${coorg.slug}`),
      request(`/api/destinations/${gokarna.slug}`),
      request(`/api/destinations/${mysuru.slug}`),
      request('/api/search?q=NonExistentPlace999'),
      request('/api/resorts?q=Agumbe'),
    ]);

    assert.ok(hampiApi.body.nearbyResorts.some((r) => r.slug === 'hampi-genuine-db-test'));
    assert.ok(coorgApi.body.nearbyResorts.some((r) => r.slug === 'coorg-genuine-db-test'));
    assert.ok(gokarnaApi.body.nearbyResorts.some((r) => r.slug === 'gokarna-genuine-db-test'));
    assert.ok(mysuruApi.body.nearbyResorts.some((r) => r.slug === 'mysuru-genuine-db-test'));

    for (const resp of [hampiApi, coorgApi, gokarnaApi, mysuruApi]) {
      assert.ok(!resp.body.nearbyResorts.some((r) => /agumbe/i.test(r.name)));
    }

    // Unknown search query never returns unrelated Agumbe/Malnad sample stays
    assert.equal(unknownSearch.status, 200);
    assert.equal(unknownSearch.body.resorts.length, 0);

    // Public resorts directory excludes active synthetic sample listing
    assert.equal(publicList.status, 200);
    assert.equal(publicList.body.resorts.length, 0);

    // 4. Overpass unavailable/timeout fails gracefully (empty stays, never unrelated stays)
    const failingFetch = async () => {
      throw new Error('Overpass 504 timeout');
    };
    const unavailableRes = await osmDiscoveryService.discoverStaysForCoordinates(
      { latitude: 16.5, longitude: 75.5, district: 'Bagalkot', region: 'North Karnataka' },
      { useOverpass: true, useSnapshot: false, fetchFn: failingFetch, ignoreCache: true }
    );
    assert.equal(unavailableRes.overpassStatus, 'unavailable');
    assert.deepEqual(unavailableRes.stays, []);
  });

  it('18. Enforces verified-stay review rules, abusive word filter, admin hide/unhide/delete with rating recalculation, owner single reply, reporting, and enquiry workflow', async () => {
    const [loginAdmin, loginOwner, loginCust] = await Promise.all([
      request('/api/auth/login', {
        method: 'POST',
        body: { email: 'listing.admin@example.com', password: 'ListAdmin#2026!' },
      }),
      request('/api/auth/login', {
        method: 'POST',
        body: { email: 'claim.owner@example.com', password: 'ClaimOwner#2026!' },
      }),
      request('/api/auth/login', {
        method: 'POST',
        body: { email: 'enq.traveler@example.com', password: 'EnqTravel#2026!' },
      }),
    ]);
    assert.equal(loginAdmin.status, 200);
    assert.equal(loginOwner.status, 200);
    assert.equal(loginCust.status, 200);
    const adminToken = loginAdmin.body.token;
    const ownerToken = loginOwner.body.token;
    const custToken = loginCust.body.token;

    const ownerUser = await User.findOne({ email: 'claim.owner@example.com' });
    const custUser = await User.findOne({ email: 'enq.traveler@example.com' });

    // Other owner (must be blocked from replying to ownerUser's resort)
    const otherOwnerUser = await User.create({
      name: 'Other Owner Test',
      email: 'other.review.owner@example.com',
      phone: '9845099881',
      password: 'OtherOwner#2026!',
      role: ROLES.RESORT_OWNER,
      ownerProfile: { businessName: 'Other Stay', approvalStatus: OWNER_APPROVAL_STATUS.APPROVED },
    });
    const loginOtherOwner = await request('/api/auth/login', {
      method: 'POST',
      body: { email: otherOwnerUser.email, password: 'OtherOwner#2026!' },
    });
    const otherOwnerToken = loginOtherOwner.body.token;

    const dest = await Destination.create({
      name: 'Review Dest Anchor',
      name_kn: 'ವಿಮರ್ಶೆ',
      slug: 'review-dest-anchor-test',
      district: 'Kodagu',
      region: 'Malnad',
      latitude: 12.42,
      longitude: 75.74,
      category: 'Hill Stations',
      best_season: 'Winter',
      budget_level: 'mid-range',
      short_description: 'Test destination for rating recalculation.',
      image: '/images/hero/coorg.jpg',
      averageRating: 0,
      reviewCount: 0,
    });

    const resort = await Resort.create({
      owner: ownerUser._id,
      name: 'Verified Review Resort',
      slug: 'verified-review-resort-test',
      district: 'Kodagu',
      region: 'Malnad',
      latitude: 12.43,
      longitude: 75.75,
      propertyType: 'Resort',
      stayGroup: 'Resorts',
      listingStatus: 'partnered',
      bookable: true,
      approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
      isActive: true,
      startingPricePerNight: 4500,
    });

    const room = await Room.create({
      resort: resort._id,
      name: 'Misty Cottage',
      maxGuests: 2,
      pricePerNight: 4500,
      totalUnits: 3,
    });

    const makeBooking = async (status, offsetDays) =>
      Booking.create({
        bookingCode: `KY-REV-${offsetDays}-${Date.now().toString(36).slice(-3).toUpperCase()}`,
        customer: custUser._id,
        resort: resort._id,
        room: room._id,
        owner: ownerUser._id,
        guestDetails: { name: custUser.name, email: custUser.email, phone: custUser.phone },
        checkInDate: new Date(Date.now() + offsetDays * 86400000),
        checkOutDate: new Date(Date.now() + (offsetDays + 1) * 86400000),
        nights: 1,
        roomsBooked: 1,
        guestsCount: 2,
        priceBreakdown: {
          pricePerNight: 4500,
          roomSubtotal: 4500,
          taxPercent: 12,
          taxes: 540,
          totalAmount: 5040,
          commissionPercent: 12,
          platformCommission: 540,
          ownerPayout: 3960,
        },
        paymentMethod: 'upi',
        status,
      });

    const confirmedNotCompleted = await makeBooking('confirmed', 60);
    const completed1 = await makeBooking('completed', -10);
    const completed2 = await makeBooking('completed', -20);
    const completed3 = await makeBooking('completed', -30);
    const completedDest = await makeBooking('completed', -40);

    // 1. Verified-stay rule: confirmed (incomplete) booking rejected for both resort & destination reviews
    const blockedResort = await request('/api/reviews', {
      method: 'POST',
      token: custToken,
      body: {
        targetType: 'resort',
        resortId: resort._id,
        bookingId: confirmedNotCompleted._id,
        rating: 5,
        comment: 'Not checked out yet!',
      },
    });
    assert.equal(blockedResort.status, 403);

    const blockedDest = await request('/api/reviews', {
      method: 'POST',
      token: custToken,
      body: {
        targetType: 'destination',
        destinationId: dest._id,
        bookingId: confirmedNotCompleted._id,
        rating: 5,
        comment: 'Not checked out destination test!',
      },
    });
    assert.equal(blockedDest.status, 403);

    // 2. Completed bookings: 5-star + 3-star -> average 4.0 (count 2); duplicate booking review rejected (409)
    const rev1Res = await request('/api/reviews', {
      method: 'POST',
      token: custToken,
      body: {
        targetType: 'resort',
        resortId: resort._id,
        bookingId: completed1._id,
        rating: 5,
        comment: 'Peaceful coffee estate cottages and great service.',
      },
    });
    assert.equal(rev1Res.status, 201);
    assert.equal(rev1Res.body.flagged, false);
    const rev1Id = rev1Res.body.review._id;

    let resortFresh = await Resort.findById(resort._id).lean();
    assert.equal(resortFresh.averageRating, 5);
    assert.equal(resortFresh.reviewCount, 1);

    const dupBookingReview = await request('/api/reviews', {
      method: 'POST',
      token: custToken,
      body: {
        targetType: 'resort',
        resortId: resort._id,
        bookingId: completed1._id,
        rating: 4,
        comment: 'Trying to review the same booking twice.',
      },
    });
    assert.equal(dupBookingReview.status, 409);

    const rev2Res = await request('/api/reviews', {
      method: 'POST',
      token: custToken,
      body: {
        targetType: 'resort',
        resortId: resort._id,
        bookingId: completed2._id,
        rating: 3,
        comment: 'Clean property overall, breakfast arrived late.',
      },
    });
    assert.equal(rev2Res.status, 201);
    const rev2Id = rev2Res.body.review._id;

    resortFresh = await Resort.findById(resort._id).lean();
    assert.equal(resortFresh.averageRating, 4);
    assert.equal(resortFresh.reviewCount, 2);

    // Destination completed booking review recalculates destination averageRating cleanly
    const destRevRes = await request('/api/reviews', {
      method: 'POST',
      token: custToken,
      body: {
        targetType: 'destination',
        destinationId: dest._id,
        bookingId: completedDest._id,
        rating: 4,
        comment: 'Misty green valleys worth visiting.',
      },
    });
    assert.equal(destRevRes.status, 201);
    let destFresh = await Destination.findById(dest._id).lean();
    assert.equal(destFresh.averageRating, 4);
    assert.equal(destFresh.reviewCount, 1);

    // 3. Abusive word filter holds review from publishing & notifies admin
    const flaggedRes = await request('/api/reviews', {
      method: 'POST',
      token: custToken,
      body: {
        targetType: 'resort',
        resortId: resort._id,
        bookingId: completed3._id,
        rating: 1,
        comment: 'This place was total bullshit and a scam.',
      },
    });
    assert.equal(flaggedRes.status, 201);
    assert.equal(flaggedRes.body.flagged, true);
    assert.equal(flaggedRes.body.review.isApproved, false);
    assert.equal(flaggedRes.body.review.moderationStatus, 'flagged');
    assert.ok(flaggedRes.body.review.flaggedWords.includes('bullshit'));
    // Unapproved flagged review must NOT alter rating
    resortFresh = await Resort.findById(resort._id).lean();
    assert.equal(resortFresh.averageRating, 4);
    assert.equal(resortFresh.reviewCount, 2);

    // 4. Owner posts one public reply; second reply blocked (409); other owner & hide blocked (403)
    const otherOwnerReply = await request(`/api/reviews/${rev1Id}/reply`, {
      method: 'POST',
      token: otherOwnerToken,
      body: { text: 'Wrong owner trying to reply.' },
    });
    assert.equal(otherOwnerReply.status, 403);

    const ownerReply1 = await request(`/api/reviews/${rev1Id}/reply`, {
      method: 'POST',
      token: ownerToken,
      body: { text: 'Thank you for staying with us!' },
    });
    assert.equal(ownerReply1.status, 200);
    assert.equal(ownerReply1.body.review.ownerReply.text, 'Thank you for staying with us!');

    const ownerReplyDup = await request(`/api/reviews/${rev1Id}/reply`, {
      method: 'POST',
      token: ownerToken,
      body: { text: 'Second reply should fail.' },
    });
    assert.equal(ownerReplyDup.status, 409);

    const ownerHideAttempt = await request(`/api/admin/reviews/${rev2Id}/hide`, {
      method: 'PATCH',
      token: ownerToken,
    });
    assert.equal(ownerHideAttempt.status, 403);

    // Owner reports rev2 -> creates admin REVIEW_REPORTED alert
    const reportRes = await request(`/api/reviews/${rev2Id}/report`, {
      method: 'POST',
      token: ownerToken,
      body: { reason: 'Guest complaint is factually inaccurate.' },
    });
    assert.equal(reportRes.status, 200);
    assert.equal(reportRes.body.review.reports.length, 1);

    // 5. Admin Hide -> rating becomes 5.0 (count 1); Unhide -> returns to 4.0 (count 2); Delete with reason -> 5.0 (count 1)
    const hideRes = await request(`/api/admin/reviews/${rev2Id}/hide`, {
      method: 'PATCH',
      token: adminToken,
      body: { reason: 'Under review' },
    });
    assert.equal(hideRes.status, 200);
    assert.equal(hideRes.body.review.moderationStatus, 'hidden');
    assert.equal(hideRes.body.review.isApproved, false);

    resortFresh = await Resort.findById(resort._id).lean();
    assert.equal(resortFresh.averageRating, 5);
    assert.equal(resortFresh.reviewCount, 1);

    const unhideRes = await request(`/api/admin/reviews/${rev2Id}/unhide`, {
      method: 'PATCH',
      token: adminToken,
    });
    assert.equal(unhideRes.status, 200);
    assert.equal(unhideRes.body.review.moderationStatus, 'published');
    assert.equal(unhideRes.body.review.isApproved, true);

    resortFresh = await Resort.findById(resort._id).lean();
    assert.equal(resortFresh.averageRating, 4);
    assert.equal(resortFresh.reviewCount, 2);

    const delRes = await request(`/api/admin/reviews/${rev2Id}`, {
      method: 'DELETE',
      token: adminToken,
      body: { reason: 'Policy cleanup after investigation' },
    });
    assert.equal(delRes.status, 200);

    resortFresh = await Resort.findById(resort._id).lean();
    assert.equal(resortFresh.averageRating, 5);
    assert.equal(resortFresh.reviewCount, 1);

    const deletedAlert = await Notification.findOne({
      recipient: custUser._id,
      type: 'REVIEW_REMOVED',
    }).lean();
    assert.ok(deletedAlert);
    assert.ok(deletedAlert.message.includes('Policy cleanup after investigation'));

    // Also verify admin destination review hide/delete updates Destination averageRating
    const hideDestRev = await request(`/api/admin/reviews/${destRevRes.body.review._id}/hide`, {
      method: 'PATCH',
      token: adminToken,
    });
    assert.equal(hideDestRev.status, 200);
    destFresh = await Destination.findById(dest._id).lean();
    assert.equal(destFresh.averageRating, 0);
    assert.equal(destFresh.reviewCount, 0);

    // 6. Contact Enquiry creates admin bell alert + customer confirmation + replied/resolved status updates
    const enqRes = await request('/api/content/enquiries', {
      method: 'POST',
      body: {
        name: custUser.name,
        email: custUser.email,
        phone: '9845012703',
        subject: 'Coorg trip planning',
        message: 'Looking for family cottages next month.',
      },
    });
    assert.equal(enqRes.status, 201);
    assert.equal(enqRes.body.enquiry.status, 'new');

    const [adminEnqNotif, custConfirmNotif] = await Promise.all([
      Notification.findOne({ type: 'NEW_ENQUIRY', 'metadata.enquiryId': String(enqRes.body.enquiry._id) }).lean(),
      Notification.findOne({ recipient: custUser._id, type: 'ENQUIRY_RECEIVED' }).lean(),
    ]);
    assert.ok(adminEnqNotif, 'Admin bell notification expected for general contact enquiry');
    assert.ok(custConfirmNotif, 'Customer confirmation notification expected');

    const adminEnqs = await request('/api/admin/enquiries?status=new', { token: adminToken });
    assert.equal(adminEnqs.status, 200);
    assert.ok(adminEnqs.body.counts.new >= 1);

    const markReplied = await request(`/api/admin/enquiries/${enqRes.body.enquiry._id}/status`, {
      method: 'PATCH',
      token: adminToken,
      body: { status: 'replied' },
    });
    assert.equal(markReplied.status, 200);
    assert.equal(markReplied.body.enquiry.status, 'replied');

    const markResolved = await request(`/api/admin/enquiries/${enqRes.body.enquiry._id}/status`, {
      method: 'PATCH',
      token: adminToken,
      body: { status: 'resolved' },
    });
    assert.equal(markResolved.status, 200);
    assert.equal(markResolved.body.enquiry.status, 'resolved');
  });

  it('19. Admin Make bookable enforces RBAC + source note, links to owner, and demo sample restoration preserves rooms, bookings & closest-first sorting', async () => {
    const [adminUser, ownerUser, custUser] = await Promise.all([
      User.create({
        name: 'Demo Bookable Admin',
        email: 'makebookable.admin@example.com',
        phone: '9845012901',
        password: 'AdminPass#2026!',
        role: ROLES.ADMIN,
      }),
      User.create({
        name: 'Demo Bookable Owner',
        email: 'makebookable.owner@example.com',
        phone: '9845012902',
        password: 'OwnerPass#2026!',
        role: ROLES.RESORT_OWNER,
        ownerProfile: {
          businessName: 'Karnataka Stays Owner',
          approvalStatus: OWNER_APPROVAL_STATUS.APPROVED,
        },
      }),
      User.create({
        name: 'Demo Bookable Customer',
        email: 'makebookable.cust@example.com',
        phone: '9845012903',
        password: 'CustPass#2026!',
        role: ROLES.CUSTOMER,
      }),
    ]);

    const [loginAdmin, loginOwner, loginCust] = await Promise.all([
      request('/api/auth/login', { method: 'POST', body: { email: adminUser.email, password: 'AdminPass#2026!' } }),
      request('/api/auth/login', { method: 'POST', body: { email: ownerUser.email, password: 'OwnerPass#2026!' } }),
      request('/api/auth/login', { method: 'POST', body: { email: custUser.email, password: 'CustPass#2026!' } }),
    ]);
    const adminToken = loginAdmin.body.token;
    const ownerToken = loginOwner.body.token;
    const custToken = loginCust.body.token;

    // 1. Public OSM listed stay
    const osmStay = await Resort.create({
      name: 'Riverside Lodge OSM',
      slug: 'riverside-lodge-osm-19',
      district: 'Vijayanagara',
      region: 'North Karnataka',
      latitude: 15.336,
      longitude: 76.462,
      propertyType: 'Guest House',
      stayGroup: 'Homestays',
      listingStatus: 'listed',
      bookable: false,
      isSampleListing: false,
      source: 'OpenStreetMap',
      sourceId: 'node/99919001',
      approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
      isActive: true,
    });

    // Owner or Customer cannot call Make bookable (403)
    const ownerTry = await request(`/api/resorts/${osmStay._id}/verify-listing`, {
      method: 'POST',
      token: ownerToken,
      body: { roomName: 'River Room', pricePerNight: 2200, sourceNote: 'https://riverside.example.com' },
    });
    assert.equal(ownerTry.status, 403);

    const custTry = await request(`/api/resorts/${osmStay._id}/verify-listing`, {
      method: 'POST',
      token: custToken,
      body: { roomName: 'River Room', pricePerNight: 2200, sourceNote: 'https://riverside.example.com' },
    });
    assert.equal(custTry.status, 403);

    // Admin must provide a sourceNote explaining where price came from (400 if empty)
    const missingSourceTry = await request(`/api/resorts/${osmStay._id}/verify-listing`, {
      method: 'POST',
      token: adminToken,
      body: { roomName: 'River Room', pricePerNight: 2200 },
    });
    assert.equal(missingSourceTry.status, 400);

    // Admin "Make bookable" succeeds -> links to resort_owner account, creates Room, sets bookable true, keeps OpenStreetMap source + priceSourceNote
    const verifyRes = await request(`/api/resorts/${osmStay._id}/verify-listing`, {
      method: 'POST',
      token: adminToken,
      body: {
        roomName: 'Tungabhadra River Deluxe',
        pricePerNight: 2600,
        sourceNote: 'Official tariff page on property website',
      },
    });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.body.resort.bookable, true);
    assert.equal(verifyRes.body.resort.listingStatus, 'partnered');
    assert.equal(verifyRes.body.resort.source, 'OpenStreetMap');
    assert.equal(verifyRes.body.resort.priceSourceNote, 'Official tariff page on property website');
    assert.equal(verifyRes.body.room.name, 'Tungabhadra River Deluxe');
    assert.equal(verifyRes.body.room.pricePerNight, 2600);
    const linkedOwner = await User.findById(verifyRes.body.resort.owner).lean();
    assert.equal(linkedOwner.role, ROLES.RESORT_OWNER);

    // 2. Restore archived sample stays: create 1 archived demo-eligible stay (with an existing room & past booking) + 1 non-demo archived sample
    const hampiDest = await Destination.create({
      name: 'Hampi Test Cluster',
      name_kn: 'ಹಂಪಿ ಟೆಸ್ಟ್',
      slug: 'hampi-demo-cluster-test',
      district: 'Vijayanagara',
      region: 'North Karnataka',
      latitude: 15.335,
      longitude: 76.46,
      location: { type: 'Point', coordinates: [76.46, 15.335] },
      category: 'Heritage',
      best_season: 'Winter',
      budget_level: 'mid-range',
      short_description: 'UNESCO heritage stone ruins test cluster.',
      image: '/images/destinations/hampi.jpg',
    });

    const firstDemo = DEMO_RESTORE_CONFIG[0];
    const archivedDemoStay = await Resort.create({
      name: 'Old NonGeneric Business Name',
      slug: firstDemo.slug,
      destination: hampiDest._id,
      district: 'Vijayanagara',
      region: 'North Karnataka',
      latitude: 15.3189, // ~1.9 km from Hampi center
      longitude: 76.4721,
      propertyType: 'Heritage Resort',
      stayGroup: 'Resorts',
      isSampleListing: true,
      sampleLabel: 'Archived sample listing',
      listingStatus: 'listed',
      bookable: false,
      isActive: false,
      approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
    });
    const existingDemoRoom = await Room.create({
      resort: archivedDemoStay._id,
      name: 'Preserved Courtyard Room',
      pricePerNight: 4500,
      totalUnits: 3,
      maxGuests: 2,
      isActive: true,
    });
    const pastBooking = await Booking.create({
      bookingCode: `KY-DEMO-${Date.now().toString(36).slice(-4).toUpperCase()}`,
      customer: custUser._id,
      resort: archivedDemoStay._id,
      room: existingDemoRoom._id,
      owner: ownerUser._id,
      guestDetails: { name: custUser.name, email: custUser.email, phone: custUser.phone },
      checkInDate: new Date(Date.now() + 60 * 86400000),
      checkOutDate: new Date(Date.now() + 62 * 86400000),
      nights: 2,
      roomsBooked: 1,
      guestsCount: 2,
      priceBreakdown: {
        pricePerNight: 4500,
        roomSubtotal: 9000,
        taxPercent: 12,
        taxes: 1080,
        totalAmount: 10080,
        commissionPercent: 12,
        platformCommission: 1080,
        ownerPayout: 7920,
      },
      paymentMethod: 'upi',
      status: 'confirmed',
    });

    const unrelatedArchivedSample = await Resort.create({
      name: 'Hidden Old Sample Stay',
      slug: 'hidden-old-sample-stay-19',
      district: 'Vijayanagara',
      region: 'North Karnataka',
      latitude: 15.3355,
      longitude: 76.4605,
      propertyType: 'Hotel',
      isSampleListing: true,
      sampleLabel: 'Archived sample listing',
      isActive: false,
      bookable: false,
      approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
    });

    await restoreDemoSampleStays({ ownerUser });

    const restoredDoc = await Resort.findById(archivedDemoStay._id).lean();
    assert.equal(restoredDoc.name, firstDemo.name);
    assert.equal(restoredDoc.isActive, true);
    assert.equal(restoredDoc.bookable, true);
    assert.equal(restoredDoc.sampleLabel, 'Demo listing - sample data');
    assert.equal(String(restoredDoc.owner), String(ownerUser._id));

    // Rooms and past bookings remain linked and untouched
    const roomsStill = await Room.find({ resort: archivedDemoStay._id }).lean();
    assert.equal(roomsStill.length, 1);
    assert.equal(String(roomsStill[0]._id), String(existingDemoRoom._id));
    const bookingStill = await Booking.findById(pastBooking._id).populate('resort', 'name sampleLabel').lean();
    assert.ok(bookingStill);
    assert.equal(bookingStill.resort.name, firstDemo.name);

    // Non-demo archived sample remains hidden (never restored or deleted)
    const nonDemoStill = await Resort.findById(unrelatedArchivedSample._id).lean();
    assert.equal(nonDemoStill.isActive, false);

    // Closest stays first in Where to stay: OSM lodge (~0.24 km) appears BEFORE Demo resort (~2.2 km), and hidden archived sample does NOT appear
    const destPage = await request(`/api/destinations/${hampiDest.slug}`);
    assert.equal(destPage.status, 200);
    const nearby = destPage.body.nearbyResorts;
    assert.ok(nearby.some((r) => String(r._id) === String(osmStay._id)), 'OSM stay should appear');
    assert.ok(nearby.some((r) => String(r._id) === String(archivedDemoStay._id)), 'Restored demo stay should appear');
    assert.ok(!nearby.some((r) => String(r._id) === String(unrelatedArchivedSample._id)), 'Archived non-demo stay must stay hidden');
    for (let i = 1; i < nearby.length; i += 1) {
      assert.ok(nearby[i].distanceKm >= nearby[i - 1].distanceKm, 'Stays must remain sorted closest-first');
    }
  });

  it('20. Unpriced stays accept booking requests with amount null & paymentStatus not_applicable, hold dates, require admin price on approval, notify admin/owner/customer, & allow free customer cancel', async () => {
    const [adminUser, ownerUser, custUser1, custUser2] = await Promise.all([
      User.create({
        name: 'Req Flow Admin',
        email: 'reqflow.admin@example.com',
        phone: '9845013101',
        password: 'AdminReq#2026!',
        role: ROLES.ADMIN,
      }),
      User.create({
        name: 'Req Flow Owner',
        email: 'reqflow.owner@example.com',
        phone: '9845013102',
        password: 'OwnerReq#2026!',
        role: ROLES.RESORT_OWNER,
        ownerProfile: {
          businessName: 'OSM Hospitality Partner',
          approvalStatus: OWNER_APPROVAL_STATUS.APPROVED,
        },
      }),
      User.create({
        name: 'Req Flow Traveler 1',
        email: 'reqflow.cust1@example.com',
        phone: '9845013103',
        password: 'CustReq1#2026!',
        role: ROLES.CUSTOMER,
      }),
      User.create({
        name: 'Req Flow Traveler 2',
        email: 'reqflow.cust2@example.com',
        phone: '9845013104',
        password: 'CustReq2#2026!',
        role: ROLES.CUSTOMER,
      }),
    ]);

    const [loginAdmin, loginOwner, loginCust1, loginCust2] = await Promise.all([
      request('/api/auth/login', { method: 'POST', body: { email: adminUser.email, password: 'AdminReq#2026!' } }),
      request('/api/auth/login', { method: 'POST', body: { email: ownerUser.email, password: 'OwnerReq#2026!' } }),
      request('/api/auth/login', { method: 'POST', body: { email: custUser1.email, password: 'CustReq1#2026!' } }),
      request('/api/auth/login', { method: 'POST', body: { email: custUser2.email, password: 'CustReq2#2026!' } }),
    ]);
    const adminToken = loginAdmin.body.token;
    const ownerToken = loginOwner.body.token;
    const custToken1 = loginCust1.body.token;
    const custToken2 = loginCust2.body.token;

    // Listed stay without price or rooms
    const unpricedStay = await Resort.create({
      name: 'Gokarna Sunset Guesthouse OSM',
      slug: 'gokarna-sunset-guesthouse-osm-20',
      district: 'Uttara Kannada',
      region: 'Coastal',
      latitude: 14.544,
      longitude: 74.318,
      propertyType: 'Guest House',
      stayGroup: 'Homestays',
      listingStatus: 'listed',
      bookable: false,
      isSampleListing: false,
      startingPricePerNight: null,
      source: 'OpenStreetMap',
      sourceId: 'node/99920001',
      approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
      isActive: true,
    });

    const analyticsBefore = await request('/api/admin/analytics', { token: adminToken });
    assert.equal(analyticsBefore.status, 200);
    const revenueBefore = analyticsBefore.body.kpis.grossRevenue;
    const commissionBefore = analyticsBefore.body.kpis.totalCommission;

    const dIn = new Date(Date.now() + 70 * 86400000).toISOString().split('T')[0];
    const dMid = new Date(Date.now() + 71 * 86400000).toISOString().split('T')[0];
    const dOut = new Date(Date.now() + 72 * 86400000).toISOString().split('T')[0];

    // 1. Customer 1 submits booking request -> pending, amount null, paymentStatus not_applicable
    const reqRes = await request('/api/bookings/request', {
      method: 'POST',
      token: custToken1,
      body: {
        resortId: unpricedStay._id,
        checkInDate: dIn,
        checkOutDate: dOut,
        guestsCount: 3,
        roomsBooked: 1,
        guestDetails: { name: 'Kavya Rao', email: custUser1.email, phone: '9845013103' },
      },
    });
    assert.equal(reqRes.status, 201);
    const booking1 = reqRes.body.booking;
    assert.equal(booking1.status, 'PENDING_ADMIN_APPROVAL');
    assert.equal(booking1.amount, null);
    assert.equal(booking1.priceBreakdown.totalAmount, null);
    assert.equal(booking1.paymentStatus, 'not_applicable');
    assert.equal(booking1.isBookingRequest, true);
    assert.equal(booking1.guestsCount, 3);
    assert.equal(booking1.nights, 2);

    // Notifications: Admin & Owner both alerted with "New booking request at <stay name>" + guest, phone, dates, guests
    const [adminReqNotif, ownerReqNotif] = await Promise.all([
      Notification.findOne({
        recipient: adminUser._id,
        type: 'BOOKING_REQUEST_SUBMITTED',
        relatedBooking: booking1._id,
      }).lean(),
      Notification.findOne({
        recipientRole: ROLES.RESORT_OWNER,
        type: 'BOOKING_REQUEST_SUBMITTED',
        relatedBooking: booking1._id,
      }).lean(),
    ]);
    assert.ok(adminReqNotif, 'Admin must receive booking request notification');
    assert.ok(adminReqNotif.title.includes(`New booking request at ${unpricedStay.name}`));
    assert.ok(adminReqNotif.message.includes('Kavya Rao'));
    assert.ok(adminReqNotif.message.includes('9845013103'));
    assert.ok(adminReqNotif.message.includes('3'));
    assert.ok(ownerReqNotif, 'Owner account must receive booking request notification');
    assert.ok(ownerReqNotif.title.includes(`New booking request at ${unpricedStay.name}`));

    // 2. Dates are held -> availability check false & Customer 2 overlapping request blocked (409)
    const availDuring = await request(`/api/resorts/${unpricedStay._id}/request-availability?checkIn=${dIn}&checkOut=${dOut}`);
    assert.equal(availDuring.status, 200);
    assert.equal(availDuring.body.available, false);

    const conflictTry = await request('/api/bookings/request', {
      method: 'POST',
      token: custToken2,
      body: {
        resortId: unpricedStay._id,
        checkInDate: dMid,
        checkOutDate: dOut,
        guestsCount: 2,
      },
    });
    assert.equal(conflictTry.status, 409);

    // Before approval: revenue & commission are unchanged
    const analyticsPending = await request('/api/admin/analytics', { token: adminToken });
    assert.equal(analyticsPending.body.kpis.grossRevenue, revenueBefore);
    assert.equal(analyticsPending.body.kpis.totalCommission, commissionBefore);

    // 3. Only Admin can approve (Customer & Owner -> 403), and Admin must enter pricePerNight + sourceNote (400 if missing)
    const custApproveTry = await request(`/api/admin/bookings/${booking1._id}/approve`, {
      method: 'POST',
      token: custToken1,
      body: { pricePerNight: 2500, sourceNote: 'Website tariff' },
    });
    assert.equal(custApproveTry.status, 403);

    const ownerApproveTry = await request(`/api/admin/bookings/${booking1._id}/approve`, {
      method: 'POST',
      token: ownerToken,
      body: { pricePerNight: 2500, sourceNote: 'Website tariff' },
    });
    assert.equal(ownerApproveTry.status, 403);

    const noPriceTry = await request(`/api/admin/bookings/${booking1._id}/approve`, {
      method: 'POST',
      token: adminToken,
      body: {},
    });
    assert.equal(noPriceTry.status, 400);

    const noSourceTry = await request(`/api/admin/bookings/${booking1._id}/approve`, {
      method: 'POST',
      token: adminToken,
      body: { pricePerNight: 2500 },
    });
    assert.equal(noSourceTry.status, 400);

    // 4. Customer cancels request before approval at no cost -> releases dates
    const cancelRes = await request(`/api/bookings/${booking1._id}/cancel`, {
      method: 'POST',
      token: custToken1,
      body: { reason: 'Plans changed' },
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.booking.status, 'cancelled');
    assert.equal(cancelRes.body.booking.amount, null);
    assert.equal(cancelRes.body.refundInfo.refundAmount, 0);

    const availAfterCancel = await request(`/api/resorts/${unpricedStay._id}/request-availability?checkIn=${dIn}&checkOut=${dOut}`);
    assert.equal(availAfterCancel.status, 200);
    assert.equal(availAfterCancel.body.available, true);

    // 5. Customer 2 now requests the released dates -> Admin approves with confirmed rate & source note
    const reqRes2 = await request('/api/bookings/request', {
      method: 'POST',
      token: custToken2,
      body: {
        resortId: unpricedStay._id,
        checkInDate: dIn,
        checkOutDate: dOut,
        guestsCount: 2,
        roomsBooked: 1,
        guestDetails: { name: 'Rohan Shetty', email: custUser2.email, phone: '9845013104' },
      },
    });
    assert.equal(reqRes2.status, 201);
    const booking2 = reqRes2.body.booking;

    const approveWithPrice = await request(`/api/admin/bookings/${booking2._id}/approve`, {
      method: 'POST',
      token: adminToken,
      body: {
        pricePerNight: 3000,
        sourceNote: 'Confirmed tariff from property website',
      },
    });
    assert.equal(approveWithPrice.status, 200);
    const approvedB = approveWithPrice.body.booking;
    // 2 nights * 3000 = 6000 subtotal + 12% GST (720) = 6720
    assert.equal(approvedB.status, 'confirmed');
    assert.equal(approvedB.amount, 6720);
    assert.equal(approvedB.priceBreakdown.totalAmount, 6720);
    assert.equal(approvedB.priceSourceNote, 'Confirmed tariff from property website');
    assert.equal(approveWithPrice.body.payment.status, 'SUCCESS');

    // Customer notified with confirmed price
    const custApprovedNotif = await Notification.findOne({
      recipient: custUser2._id,
      type: 'BOOKING_CONFIRMED',
      relatedBooking: booking2._id,
    }).lean();
    assert.ok(custApprovedNotif);
    assert.ok(custApprovedNotif.message.includes('6,720') || custApprovedNotif.message.includes('6720'));

    // Revenue and commission count the booking ONLY after approval with price
    const analyticsAfter = await request('/api/admin/analytics', { token: adminToken });
    assert.equal(analyticsAfter.body.kpis.grossRevenue, revenueBefore + 6720);
    assert.equal(
      analyticsAfter.body.kpis.totalCommission,
      commissionBefore + approvedB.priceBreakdown.platformCommission
    );
  });

  it('21. Handles osm:node/... public-source IDs without routing errors across availability, booking request, admin rejection/expiry date release, & separate payment verification', async () => {
    const adminUser = await User.findOne({ email: 'reqflow.admin@example.com' });
    const custUser = await User.findOne({ email: 'reqflow.cust1@example.com' });
    const loginAdmin = await request('/api/auth/login', {
      method: 'POST',
      body: { email: adminUser.email, password: 'AdminReq#2026!' },
    });
    const loginCust = await request('/api/auth/login', {
      method: 'POST',
      body: { email: custUser.email, password: 'CustReq1#2026!' },
    });
    const adminToken = loginAdmin.body.token;
    const custToken = loginCust.body.token;

    // Persist an OSM stay matching sourceId node/1446853912 AND test snapshot/composite resolution cleanly
    const osmNodeStay = await Resort.create({
      name: 'OSM Heritage Guest House 1446853912',
      slug: 'osm-heritage-guest-house-1446853912',
      district: 'Vijayanagara',
      region: 'North Karnataka',
      latitude: 15.3358,
      longitude: 76.461,
      propertyType: 'Guest House',
      stayGroup: 'Homestays',
      listingStatus: 'listed',
      bookable: false,
      isSampleListing: false,
      startingPricePerNight: null,
      source: 'OpenStreetMap',
      sourceId: 'node/1446853912',
      osmId: '1446853912',
      osmType: 'node',
      approvalStatus: RESORT_APPROVAL_STATUS.APPROVED,
      isActive: true,
    });

    const d1 = new Date(Date.now() + 80 * 86400000).toISOString().split('T')[0];
    const d2 = new Date(Date.now() + 82 * 86400000).toISOString().split('T')[0];

    // 1. Both exact legacy colon+slash path AND query-param endpoint work without Route not found
    const [pathAvail, queryAvail] = await Promise.all([
      request(`/api/resorts/osm:node/1446853912/request-availability?checkIn=${d1}&checkOut=${d2}`),
      request(
        `/api/resorts/availability/request?stayId=${encodeURIComponent('osm:node/1446853912')}&checkIn=${d1}&checkOut=${d2}`
      ),
    ]);
    assert.equal(pathAvail.status, 200);
    assert.equal(pathAvail.body.available, true);
    assert.equal(pathAvail.body.isPublicSourceAvailability, true);
    assert.equal(queryAvail.status, 200);
    assert.equal(queryAvail.body.available, true);

    // Meaningful error when missing dates or invalid past date on composite ID
    const missingDatesRes = await request('/api/resorts/osm:node/1446853912/request-availability');
    assert.equal(missingDatesRes.status, 400);

    // Detail endpoint with osm:node/... works cleanly
    const osmDetailRes = await request('/api/resorts/osm:node/1446853912');
    assert.equal(osmDetailRes.status, 200);
    assert.equal(osmDetailRes.body.resort.name, osmNodeStay.name);

    // 2. Submit booking request directly with "osm:node/1446853912" composite ID
    const reqCreate = await request('/api/bookings/request', {
      method: 'POST',
      token: custToken,
      body: {
        resortId: 'osm:node/1446853912',
        checkInDate: d1,
        checkOutDate: d2,
        roomsBooked: 1,
        guestsCount: 2,
      },
    });
    assert.equal(reqCreate.status, 201);
    const reqBooking = reqCreate.body.booking;
    assert.equal(reqBooking.status, 'PENDING_ADMIN_APPROVAL');
    assert.ok(reqBooking.bookingCode, 'Reference booking code returned');

    // Dates are held immediately even when queried by osm:node/1446853912
    const heldCheck = await request(`/api/resorts/osm:node/1446853912/request-availability?checkIn=${d1}&checkOut=${d2}`);
    assert.equal(heldCheck.status, 200);
    assert.equal(heldCheck.body.available, false);

    // 3. Admin rejects the request -> dates are released and customer notified
    const rejectRes = await request(`/api/admin/bookings/${reqBooking._id}/reject`, {
      method: 'POST',
      token: adminToken,
      body: { reason: 'Dates unavailable per property owner' },
    });
    assert.equal(rejectRes.status, 200);
    assert.equal(rejectRes.body.booking.status, 'cancelled');

    const releasedCheck = await request(`/api/resorts/osm:node/1446853912/request-availability?checkIn=${d1}&checkOut=${d2}`);
    assert.equal(releasedCheck.status, 200);
    assert.equal(releasedCheck.body.available, true);

    // 4. Separate payment verification check: unverified QR payment -> admin verifies explicitly
    const unverifiedPayment = await Payment.create({
      booking: reqBooking._id,
      customer: custUser._id,
      resort: osmNodeStay._id,
      amount: 2400,
      bookingAmount: 2400,
      amountCharged: 0,
      currency: 'INR',
      method: 'UPI',
      status: 'awaiting_verification',
      verified: false,
      razorpayPaymentId: `UPI-${reqBooking.bookingCode}-MANUAL`,
    });
    assert.equal(unverifiedPayment.verified, false);

    // Customer cannot verify payment (403)
    const custVerifyTry = await request(`/api/admin/payments/${unverifiedPayment._id}/verify`, {
      method: 'POST',
      token: custToken,
    });
    assert.equal(custVerifyTry.status, 403);

    const adminVerify = await request(`/api/admin/payments/${unverifiedPayment._id}/verify`, {
      method: 'POST',
      token: adminToken,
    });
    assert.equal(adminVerify.status, 200);
    assert.equal(adminVerify.body.payment.verified, true);
    assert.equal(adminVerify.body.payment.status, 'SUCCESS');
  });

  it('22. Signup field validation, North/South Karnataka region+category filters, custom INR budget, and destination gallery/videos', async () => {
    // 1. Signup validation rejects invalid name/phone/password cleanly with field errors
    const invalidSignup = await request('/api/auth/signup', {
      method: 'POST',
      body: {
        name: '123',
        email: 'bad-email',
        phone: '12345',
        password: 'weak',
        confirmPassword: 'different',
        acceptTerms: true,
      },
    });
    assert.equal(invalidSignup.status, 400);
    assert.ok(Array.isArray(invalidSignup.body.errors) && invalidSignup.body.errors.length >= 3);

    // 2. Seed North & South Karnataka destinations across categories with gallery + optional videos
    const northDest = await Destination.create({
      name: 'Pattadakal Monuments',
      name_kn: 'ಪಟ್ಟದಕಲ್ಲು',
      slug: 'test-pattadakal-north',
      district: 'Bagalkot',
      region: 'North Karnataka',
      subRegion: 'North Karnataka',
      latitude: 15.948,
      longitude: 75.816,
      category: 'Heritage',
      best_season: 'Winter',
      budget_level: 'budget',
      short_description: 'UNESCO Chalukya temple complex on the Malaprabha river.',
      image: 'https://upload.wikimedia.org/wikipedia/commons/pattadakal-1.jpg',
      gallery: [
        'https://upload.wikimedia.org/wikipedia/commons/pattadakal-1.jpg',
        'https://upload.wikimedia.org/wikipedia/commons/pattadakal-2.jpg',
      ],
      photoCredits: [
        {
          url: 'https://upload.wikimedia.org/wikipedia/commons/pattadakal-1.jpg',
          photographer: 'Test Contributor',
          sourceUrl: 'https://commons.wikimedia.org',
          license: 'CC BY-SA 4.0',
        },
      ],
      videos: [
        {
          title: 'Pattadakal Architectural Film',
          youtubeId: 'DQ2RGDRTuzU',
          embedUrl: 'https://www.youtube.com/embed/DQ2RGDRTuzU',
          source: 'Karnataka Tourism (Official YouTube)',
        },
      ],
    });

    await Destination.create({
      name: 'Gokak Waterfalls',
      name_kn: 'ಗೋಕಾಕ್ ಜಲಪಾತ',
      slug: 'test-gokak-north',
      district: 'Belagavi',
      region: 'North Karnataka',
      subRegion: 'North Karnataka',
      latitude: 16.191,
      longitude: 74.782,
      category: 'Waterfalls',
      best_season: 'Monsoon',
      budget_level: 'budget',
      short_description: 'Horseshoe waterfall along Ghataprabha river.',
      image: 'https://upload.wikimedia.org/wikipedia/commons/gokak.jpg',
      gallery: ['https://upload.wikimedia.org/wikipedia/commons/gokak.jpg'],
    });

    await Destination.create({
      name: 'Mysore Amba Vilas',
      name_kn: 'ಮೈಸೂರು ಅರಮನೆ',
      slug: 'test-mysore-south',
      district: 'Mysuru',
      region: 'South Karnataka',
      subRegion: 'Old Mysore',
      latitude: 12.305,
      longitude: 76.655,
      category: 'Heritage',
      best_season: 'Winter',
      budget_level: 'mid-range',
      short_description: 'Royal heritage palace of Mysuru.',
      image: 'https://upload.wikimedia.org/wikipedia/commons/mysore.jpg',
    });

    // Region-only filtering isolates North vs South Karnataka strictly
    const northOnlyRes = await request(
      `/api/destinations?region=${encodeURIComponent('North Karnataka')}&limit=100`
    );
    assert.equal(northOnlyRes.status, 200);
    assert.ok(northOnlyRes.body.destinations.every((d) => d.region === 'North Karnataka'));
    assert.ok(northOnlyRes.body.destinations.some((d) => d.slug === 'test-pattadakal-north'));
    assert.ok(!northOnlyRes.body.destinations.some((d) => d.slug === 'test-mysore-south'));

    // Combined Region + Category filtering returns only matching intersection
    const northHeritageRes = await request(
      `/api/destinations?region=${encodeURIComponent('North Karnataka')}&category=${encodeURIComponent('Heritage')}`
    );
    assert.equal(northHeritageRes.status, 200);
    assert.ok(northHeritageRes.body.destinations.some((d) => d.slug === 'test-pattadakal-north'));
    assert.ok(!northHeritageRes.body.destinations.some((d) => d.slug === 'test-gokak-north'));
    assert.ok(!northHeritageRes.body.destinations.some((d) => d.slug === 'test-mysore-south'));

    // Destination detail includes multi-photo gallery, credits, and optional videos
    const detailWithVid = await request(`/api/destinations/${northDest.slug}`);
    assert.equal(detailWithVid.status, 200);
    assert.equal(detailWithVid.body.destination.gallery.length, 2);
    assert.equal(detailWithVid.body.destination.videos.length, 1);

    const detailNoVid = await request('/api/destinations/test-gokak-north');
    assert.equal(detailNoVid.status, 200);
    assert.equal((detailNoVid.body.destination.videos || []).length, 0);

    // 3. Custom INR minPrice/maxPrice stay filtering
    const owner = await User.create({
      name: 'Budget Stay Owner',
      email: 'budget-owner@example.com',
      phone: '9845099887',
      password: 'GhatsOwner#2026!',
      role: ROLES.RESORT_OWNER,
      ownerProfile: {
        businessName: 'Test Stay Group',
        approvalStatus: OWNER_APPROVAL_STATUS.APPROVED,
      },
    });

    await Resort.create([
      {
        name: 'Economy Stay Bagalkot',
        slug: 'economy-stay-bagalkot',
        owner: owner._id,
        destination: northDest._id,
        district: 'Bagalkot',
        region: 'North Karnataka',
        latitude: 15.95,
        longitude: 75.81,
        propertyType: 'Homestay',
        stayGroup: 'Homestays',
        startingPricePerNight: 1800,
        bookable: true,
        listingStatus: 'partnered',
        approvalStatus: 'approved',
        isActive: true,
      },
      {
        name: 'Mid Stay Bagalkot',
        slug: 'mid-stay-bagalkot',
        owner: owner._id,
        destination: northDest._id,
        district: 'Bagalkot',
        region: 'North Karnataka',
        latitude: 15.951,
        longitude: 75.812,
        propertyType: 'Resort',
        stayGroup: 'Resorts',
        startingPricePerNight: 4200,
        bookable: true,
        listingStatus: 'partnered',
        approvalStatus: 'approved',
        isActive: true,
      },
      {
        name: 'Luxury Stay Bagalkot',
        slug: 'luxury-stay-bagalkot',
        owner: owner._id,
        destination: northDest._id,
        district: 'Bagalkot',
        region: 'North Karnataka',
        latitude: 15.952,
        longitude: 75.814,
        propertyType: 'Resort',
        stayGroup: 'Resorts',
        startingPricePerNight: 9500,
        bookable: true,
        listingStatus: 'partnered',
        approvalStatus: 'approved',
        isActive: true,
      },
    ]);

    const budgetRangeRes = await request('/api/resorts?minPrice=2000&maxPrice=5000');
    assert.equal(budgetRangeRes.status, 200);
    const names = budgetRangeRes.body.resorts.map((r) => r.slug);
    assert.ok(names.includes('mid-stay-bagalkot'));
    assert.ok(!names.includes('economy-stay-bagalkot'));
    assert.ok(!names.includes('luxury-stay-bagalkot'));

    const destBudgetRes = await request(
      `/api/destinations/${northDest.slug}?minPrice=1500&maxPrice=3000`
    );
    assert.equal(destBudgetRes.status, 200);
    const destStaySlugs = destBudgetRes.body.nearbyResorts.map((r) => r.slug);
    assert.ok(destStaySlugs.includes('economy-stay-bagalkot'));
    assert.ok(!destStaySlugs.includes('mid-stay-bagalkot'));
    assert.ok(!destStaySlugs.includes('luxury-stay-bagalkot'));
  });

  it('23. Location geocoding, Haversine straight-line route distance, sort-by-distance destinations, detailed info & deduplicated nearby attractions', async () => {
    // 1. Geocode known Karnataka city/district & reject too-short queries
    const badGeo = await request('/api/location/geocode?q=a');
    assert.equal(badGeo.status, 400);

    const mysuruGeo = await request('/api/location/geocode?q=Mysuru');
    assert.equal(mysuruGeo.status, 200);
    assert.ok(mysuruGeo.body.location);
    assert.ok(mysuruGeo.body.location.latitude > 12 && mysuruGeo.body.location.latitude < 13);

    // 2. Route distance calculates accurate Haversine straight-line km & rejects invalid coords
    const badRoute = await request('/api/location/route?fromLat=abc&fromLon=77&toLat=15&toLon=76');
    assert.equal(badRoute.status, 400);

    // Bengaluru (12.9716, 77.5946) -> Mysuru (12.2958, 76.6394) is ~128 km straight-line
    const routeRes = await request(
      '/api/location/route?fromLat=12.9716&fromLon=77.5946&toLat=12.2958&toLon=76.6394'
    );
    assert.equal(routeRes.status, 200);
    assert.ok(
      routeRes.body.straightLineKm > 120 && routeRes.body.straightLineKm < 136,
      `Expected ~128 km straight-line, got ${routeRes.body.straightLineKm}`
    );

    // 3. Destinations sort=distance orders nearest to user coordinates first
    const sortedRes = await request(
      '/api/destinations?lat=12.2958&lon=76.6394&sort=distance&limit=10'
    );
    assert.equal(sortedRes.status, 200);
    const list = sortedRes.body.destinations || [];
    assert.ok(list.length >= 2);
    for (let i = 1; i < list.length; i++) {
      assert.ok(
        list[i - 1].userDistanceKm <= list[i].userDistanceKm,
        'Expected ascending userDistanceKm order'
      );
    }

    // 4. Destination detail preserves structured details & nearby attractions sorted nearest-first without self
    const detailedDest = await Destination.create({
      name: 'Aihole Temple Complex',
      name_kn: 'ಐಹೊಳೆ',
      slug: 'test-aihole-details',
      district: 'Bagalkot',
      region: 'North Karnataka',
      subRegion: 'North Karnataka',
      latitude: 16.019,
      longitude: 75.882,
      category: 'Heritage',
      best_season: 'Winter',
      budget_level: 'budget',
      short_description: 'Cradle of Chalukyan stone temple architecture.',
      image: 'https://upload.wikimedia.org/wikipedia/commons/aihole.jpg',
      details: {
        overview: 'Aihole is a historic site of ancient and medieval temples along the Malaprabha River.',
        historyAndOrigin: 'Built primarily under the Early Chalukyas between the 6th and 8th centuries.',
        culturalSignificance: 'Features Hindu, Jain, and Buddhist monuments side by side.',
        architectureAndLandmarks: 'Notable shrines include Durga Temple, Lad Khan Temple, and Meguti Jain Temple.',
        naturalFeatures: 'Set beside sandstone ridges and the Malaprabha River basin.',
        thingsToDo: ['Walk the Durga Temple complex', 'Climb to Meguti Hill'],
        recommendedDuration: 'Half day (suggested)',
        visitorTips: ['Carry drinking water'],
        sourceUrl: 'https://en.wikipedia.org/wiki/Aihole',
        sourceName: 'Wikipedia',
      },
    });

    const detailRes = await request(`/api/destinations/${detailedDest.slug}`);
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.body.destination.details.sourceName, 'Wikipedia');
    assert.ok(detailRes.body.destination.details.historyAndOrigin.includes('Chalukyas'));

    const nearby = detailRes.body.nearbyDestinations || [];
    assert.ok(!nearby.some((n) => n.slug === detailedDest.slug), 'Nearby must never include self');
    const slugSet = new Set(nearby.map((n) => n.slug));
    assert.equal(slugSet.size, nearby.length, 'Nearby must not contain duplicate slugs');
    for (let i = 1; i < nearby.length; i++) {
      assert.ok(nearby[i - 1].distanceKm <= nearby[i].distanceKm, 'Nearby must be sorted ascending by distance');
    }
  });

  it('24. Tests all 8 region, category, destination & custom INR budget filter combinations across North and South Karnataka', async () => {
    const gokarnaDest = await Destination.create({
      name: 'Gokarna Beach',
      name_kn: 'ಗೋಕರ್ಣ',
      slug: 'test-gokarna-nk',
      district: 'Uttara Kannada',
      region: 'North Karnataka',
      subRegion: 'Coastal',
      latitude: 14.5479,
      longitude: 74.3188,
      category: 'Beaches',
      best_season: 'Winter',
      budget_level: 'budget',
      short_description: 'North Karnataka coastal beach town.',
      image: 'https://upload.wikimedia.org/wikipedia/commons/gokarna-test.jpg',
    });

    const malpeDest = await Destination.create({
      name: 'Malpe Beach',
      name_kn: 'ಮಲ್ಪೆ ಬೀಚ್',
      slug: 'test-malpe-sk',
      district: 'Udupi',
      region: 'South Karnataka',
      subRegion: 'Coastal',
      latitude: 13.3525,
      longitude: 74.7037,
      category: 'Beaches',
      best_season: 'Winter',
      budget_level: 'budget',
      short_description: 'South Karnataka coastal beach.',
      image: 'https://upload.wikimedia.org/wikipedia/commons/malpe-test.jpg',
    });

    await Destination.create({
      name: 'Jog Falls Cascade',
      name_kn: 'ಜೋಗ ಜಲಪಾತ',
      slug: 'test-jog-sk',
      district: 'Shivamogga',
      region: 'South Karnataka',
      subRegion: 'Malnad',
      latitude: 14.2294,
      longitude: 74.8124,
      category: 'Waterfalls',
      best_season: 'Monsoon',
      budget_level: 'budget',
      short_description: 'South Karnataka waterfall.',
      image: 'https://upload.wikimedia.org/wikipedia/commons/jog-test.jpg',
    });

    const owner = await User.findOne({ role: ROLES.RESORT_OWNER });
    await Resort.create([
      {
        name: 'Gokarna Cliff Stay',
        slug: 'test-gokarna-cliff-2500',
        owner: owner._id,
        destination: gokarnaDest._id,
        district: 'Uttara Kannada',
        region: 'North Karnataka',
        latitude: 14.535,
        longitude: 74.317,
        propertyType: 'Beach Resort',
        stayGroup: 'Resorts',
        startingPricePerNight: 2500,
        bookable: true,
        listingStatus: 'partnered',
        approvalStatus: 'approved',
        isActive: true,
      },
      {
        name: 'Malpe Shores Villa',
        slug: 'test-malpe-villa-4500',
        owner: owner._id,
        destination: malpeDest._id,
        district: 'Udupi',
        region: 'South Karnataka',
        latitude: 13.348,
        longitude: 74.706,
        propertyType: 'Beach Resort',
        stayGroup: 'Resorts',
        startingPricePerNight: 4500,
        bookable: true,
        listingStatus: 'partnered',
        approvalStatus: 'approved',
        isActive: true,
      },
    ]);

    // 1. North Karnataka + Beaches
    const nkBeaches = await request(
      `/api/destinations?region=${encodeURIComponent('North Karnataka')}&category=Beaches`
    );
    assert.equal(nkBeaches.status, 200);
    assert.ok(nkBeaches.body.destinations.some((d) => d.slug === 'test-gokarna-nk'));
    assert.ok(nkBeaches.body.destinations.every((d) => d.region === 'North Karnataka' && d.category === 'Beaches'));

    // 2. North Karnataka + Heritage
    const nkHeritage = await request(
      `/api/destinations?region=${encodeURIComponent('North Karnataka')}&category=Heritage`
    );
    assert.equal(nkHeritage.status, 200);
    assert.ok(nkHeritage.body.destinations.length >= 1);
    assert.ok(nkHeritage.body.destinations.every((d) => d.region === 'North Karnataka' && d.category === 'Heritage'));

    // 3. South Karnataka + Beaches
    const skBeaches = await request(
      `/api/destinations?region=${encodeURIComponent('South Karnataka')}&category=Beaches`
    );
    assert.equal(skBeaches.status, 200);
    assert.ok(skBeaches.body.destinations.some((d) => d.slug === 'test-malpe-sk'));
    assert.ok(!skBeaches.body.destinations.some((d) => d.slug === 'test-gokarna-nk'));

    // 4. South Karnataka + Waterfalls
    const skWaterfalls = await request(
      `/api/destinations?region=${encodeURIComponent('South Karnataka')}&category=Waterfalls`
    );
    assert.equal(skWaterfalls.status, 200);
    assert.ok(skWaterfalls.body.destinations.some((d) => d.slug === 'test-jog-sk'));
    assert.ok(skWaterfalls.body.destinations.every((d) => d.region === 'South Karnataka' && d.category === 'Waterfalls'));

    // 5. North Karnataka + customised resort budget (1000-3000)
    const nkBudget = await request(
      `/api/resorts?region=${encodeURIComponent('North Karnataka')}&minPrice=1000&maxPrice=3000`
    );
    assert.equal(nkBudget.status, 200);
    assert.ok(nkBudget.body.resorts.some((r) => r.slug === 'test-gokarna-cliff-2500'));
    assert.ok(!nkBudget.body.resorts.some((r) => r.slug === 'test-malpe-villa-4500'));

    // 6. South Karnataka + customised resort budget (4000-6000)
    const skBudget = await request(
      `/api/resorts?region=${encodeURIComponent('South Karnataka')}&minPrice=4000&maxPrice=6000`
    );
    assert.equal(skBudget.status, 200);
    assert.ok(skBudget.body.resorts.some((r) => r.slug === 'test-malpe-villa-4500'));
    assert.ok(!skBudget.body.resorts.some((r) => r.slug === 'test-gokarna-cliff-2500'));

    // 7. Specific destination (Gokarna) + customised budget (matching & non-matching)
    const gokarnaMatch = await request(
      `/api/resorts?region=${encodeURIComponent('North Karnataka')}&destinationSlug=test-gokarna-nk&minPrice=1000&maxPrice=3000`
    );
    assert.equal(gokarnaMatch.status, 200);
    assert.ok(gokarnaMatch.body.resorts.some((r) => r.slug === 'test-gokarna-cliff-2500'));
    assert.ok(gokarnaMatch.body.resorts.every((r) => r.distanceKm <= 25));

    const gokarnaEmpty = await request(
      `/api/resorts?region=${encodeURIComponent('North Karnataka')}&destinationSlug=test-gokarna-nk&minPrice=5000&maxPrice=8000`
    );
    assert.equal(gokarnaEmpty.status, 200);
    assert.equal(gokarnaEmpty.body.resorts.length, 0);

    // 8. Repeatedly switching region & budget never leaks cross-region stays
    const switchBack = await request(
      `/api/resorts?region=${encodeURIComponent('North Karnataka')}&minPrice=1000&maxPrice=3000`
    );
    assert.equal(switchBack.status, 200);
    assert.ok(switchBack.body.resorts.every((r) => r.region === 'North Karnataka' && r.startingPricePerNight >= 1000 && r.startingPricePerNight <= 3000));
  });

  it('25. Verifies all 207 curated destinations have 3-4 distinct non-placeholder gallery photos and API returns complete galleries', async () => {
    const { loadAllDestinationBatches } = require('../data/seed');
    const batches = loadAllDestinationBatches();
    assert.ok(batches.length >= 207, `Expected >= 207 destinations, found ${batches.length}`);

    const globalUrls = new Set();
    for (const dest of batches) {
      assert.ok(
        dest.image && !dest.image.startsWith('/images/destinations/'),
        `Destination ${dest.slug} still uses broken local placeholder image: ${dest.image}`
      );
      assert.ok(
        Array.isArray(dest.gallery) && dest.gallery.length >= 3,
        `Destination ${dest.slug} has fewer than 3 gallery photos (${dest.gallery?.length || 0})`
      );
      const localSet = new Set(dest.gallery);
      assert.equal(
        localSet.size,
        dest.gallery.length,
        `Destination ${dest.slug} contains duplicate gallery URLs`
      );
      for (const u of dest.gallery) {
        assert.ok(!globalUrls.has(u), `Duplicate gallery photo reused across destinations: ${u}`);
        globalUrls.add(u);
      }
    }

    // Verify API returns full gallery & photoCredits array on destination detail
    const sample = batches.find((d) => d.slug === 'hampi') || batches[0];
    await Destination.updateOne(
      { slug: sample.slug },
      { $set: sample },
      { upsert: true }
    );
    const detail = await request(`/api/destinations/${sample.slug}`);
    assert.equal(detail.status, 200);
    assert.ok(Array.isArray(detail.body.destination.gallery));
    assert.ok(detail.body.destination.gallery.length >= 3);
    assert.ok(Array.isArray(detail.body.destination.photoCredits));
    assert.ok(detail.body.destination.photoCredits.length >= 3);
  });

  it('26. Tests all 4 expanded categories (Waterfalls, Historical Places and Forts, Culture and Festivals, Lakes and Backwaters) separately under North and South Karnataka', async () => {
    const { seedDestinations } = require('../data/seed');
    await seedDestinations();

    const fourCategories = [
      'Waterfalls',
      'Historical Places and Forts',
      'Culture and Festivals',
      'Lakes and Backwaters',
    ];

    for (const region of ['North Karnataka', 'South Karnataka']) {
      for (const cat of fourCategories) {
        const res = await request(
          `/api/destinations?region=${encodeURIComponent(region)}&category=${encodeURIComponent(cat)}&limit=50`
        );
        assert.equal(res.status, 200);
        const list = res.body.destinations || [];
        assert.ok(list.length >= 4, `Expected >= 4 destinations for ${region} / ${cat}, got ${list.length}`);
        assert.ok(
          list.every((d) => d.region === region),
          `Cross-region leak in ${region} / ${cat}`
        );
        assert.ok(
          list.every(
            (d) =>
              d.category === cat ||
              (Array.isArray(d.secondaryCategories) && d.secondaryCategories.includes(cat))
          ),
          `Wrong category returned in ${region} / ${cat}`
        );
        const slugSet = new Set(list.map((d) => d.slug));
        assert.equal(slugSet.size, list.length, `Duplicate destination in ${region} / ${cat}`);
      }
    }

    // Spot-check key requested destinations in their exact regions & categories
    const nkWaterfalls = await request('/api/destinations?region=North%20Karnataka&category=Waterfalls&limit=50');
    const nkWfSlugs = nkWaterfalls.body.destinations.map((d) => d.slug);
    assert.ok(nkWfSlugs.includes('gokak-falls') && nkWfSlugs.includes('godachinmalki-falls') && nkWfSlugs.includes('magod-falls') && nkWfSlugs.includes('sathodi-falls'));

    const nkHist = await request('/api/destinations?region=North%20Karnataka&category=Historical%20Places%20and%20Forts&limit=50');
    const nkHistSlugs = nkHist.body.destinations.map((d) => d.slug);
    assert.ok(nkHistSlugs.includes('gulbarga-fort') && nkHistSlugs.includes('badami') && nkHistSlugs.includes('aihole') && nkHistSlugs.includes('pattadakal'));

    const skHist = await request('/api/destinations?region=South%20Karnataka&category=Historical%20Places%20and%20Forts&limit=50');
    const skHistSlugs = skHist.body.destinations.map((d) => d.slug);
    assert.ok(skHistSlugs.includes('srirangapatna') && skHistSlugs.includes('madikeri-fort') && skHistSlugs.includes('mysore-palace') && skHistSlugs.includes('bangalore-palace'));

    const nkLakes = await request('/api/destinations?region=North%20Karnataka&category=Lakes%20and%20Backwaters&limit=50');
    const nkLakeSlugs = nkLakes.body.destinations.map((d) => d.slug);
    assert.ok(nkLakeSlugs.includes('almatti-dam') && nkLakeSlugs.includes('hidkal-reservoir') && nkLakeSlugs.includes('supa-reservoir'));

    const skLakes = await request('/api/destinations?region=South%20Karnataka&category=Lakes%20and%20Backwaters&limit=50');
    const skLakeSlugs = skLakes.body.destinations.map((d) => d.slug);
    assert.ok(skLakeSlugs.includes('krs-reservoir') && skLakeSlugs.includes('kabini-backwaters') && skLakeSlugs.includes('bhadra-reservoir') && skLakeSlugs.includes('honnemaradu'));
  });

  it('27. How to Reach directions endpoint supports all 5 travel modes, validates coordinates, separates straight-line distance, & provides external navigation links', async () => {
    const badRes = await request('/api/location/directions?fromLat=invalid&fromLon=77&toLat=15&toLon=76&mode=driving');
    assert.equal(badRes.status, 400);

    for (const mode of ['driving', 'two_wheeler', 'walking', 'cycling', 'transit']) {
      const res = await request(
        `/api/location/directions?fromLat=12.9716&fromLon=77.5946&toLat=15.335&toLon=76.46&mode=${mode}`
      );
      assert.equal(res.status, 200, `Failed for mode ${mode}`);
      assert.equal(res.body.mode, mode);
      assert.ok(
        res.body.straightLineKm > 280 && res.body.straightLineKm < 300,
        `Expected ~290 km straight-line for Bengaluru->Hampi, got ${res.body.straightLineKm}`
      );
      assert.ok(res.body.externalLinks?.googleMaps?.includes('google.com/maps/dir'));
      assert.ok(res.body.externalLinks?.openStreetMap?.includes('openstreetmap.org/directions'));

      if (mode === 'transit') {
        assert.equal(res.body.isExternalOnly, true);
        assert.ok(res.body.externalLinks.ksrtcPortal);
        assert.ok(res.body.externalLinks.irctcPortal);
      } else {
        assert.equal(res.body.isExternalOnly, false);
        assert.ok(Array.isArray(res.body.routes));
        assert.match(res.body.trafficDisclaimer, /not live traffic/i);
      }
    }
  });

  it('28. Accommodation budget filter across ₹500–₹1,500, ₹1,500–₹3,000, ₹3,000–₹5,000, ₹5,000–₹10,000, nearby-town widening, sorting & rating filters', async () => {
    const { seedRealStays } = require('../data/seed');
    await seedRealStays();

    // 1. Test single-input Your Budget Per Night (₹1,000, ₹2,500, ₹5,000, ₹10,000) — matches verified <= budget & estimated priceMin <= budget, sorted low-to-high
    for (const budgetCap of [1000, 2500, 5000, 10000]) {
      const res = await request(`/api/resorts?budgetPerNight=${budgetCap}&limit=60`);
      assert.equal(res.status, 200);
      assert.ok(res.body.resorts.length >= 1, `Expected >= 1 matching stay up to ₹${budgetCap}`);
      const effectivePrices = res.body.resorts.map((r) =>
        Number(r.startingPricePerNight) > 0 ? Number(r.startingPricePerNight) : Number(r.priceMin)
      );
      assert.ok(
        effectivePrices.every((p) => Number.isFinite(p) && p > 0 && p <= budgetCap),
        `Found stay exceeding budget ₹${budgetCap}`
      );
      for (let i = 1; i < effectivePrices.length; i++) {
        assert.ok(
          effectivePrices[i - 1] <= effectivePrices[i],
          `Expected affordable-first ordering for budget ₹${budgetCap}`
        );
      }
    }

    // 1b. Destination + ₹1,000 budget returns nearby stays within ₹1,000 without widening beyond 25 km
    const gokarna1000 = await request('/api/resorts?destinationSlug=gokarna&budgetPerNight=1000');
    assert.equal(gokarna1000.status, 200);
    assert.ok(gokarna1000.body.resorts.length >= 1, 'Expected budget stay <= ₹1,000 near Gokarna');
    assert.ok(
      gokarna1000.body.resorts.every((r) => {
        const eff = Number(r.startingPricePerNight) > 0 ? Number(r.startingPricePerNight) : Number(r.priceMin);
        return r.region === 'North Karnataka' && r.distanceKm <= 25 && eff <= 1000;
      })
    );

    // 1c. Test all 4 INR verified budget brackets (inclusive boundaries)
    for (const [minP, maxP] of [
      [500, 1500],
      [1500, 3000],
      [3000, 5000],
      [5000, 10000],
    ]) {
      const res = await request(`/api/resorts?minPrice=${minP}&maxPrice=${maxP}&limit=60`);
      assert.equal(res.status, 200);
      assert.ok(res.body.resorts.length >= 1, `Expected >= 1 priced stay in ₹${minP}-₹${maxP}`);
      assert.ok(
        res.body.resorts.every(
          (r) =>
            Number.isFinite(r.startingPricePerNight) &&
            r.startingPricePerNight >= minP &&
            r.startingPricePerNight <= maxP
        ),
        `Found stay outside ₹${minP}-₹${maxP}`
      );
    }

    // 2. Filters NEVER widen search radius beyond 25 km (e.g. Gokak Falls strict ₹4,250-₹5,250 does NOT pull in 45+ km Belagavi stays)
    const gokakRange = await request(
      `/api/resorts?destinationSlug=gokak-falls&minPrice=${encodeURIComponent('₹4,250')}&maxPrice=${encodeURIComponent('₹5,250')}`
    );
    assert.equal(gokakRange.status, 200);
    assert.equal(gokakRange.body.widenedToNearbyTowns, false);
    assert.ok(gokakRange.body.resorts.every((r) => r.distanceKm <= 25));

    // 3. Three-level pricing integrity: estimated stays never copy estimates into startingPricePerNight
    const sampleEst = await Resort.findOne({ priceSource: 'estimate' }).lean();
    assert.ok(sampleEst, 'Expected estimated stays to be seeded with priceSource=estimate');
    assert.equal(sampleEst.estimated, true);
    assert.equal(sampleEst.startingPricePerNight, null);
    assert.ok(sampleEst.priceMin > 0 && sampleEst.priceMax >= sampleEst.priceMin);
    assert.ok(sampleEst.priceBasis && sampleEst.priceBasis.length > 0);

    const sampleVerified = await Resort.findOne({ priceSource: 'verified', startingPricePerNight: { $gt: 0 } }).lean();
    assert.ok(sampleVerified, 'Expected verified stays with priceSource=verified');
    assert.equal(sampleVerified.estimated, false);

    // 4. Sorting by price ascending works accurately
    const sortedAsc = await request('/api/resorts?minPrice=1000&maxPrice=10000&sort=price_asc&limit=40');
    assert.equal(sortedAsc.status, 200);
    const prices = sortedAsc.body.resorts.map((r) => r.startingPricePerNight);
    for (let i = 1; i < prices.length; i++) {
      assert.ok(prices[i - 1] <= prices[i], 'Expected ascending price order');
    }

    // 5. Clearing budget restores all stays
    const cleared = await request('/api/resorts?region=North%20Karnataka&limit=20');
    assert.equal(cleared.status, 200);
    assert.ok(cleared.body.total > 100);
  });

  it('29. Trip Budget Estimator handles 1, 2, 4, 5, and 10 travellers with shared rooms/transport & rejects invalid inputs', async () => {
    const cases = [
      { travellers: 1, expectedRooms: 1, expectedVehicleMatch: /Sedan/i },
      { travellers: 2, expectedRooms: 1, expectedVehicleMatch: /Sedan/i },
      { travellers: 4, expectedRooms: 2, expectedVehicleMatch: /Sedan/i },
      { travellers: 5, expectedRooms: 3, expectedVehicleMatch: /SUV/i },
      { travellers: 10, expectedRooms: 5, expectedVehicleMatch: /Tempo Traveller/i },
    ];

    const results = {};
    for (const c of cases) {
      const res = await request(
        `/api/content/budget-estimate?travellers=${c.travellers}&days=3&tier=mid-range&transportMode=shared_cab&destinationName=Hampi`
      );
      assert.equal(res.status, 200, `Expected 200 for ${c.travellers} travellers`);
      const est = res.body.estimate;
      assert.equal(est.travellers, c.travellers);
      assert.equal(est.days, 3);
      assert.equal(est.nights, 2);
      assert.equal(est.roomsRequired, c.expectedRooms);
      assert.match(est.vehiclePlan.vehicleLabel, c.expectedVehicleMatch);

      const sum =
        est.breakdown.accommodation +
        est.breakdown.food +
        est.breakdown.localTransport +
        est.breakdown.activities +
        est.breakdown.otherExpenses;
      assert.equal(est.totalGroupBudget, sum);
      assert.equal(est.costPerPerson, Math.round(sum / c.travellers));
      results[c.travellers] = est;
    }

    // Shared expenses must NOT be blindly multiplied by traveller count:
    // 1 and 2 travellers share 1 room and 1 sedan -> identical accommodation & transport costs
    assert.equal(results[1].breakdown.accommodation, results[2].breakdown.accommodation);
    assert.equal(results[1].breakdown.localTransport, results[2].breakdown.localTransport);
    // 4 travellers still share 1 sedan (same transport as 1 traveller!)
    assert.equal(results[1].breakdown.localTransport, results[4].breakdown.localTransport);
    // 5 travellers upgrades to 1 SUV (far less than 5x single cab)
    assert.ok(results[5].breakdown.localTransport > results[4].breakdown.localTransport);
    assert.ok(results[5].breakdown.localTransport < results[1].breakdown.localTransport * 2);
    // 10 travellers uses 1 Tempo Traveller (far less than 10x single cab)
    assert.ok(results[10].breakdown.localTransport > results[5].breakdown.localTransport);
    assert.ok(results[10].breakdown.localTransport < results[1].breakdown.localTransport * 3);
    // Per-person cost drops when sharing room & cab (2 travellers < 1 traveller)
    assert.ok(results[2].costPerPerson < results[1].costPerPerson);

    // POST endpoint works identically & supports public_transit scaling
    const postRes = await request('/api/content/budget-estimate', {
      method: 'POST',
      body: {
        travellers: 5,
        days: 4,
        tier: 'budget',
        transportMode: 'public_transit',
        destinationName: 'Gokarna',
      },
    });
    assert.equal(postRes.status, 200);
    assert.equal(postRes.body.estimate.roomsRequired, 3);
    assert.equal(postRes.body.estimate.nights, 3);
    assert.equal(postRes.body.estimate.vehiclePlan.isShared, false);

    // Invalid traveller counts (0, negative, >20, fractional) must be rejected with 400
    for (const bad of [0, -1, -5, 21, 2.5]) {
      const badRes = await request(`/api/content/budget-estimate?travellers=${bad}&days=3`);
      assert.equal(badRes.status, 400, `Expected 400 for travellers=${bad}`);
    }
  });

  it('30. Four-tier stay imagery, DIMHANS quarters persistent blocklist, admin hide/unhide RBAC & photo rights validation', async () => {
    // 1. DIMHANS quarters is hidden by blocklist & stays hidden after re-seeding
    const dimhans = await Resort.findOne({ sourceId: 'node/14233285444' }).lean();
    assert.ok(dimhans, 'Expected DIMHANS quarters record preserved in DB');
    assert.equal(dimhans.hiddenByAdmin, true);
    assert.equal(dimhans.isActive, false);
    assert.match(dimhans.hiddenReason, /staff quarters/i);

    const searchDimhans = await request('/api/resorts?q=DIMHANS');
    assert.equal(searchDimhans.status, 200);
    assert.equal(searchDimhans.body.resorts.length, 0, 'Hidden stay must not appear in public /api/resorts');

    // 2. Verify real (Wikimedia Commons) and stock (representative) tiers populated
    const realStay = await Resort.findOne({ imageTier: 'real' }).lean();
    assert.ok(realStay, 'Expected at least one real Wikimedia Commons stay');
    assert.ok(realStay.imageUrl && realStay.imageLicense && realStay.imageSourceUrl);

    const stockStay = await Resort.findOne({ imageTier: 'stock', isActive: true }).lean();
    assert.ok(stockStay, 'Expected stock representative stays');
    assert.match(stockStay.imageUrl, /^\/images\/stays\//);

    // 3. Admin hide/unhide + RBAC enforcement
    await User.create({
      name: 'Hide Admin',
      email: 'hide.admin@example.com',
      phone: '9845099101',
      password: 'HideAdmin#2026!',
      role: ROLES.ADMIN,
    });
    await User.create({
      name: 'Regular Customer',
      email: 'hide.cust@example.com',
      phone: '9845099102',
      password: 'HideCust#2026!',
      role: ROLES.CUSTOMER,
    });
    const adminLogin = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'hide.admin@example.com', password: 'HideAdmin#2026!' },
    });
    const custLogin = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'hide.cust@example.com', password: 'HideCust#2026!' },
    });
    const adminToken = adminLogin.body.token;
    const custToken = custLogin.body.token;

    const custHide = await request(`/api/admin/resorts/${stockStay._id}/hide`, {
      method: 'POST',
      token: custToken,
      body: { reason: 'Unauthorized' },
    });
    assert.equal(custHide.status, 403);

    const adminHide = await request(`/api/admin/resorts/${stockStay._id}/hide`, {
      method: 'POST',
      token: adminToken,
      body: { reason: 'Temporary test hide' },
    });
    assert.equal(adminHide.status, 200);
    assert.equal(adminHide.body.resort.hiddenByAdmin, true);
    assert.equal(adminHide.body.resort.isActive, false);

    const hiddenList = await request('/api/admin/resorts?hidden=true', { token: adminToken });
    assert.equal(hiddenList.status, 200);
    assert.ok(hiddenList.body.resorts.some((r) => String(r._id) === String(stockStay._id)));

    const adminUnhide = await request(`/api/admin/resorts/${stockStay._id}/unhide`, {
      method: 'POST',
      token: adminToken,
    });
    assert.equal(adminUnhide.status, 200);
    assert.equal(adminUnhide.body.resort.hiddenByAdmin, false);
    assert.equal(adminUnhide.body.resort.isActive, true);

    // 4. Photo upload enforces rights confirmation (400) and owner/admin RBAC (403)
    const noRights = await request(`/api/resorts/${stockStay._id}/photos`, {
      method: 'POST',
      token: adminToken,
      body: { rightsConfirmed: false },
    });
    assert.equal(noRights.status, 400);
  });
});
