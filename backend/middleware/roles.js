// ==============================================================================
// Role-Based Access Control (RBAC) Middleware
// Restricts routes to specific roles and enforces admin approval for resort owners.
// ==============================================================================
const { ROLES, OWNER_APPROVAL_STATUS } = require('../config/constants');

/**
 * Authorize one or more roles (e.g., authorize('admin'), authorize('resort_owner', 'admin'))
 */
const authorize = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required.',
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
      });
    }

    next();
  };
};

/**
 * Ensure resort_owner accounts are approved by an admin before managing properties/bookings.
 * Admins bypass this check automatically.
 */
const requireApprovedOwner = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Authentication required.' });
  }

  if (req.user.role === ROLES.ADMIN) {
    return next();
  }

  if (req.user.role !== ROLES.RESORT_OWNER) {
    return res.status(403).json({
      success: false,
      message: 'Only resort owners can perform this action.',
    });
  }

  const status = req.user.ownerProfile?.approvalStatus;
  if (status !== OWNER_APPROVAL_STATUS.APPROVED) {
    return res.status(403).json({
      success: false,
      message:
        status === OWNER_APPROVAL_STATUS.REJECTED
          ? `Your resort owner registration was rejected: ${req.user.ownerProfile?.rejectionReason || 'Contact admin'}`
          : 'Your resort owner account is pending admin approval.',
    });
  }

  next();
};

module.exports = {
  authorize,
  requireApprovedOwner,
};
