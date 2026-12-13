// ==============================================================================
// Seed / Reset Admin Account Script (bypasses signup password policy)
// Usage: npm run set-admin
// Reads ADMIN_EMAIL and ADMIN_PASSWORD from backend/.env and creates or updates
// ONLY that admin account without touching any other users, bookings, or data.
// ==============================================================================
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const env = require('../config/env');
const User = require('../models/User');
const { ROLES } = require('../config/constants');

const runSetAdmin = async () => {
  try {
    const email = String(env.adminEmail || '').trim().toLowerCase();
    const password = String(env.adminPassword || '');

    if (!email || !password) {
      throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD must both be set in backend/.env.');
    }

    await connectDB();

    let user = await User.findOne({ email });
    if (!user) {
      user = new User({
        name: 'One State Many Worlds Admin',
        email,
        phone: '9845000001',
        password,
        role: ROLES.ADMIN,
        isActive: true,
        failedLoginAttempts: 0,
        acceptedTermsAt: new Date(),
      });
    } else {
      if (!user.name || user.name === 'Karnataka Yatra Admin') {
        user.name = 'One State Many Worlds Admin';
      }
      user.role = ROLES.ADMIN;
      user.isActive = true;
      user.password = password;
      user.failedLoginAttempts = 0;
      user.lockUntil = undefined;
      user.acceptedTermsAt = user.acceptedTermsAt || new Date();
    }

    // Saves directly through User pre-save hook (bcrypt cost 12) without signup policy check
    await user.save();

    console.log(`[SetAdmin] Admin account ready for ${user.email} (role: ${user.role}).`);
    await mongoose.connection.close();
    process.exit(0);
  } catch (error) {
    console.error('[SetAdmin] Error:', error.message);
    process.exit(1);
  }
};

runSetAdmin();
