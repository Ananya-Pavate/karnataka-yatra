// ==============================================================================
// Seed / Reset Demo Resort Owner Account Script (bypasses signup password policy)
// Usage: npm run set-owner
// Reads OWNER_EMAIL and OWNER_PASSWORD from backend/.env and creates or updates
// ONLY that resort_owner account without touching any resorts, bookings, or users.
// ==============================================================================
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const env = require('../config/env');
const User = require('../models/User');
const { ROLES, OWNER_APPROVAL_STATUS } = require('../config/constants');

const runSetOwner = async () => {
  try {
    const email = String(env.ownerEmail || '').trim().toLowerCase();
    const password = String(env.ownerPassword || '');

    if (!email || !password) {
      throw new Error('OWNER_EMAIL and OWNER_PASSWORD must both be set in backend/.env.');
    }

    await connectDB();

    let user = await User.findOne({ email });
    if (!user) {
      user = new User({
        name: 'Karnataka Resort Owner',
        email,
        phone: '9845000002',
        password,
        role: ROLES.RESORT_OWNER,
        isActive: true,
        failedLoginAttempts: 0,
        acceptedTermsAt: new Date(),
        ownerProfile: {
          businessName: 'Heritage Ghats Stays',
          district: 'Kodagu',
          address: 'Madikeri Road, Kodagu, Karnataka',
          approvalStatus: OWNER_APPROVAL_STATUS.APPROVED,
          reviewedAt: new Date(),
        },
      });
    } else {
      user.role = ROLES.RESORT_OWNER;
      user.isActive = true;
      user.password = password;
      user.failedLoginAttempts = 0;
      user.lockUntil = undefined;
      user.acceptedTermsAt = user.acceptedTermsAt || new Date();
      user.ownerProfile = {
        ...(user.ownerProfile?.toObject ? user.ownerProfile.toObject() : user.ownerProfile || {}),
        businessName: user.ownerProfile?.businessName || 'Heritage Ghats Stays',
        district: user.ownerProfile?.district || 'Kodagu',
        address: user.ownerProfile?.address || 'Madikeri Road, Kodagu, Karnataka',
        approvalStatus: OWNER_APPROVAL_STATUS.APPROVED,
        rejectionReason: '',
        reviewedAt: new Date(),
      };
    }

    // Saves directly through User pre-save hook (bcrypt cost 12) without signup policy check
    await user.save();

    console.log(
      `[SetOwner] Resort owner account ready for ${user.email} (role: ${user.role}, approval: ${user.ownerProfile?.approvalStatus}).`
    );
    await mongoose.connection.close();
    process.exit(0);
  } catch (error) {
    console.error('[SetOwner] Error:', error.message);
    process.exit(1);
  }
};

runSetOwner();
