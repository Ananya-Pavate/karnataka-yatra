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
const Resort = require('../models/Resort');
const Room = require('../models/Room');
const Booking = require('../models/Booking');
const Payment = require('../models/Payment');
const Notification = require('../models/Notification');
const RoomNightLedger = require('../models/RoomNightLedger');
const SecurityLog = require('../models/SecurityLog');
const PlatformSettings = require('../models/PlatformSettings');
const { ROLES, OWNER_APPROVAL_STATUS, RESORT_APPROVAL_STATUS } = require('../config/constants');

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
    assert.match(dup.body.message, /already exists/i);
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

  it('12. One-click /manual/confirm creates confirmed booking + SUCCESS UPI payment, blocks double bookings, includes owner/admin revenue, respects MANUAL_PAYMENTS=false, & preserves Razorpay', async () => {
    const prevManual = process.env.MANUAL_PAYMENTS;
    const prevDisplayAmt = process.env.PAYMENT_DISPLAY_AMOUNT;
    const prevNodeEnv = process.env.NODE_ENV;
    const prevRzpId = process.env.RAZORPAY_KEY_ID;
    const prevRzpSecret = process.env.RAZORPAY_KEY_SECRET;

    try {
      process.env.NODE_ENV = 'test';
      process.env.MANUAL_PAYMENTS = 'true';
      process.env.PAYMENT_DISPLAY_AMOUNT = '0';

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

      // 1. One-click /api/payments/manual/confirm creates confirmed booking + SUCCESS UPI payment (verified: false)
      const payRes = await request('/api/payments/manual/confirm', {
        method: 'POST',
        token: tokenA,
        body: {
          resortId: resort._id,
          roomId: roomSingle._id,
          checkInDate: d1,
          checkOutDate: d2,
          roomsBooked: 1,
          guestsCount: 2,
          guestDetails: { name: 'Meera Nair', email: custA.email, phone: custA.phone },
        },
      });
      assert.equal(payRes.status, 201);
      const createdBooking = payRes.body.booking;
      const createdPayment = payRes.body.payment;
      assert.equal(createdBooking.status, 'confirmed');
      assert.equal(createdBooking.paymentMethod, 'UPI');
      assert.equal(String(createdBooking.owner), String(ownerUser._id));
      assert.equal(createdBooking.priceBreakdown.totalAmount, 5600);
      assert.equal(createdPayment.method, 'UPI');
      assert.equal(createdPayment.status, 'SUCCESS');
      assert.equal(createdPayment.verified, false);
      assert.equal(createdPayment.amountCharged, 0);
      assert.equal(createdPayment.bookingAmount, 5600);

      // Notifications sent to Customer, Owner, and Admin
      const notifs = await Notification.find({ relatedBooking: createdBooking._id }).lean();
      const notifRoles = new Set(notifs.map((n) => n.recipientRole));
      assert.ok(notifRoles.has(ROLES.CUSTOMER), 'Customer notification missing');
      assert.ok(notifRoles.has(ROLES.RESORT_OWNER), 'Owner notification missing');
      assert.ok(notifRoles.has(ROLES.ADMIN), 'Admin notification missing');

      // 2. Same dates & room cannot be booked twice (neither by same user nor another user when sold out)
      const repeatSameUser = await request('/api/payments/manual/confirm', {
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

      const soldOutOtherUser = await request('/api/payments/manual/confirm', {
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

      // Even on multi-unit room, double-clicking concurrently for the same user & dates allows only 1 booking
      const d3 = new Date(Date.now() + 25 * 86400000).toISOString().split('T')[0];
      const d4 = new Date(Date.now() + 26 * 86400000).toISOString().split('T')[0];
      const [click1, click2] = await Promise.all([
        request('/api/payments/manual/confirm', {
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
        request('/api/payments/manual/confirm', {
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

      // 3. Owner sees the booking as confirmed ("Booked" in UI) and earnings include it
      const ownerBookingsRes = await request('/api/bookings/owner', { token: ownerToken });
      assert.equal(ownerBookingsRes.status, 200);
      const ownerRow = ownerBookingsRes.body.bookings.find(
        (b) => String(b._id) === String(createdBooking._id)
      );
      assert.ok(ownerRow, 'Resort owner should see the confirmed booking');
      assert.equal(ownerRow.status, 'confirmed');
      assert.ok(ownerBookingsRes.body.earnings.grossAmount >= 5600 + 3360);
      assert.ok(ownerBookingsRes.body.earnings.netOwnerPayout > 0);

      // 4. Customer sees booking with status confirmed ("Booked") & payment SUCCESS ("Paid")
      const custBookingsRes = await request('/api/bookings/my', { token: tokenA });
      assert.equal(custBookingsRes.status, 200);
      const custRow = custBookingsRes.body.bookings.find(
        (b) => String(b._id) === String(createdBooking._id)
      );
      assert.ok(custRow);
      assert.equal(custRow.status, 'confirmed');
      assert.equal(custRow.paymentStatus, 'SUCCESS');

      // 5. Admin sees the SUCCESS UPI payment & revenue cards include these bookings
      const adminPaymentsRes = await request('/api/admin/payments', { token: adminToken });
      assert.equal(adminPaymentsRes.status, 200);
      const payRow = adminPaymentsRes.body.payments.find(
        (p) => String(p._id) === String(createdPayment._id)
      );
      assert.ok(payRow);
      assert.equal(payRow.status, 'SUCCESS');
      assert.equal(payRow.method, 'UPI');
      assert.equal(payRow.bookingAmount, 5600);
      assert.equal(payRow.verified, false);
      assert.equal(payRow.customer.name, 'Meera Nair');

      const afterPayAnalytics = await request('/api/admin/analytics', { token: adminToken });
      assert.equal(afterPayAnalytics.status, 200);
      assert.equal(afterPayAnalytics.body.kpis.grossRevenue, baselineGross + 5600 + 3360);
      assert.ok(afterPayAnalytics.body.kpis.totalCommission > baselineCommission);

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
});
