// ==============================================================================
// Unified Notification Orchestrator
// Persists in-app alerts in MongoDB, sends HTML emails (+ PDF invoices via PDFKit),
// and invokes extensible SMS/WhatsApp adapters (MSG91 / Twilio).
// ==============================================================================
const Notification = require('../models/Notification');
const User = require('../models/User');
const { ROLES } = require('../config/constants');
const env = require('../config/env');
const { sendEmail } = require('./emailService');
const { sendSms, sendWhatsApp } = require('./smsWhatsappService');
const { generateBookingInvoicePdf } = require('../utils/pdfInvoice');

const fmtDate = (d) =>
  new Date(d).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

const fmtInr = (amt) => `₹${Number(amt || 0).toLocaleString('en-IN')}`;

/**
 * Create a DB Notification and dispatch email (+ optional SMS/WhatsApp).
 */
const dispatchNotification = async ({
  recipientUser,
  recipientRole,
  type,
  title,
  message,
  emailSubject,
  emailHtml,
  attachments = [],
  relatedBooking,
  relatedResort,
  metadata = {},
}) => {
  if (!recipientUser?._id) return null;

  const notification = await Notification.create({
    recipient: recipientUser._id,
    recipientRole,
    type,
    title,
    message,
    relatedBooking,
    relatedResort,
    metadata,
    channels: {
      inApp: { sent: true, sentAt: new Date() },
    },
  });

  // Dispatch Email
  if (recipientUser.email) {
    const emailRes = await sendEmail({
      to: recipientUser.email,
      subject: emailSubject || title,
      html:
        emailHtml ||
        `<div style="font-family:sans-serif;max-width:600px;margin:auto;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden">
          <div style="background:#3E2723;color:#F5C451;padding:16px 24px"><h2 style="margin:0">One State Many Worlds</h2></div>
          <div style="padding:24px;color:#1f2937"><h3>${title}</h3><p>${message}</p></div>
        </div>`,
      text: message,
      attachments,
    });

    notification.channels.email = {
      sent: emailRes.sent,
      sentAt: emailRes.sent ? new Date() : undefined,
      error: emailRes.error || '',
    };
  }

  // Optional SMS / WhatsApp dispatch (if user opted in & provider configured)
  if (recipientUser.phone && recipientUser.notificationPreferences?.sms) {
    const smsRes = await sendSms({ phone: recipientUser.phone, message: `${title}: ${message}` });
    notification.channels.sms = {
      sent: smsRes.sent,
      provider: smsRes.provider,
      sentAt: smsRes.sent ? new Date() : undefined,
    };
  }

  if (recipientUser.phone && recipientUser.notificationPreferences?.whatsapp) {
    const waRes = await sendWhatsApp({ phone: recipientUser.phone, message: `${title}: ${message}` });
    notification.channels.whatsapp = {
      sent: waRes.sent,
      provider: waRes.provider,
      sentAt: waRes.sent ? new Date() : undefined,
    };
  }

  await notification.save();
  return notification;
};

/**
 * Fetch all active Admin users (falls back to adminNotificationEmail if needed).
 */
const getAdminUsers = async () => {
  return User.find({ role: ROLES.ADMIN, isActive: true }).select(
    'name email phone notificationPreferences'
  );
};

const notifyBookingRequestSubmitted = async (booking, resort) => {
  try {
    const [customer, owner, admins] = await Promise.all([
      User.findById(booking.customer),
      booking.owner ? User.findById(booking.owner) : Promise.resolve(null),
      getAdminUsers(),
    ]);

    const datesLabel = `${fmtDate(booking.checkInDate)} to ${fmtDate(booking.checkOutDate)}`;
    const stayName = resort?.name || 'Stay';
    const requestTitle = `New booking request at ${stayName}`;
    const staffMessage = `New booking request at ${stayName} (${booking.bookingCode}) — Guest: ${booking.guestDetails.name}, Phone: ${booking.guestDetails.phone}, Dates: ${datesLabel}, Guests: ${booking.guestsCount}. Dates are held pending admin price confirmation and approval.`;

    if (customer) {
      await dispatchNotification({
        recipientUser: customer,
        recipientRole: ROLES.CUSTOMER,
        type: 'BOOKING_REQUEST_SUBMITTED',
        title: `Booking Request Submitted: ${booking.bookingCode}`,
        message: `Your booking request ${booking.bookingCode} at ${stayName} for ${datesLabel} (${booking.guestsCount} guest${booking.guestsCount > 1 ? 's' : ''}) has been submitted. Price will be confirmed after admin approval.`,
        emailSubject: `Booking Request Submitted (${booking.bookingCode}) — ${stayName}`,
        relatedBooking: booking._id,
        relatedResort: resort?._id,
        metadata: {
          bookingCode: booking.bookingCode,
          dates: datesLabel,
          guestsCount: booking.guestsCount,
          paymentStatus: 'not_applicable',
        },
      });
    }

    if (owner) {
      await dispatchNotification({
        recipientUser: owner,
        recipientRole: ROLES.RESORT_OWNER,
        type: 'BOOKING_REQUEST_SUBMITTED',
        title: requestTitle,
        message: staffMessage,
        emailSubject: `${requestTitle} (${booking.bookingCode})`,
        relatedBooking: booking._id,
        relatedResort: resort?._id,
        metadata: {
          bookingCode: booking.bookingCode,
          guestName: booking.guestDetails.name,
          guestPhone: booking.guestDetails.phone,
          dates: datesLabel,
          guestsCount: booking.guestsCount,
        },
      });
    }

    for (const admin of admins) {
      await dispatchNotification({
        recipientUser: admin,
        recipientRole: ROLES.ADMIN,
        type: 'BOOKING_REQUEST_SUBMITTED',
        title: requestTitle,
        message: staffMessage,
        emailSubject: `${requestTitle} (${booking.bookingCode})`,
        relatedBooking: booking._id,
        relatedResort: resort?._id,
        metadata: {
          bookingCode: booking.bookingCode,
          guestName: booking.guestDetails.name,
          guestPhone: booking.guestDetails.phone,
          dates: datesLabel,
          guestsCount: booking.guestsCount,
        },
      });
    }

    if (admins.length === 0 && env.adminNotificationEmail) {
      await sendEmail({
        to: env.adminNotificationEmail,
        subject: `${requestTitle} (${booking.bookingCode})`,
        html: `<p>${staffMessage}</p>`,
        text: staffMessage,
      });
    }
  } catch (error) {
    console.error('[NotificationService] notifyBookingRequestSubmitted error:', error.message);
  }
};

/**
 * Notify Customer, Resort Owner, and Admins when a manual UPI booking
 * is submitted and awaiting admin approval.
 */
const notifyBookingSubmittedForApproval = async (booking, payment, resort, room) => {
  try {
    const [customer, owner, admins] = await Promise.all([
      User.findById(booking.customer),
      User.findById(booking.owner),
      getAdminUsers(),
    ]);

    const datesLabel = `${fmtDate(booking.checkInDate)} to ${fmtDate(booking.checkOutDate)}`;
    const totalStr = fmtInr(booking.priceBreakdown.totalAmount);

    if (customer) {
      await dispatchNotification({
        recipientUser: customer,
        recipientRole: ROLES.CUSTOMER,
        type: 'BOOKING_PENDING_APPROVAL',
        title: `Booking Pending Approval: ${booking.bookingCode}`,
        message: `Your booking ${booking.bookingCode} at ${resort?.name || 'Resort'} (${room?.name || 'Room'}) for ${datesLabel} (${totalStr}) is pending admin approval.`,
        emailSubject: `Booking Submitted (${booking.bookingCode}) — Pending Admin Approval`,
        relatedBooking: booking._id,
        relatedResort: resort?._id,
        metadata: {
          bookingCode: booking.bookingCode,
          totalAmount: booking.priceBreakdown.totalAmount,
          paymentStatus: payment?.status,
        },
      });
    }

    if (owner) {
      await dispatchNotification({
        recipientUser: owner,
        recipientRole: ROLES.RESORT_OWNER,
        type: 'BOOKING_PENDING_APPROVAL',
        title: `Booking Awaiting Approval: ${booking.bookingCode}`,
        message: `Guest ${booking.guestDetails.name} (${booking.guestDetails.phone}) submitted booking ${booking.bookingCode} for ${room?.name || 'Room'} (${datesLabel}, ${totalStr}). Room dates are held while awaiting admin approval.`,
        emailSubject: `Booking Awaiting Approval (${booking.bookingCode}) — ${resort?.name || 'One State Many Worlds'}`,
        relatedBooking: booking._id,
        relatedResort: resort?._id,
        metadata: {
          bookingCode: booking.bookingCode,
          guestName: booking.guestDetails.name,
          dates: datesLabel,
          totalAmount: booking.priceBreakdown.totalAmount,
        },
      });
    }

    const adminMsg = `Booking ${booking.bookingCode} at ${resort?.name || 'Resort'} by ${booking.guestDetails.name} (${booking.guestDetails.phone}) for ${datesLabel} (${totalStr}) needs admin approval.`;
    for (const admin of admins) {
      await dispatchNotification({
        recipientUser: admin,
        recipientRole: ROLES.ADMIN,
        type: 'BOOKING_PENDING_APPROVAL',
        title: `Approval Needed: ${booking.bookingCode}`,
        message: adminMsg,
        emailSubject: `Booking Needs Approval (${booking.bookingCode}) — ${resort?.name || 'One State Many Worlds'}`,
        relatedBooking: booking._id,
        relatedResort: resort?._id,
        metadata: {
          bookingCode: booking.bookingCode,
          totalAmount: booking.priceBreakdown.totalAmount,
        },
      });
    }

    if (admins.length === 0 && env.adminNotificationEmail) {
      await sendEmail({
        to: env.adminNotificationEmail,
        subject: `Booking Needs Approval (${booking.bookingCode})`,
        html: `<p>${adminMsg}</p>`,
        text: adminMsg,
      });
    }
  } catch (error) {
    console.error('[NotificationService] notifyBookingSubmittedForApproval error:', error.message);
  }
};

/**
 * Notify Customer (with PDF Invoice), Resort Owner, and Admins when an online
 * Razorpay or admin-approved booking is confirmed.
 */
const notifyBookingConfirmed = async (booking, payment, resort, room, { skipAdmin = false } = {}) => {
  try {
    const [customer, owner, admins] = await Promise.all([
      User.findById(booking.customer),
      User.findById(booking.owner),
      getAdminUsers(),
    ]);

    const pdfBuffer = await generateBookingInvoicePdf({ booking, resort, room, payment });
    const datesLabel = `${fmtDate(booking.checkInDate)} to ${fmtDate(booking.checkOutDate)}`;
    const totalStr = fmtInr(booking.priceBreakdown?.totalAmount ?? booking.amount);
    const roomLabel = room?.name
      ? `${room.name}${room.roomType ? ` (${room.roomType})` : ''}`
      : 'Requested stay';

    // 1. Customer notification + PDF invoice email
    if (customer) {
      await dispatchNotification({
        recipientUser: customer,
        recipientRole: ROLES.CUSTOMER,
        type: 'BOOKING_CONFIRMED',
        title: `Booking Confirmed: ${booking.bookingCode}`,
        message: booking.isBookingRequest
          ? `Your booking request ${booking.bookingCode} at ${resort?.name || 'Stay'} from ${datesLabel} is approved and confirmed! Confirmed rate: ${fmtInr(booking.priceBreakdown?.pricePerNight)}/night • Total: ${totalStr}.`
          : `Your stay at ${resort?.name || 'Resort'} (${roomLabel}) from ${datesLabel} is confirmed! Total paid: ${totalStr}.`,
        emailSubject: `Booking Confirmed (${booking.bookingCode}) — ${resort?.name || 'One State Many Worlds'}`,
        emailHtml: `
          <div style="font-family:sans-serif;max-width:620px;margin:auto;border:1px solid #e5e7eb;border-radius:10px;overflow:hidden">
            <div style="background:#3E2723;color:#F5C451;padding:20px 24px">
              <h2 style="margin:0">One State Many Worlds</h2>
              <p style="margin:4px 0 0;color:#F5EFE6;font-size:13px">Booking Confirmation & Tax Invoice Attached</p>
            </div>
            <div style="padding:24px;color:#1f2937">
              <p>Namaskara <strong>${booking.guestDetails.name}</strong>,</p>
              <p>Your reservation <strong>${booking.bookingCode}</strong> at <strong>${resort?.name}</strong> (${resort?.district}) is confirmed.</p>
              <ul>
                <li><strong>Room:</strong> ${roomLabel} × ${booking.roomsBooked}</li>
                <li><strong>Dates:</strong> ${datesLabel} (${booking.nights} nights)</li>
                <li><strong>Guests:</strong> ${booking.guestsCount}</li>
                <li><strong>Confirmed Total:</strong> ${totalStr} (Ref: ${payment?.razorpayPaymentId || booking.bookingCode})</li>
              </ul>
              <p>Your PDF confirmation and invoice are attached to this email.</p>
            </div>
          </div>`,
        attachments: [
          {
            filename: `One-State-Many-Worlds-Invoice-${booking.bookingCode}.pdf`,
            content: pdfBuffer,
            contentType: 'application/pdf',
          },
        ],
        relatedBooking: booking._id,
        relatedResort: resort?._id,
        metadata: { bookingCode: booking.bookingCode, totalAmount: booking.priceBreakdown?.totalAmount ?? booking.amount },
      });
    }

    // 2. Resort Owner alert (guest name, phone, dates, room type, guests, amount)
    if (owner) {
      const ownerMsg = `New confirmed booking ${booking.bookingCode} — Guest: ${booking.guestDetails.name} (${booking.guestDetails.phone}), Room: ${roomLabel} × ${booking.roomsBooked}, Guests: ${booking.guestsCount}, Dates: ${datesLabel}, Total: ${totalStr} (Your Payout: ${fmtInr(booking.priceBreakdown?.ownerPayout)}).`;

      await dispatchNotification({
        recipientUser: owner,
        recipientRole: ROLES.RESORT_OWNER,
        type: 'BOOKING_CONFIRMED',
        title: `New Booking: ${booking.bookingCode} (${resort?.name})`,
        message: ownerMsg,
        emailSubject: `New Confirmed Booking ${booking.bookingCode} — ${booking.guestDetails.name}`,
        relatedBooking: booking._id,
        relatedResort: resort?._id,
        metadata: {
          bookingCode: booking.bookingCode,
          guestName: booking.guestDetails.name,
          guestPhone: booking.guestDetails.phone,
          dates: datesLabel,
          roomType: roomLabel,
          guestsCount: booking.guestsCount,
          amount: booking.priceBreakdown?.totalAmount ?? booking.amount,
          ownerPayout: booking.priceBreakdown?.ownerPayout,
        },
      });
    }

    // 3. Admin alerts (full booking + payment breakdown)
    if (!skipAdmin) {
      const adminMsg = `Booking ${booking.bookingCode} confirmed at ${resort?.name} (${resort?.district}). Guest: ${booking.guestDetails.name} (${booking.guestDetails.phone}), Dates: ${datesLabel}, Total: ${totalStr}, Commission (${booking.priceBreakdown.commissionPercent}%): ${fmtInr(booking.priceBreakdown.platformCommission)}, Payment ID: ${payment?.razorpayPaymentId || payment?.razorpayOrderId}.`;

      for (const admin of admins) {
        await dispatchNotification({
          recipientUser: admin,
          recipientRole: ROLES.ADMIN,
          type: 'BOOKING_CONFIRMED',
          title: `Booking Confirmed: ${booking.bookingCode}`,
          message: adminMsg,
          relatedBooking: booking._id,
          relatedResort: resort?._id,
          metadata: {
            bookingCode: booking.bookingCode,
            paymentId: payment?.razorpayPaymentId,
            totalAmount: booking.priceBreakdown.totalAmount,
            platformCommission: booking.priceBreakdown.platformCommission,
          },
        });
      }

      if (admins.length === 0 && env.adminNotificationEmail) {
        await sendEmail({
          to: env.adminNotificationEmail,
          subject: `Booking Confirmed: ${booking.bookingCode}`,
          html: `<p>${adminMsg}</p>`,
        });
      }
    }
  } catch (error) {
    console.error('[NotificationService] notifyBookingConfirmed error:', error.message);
  }
};

/**
 * Notify Customer, Owner, and Admins on "Pay at Property" booking.
 */
const notifyPayAtPropertyBooking = async (booking, resort, room) => {
  try {
    const [customer, owner, admins] = await Promise.all([
      User.findById(booking.customer),
      User.findById(booking.owner),
      getAdminUsers(),
    ]);

    const datesLabel = `${fmtDate(booking.checkInDate)} to ${fmtDate(booking.checkOutDate)}`;
    const totalStr = fmtInr(booking.priceBreakdown.totalAmount);

    const pdfBuffer = await generateBookingInvoicePdf({
      booking,
      resort,
      room,
      payment: { status: 'pay_at_property' },
    });

    if (customer) {
      await dispatchNotification({
        recipientUser: customer,
        recipientRole: ROLES.CUSTOMER,
        type: 'BOOKING_PAY_AT_PROPERTY',
        title: `Reservation Confirmed (Pay at Property): ${booking.bookingCode}`,
        message: `Your stay at ${resort?.name} (${room?.name}) from ${datesLabel} is reserved. Please pay ${totalStr} at the property upon check-in.`,
        attachments: [
          {
            filename: `One-State-Many-Worlds-Reservation-${booking.bookingCode}.pdf`,
            content: pdfBuffer,
            contentType: 'application/pdf',
          },
        ],
        relatedBooking: booking._id,
        relatedResort: resort?._id,
      });
    }

    if (owner) {
      await dispatchNotification({
        recipientUser: owner,
        recipientRole: ROLES.RESORT_OWNER,
        type: 'BOOKING_PAY_AT_PROPERTY',
        title: `Pay-at-Property Booking: ${booking.bookingCode}`,
        message: `Guest: ${booking.guestDetails.name} (${booking.guestDetails.phone}), Room: ${room?.name} (${room?.roomType}) × ${booking.roomsBooked}, Guests: ${booking.guestsCount}, Dates: ${datesLabel}, Collect at Property: ${totalStr}.`,
        relatedBooking: booking._id,
        relatedResort: resort?._id,
      });
    }

    for (const admin of admins) {
      await dispatchNotification({
        recipientUser: admin,
        recipientRole: ROLES.ADMIN,
        type: 'BOOKING_PAY_AT_PROPERTY',
        title: `Pay-at-Property Booking: ${booking.bookingCode}`,
        message: `${resort?.name} booked by ${booking.guestDetails.name} (${booking.guestDetails.phone}) for ${datesLabel}. Amount due at property: ${totalStr}.`,
        relatedBooking: booking._id,
        relatedResort: resort?._id,
      });
    }
  } catch (error) {
    console.error('[NotificationService] notifyPayAtPropertyBooking error:', error.message);
  }
};

/**
 * Notify Customer, Owner, and Admins on booking cancellation.
 */
const notifyBookingCancelled = async (booking, refundInfo) => {
  try {
    const [customer, owner, admins] = await Promise.all([
      User.findById(booking.customer),
      User.findById(booking.owner),
      getAdminUsers(),
    ]);

    const refundText =
      refundInfo?.refundAmount > 0
        ? `Refund of ${fmtInr(refundInfo.refundAmount)} initiated (${refundInfo.policyApplied}).`
        : `${refundInfo?.policyApplied || 'No refund applicable'}.`;

    if (customer) {
      await dispatchNotification({
        recipientUser: customer,
        recipientRole: ROLES.CUSTOMER,
        type: 'BOOKING_CANCELLED',
        title: `Booking Cancelled: ${booking.bookingCode}`,
        message: `Your booking at ${booking.resort?.name || 'resort'} has been cancelled. ${refundText}`,
        relatedBooking: booking._id,
        relatedResort: booking.resort?._id,
      });
    }

    if (owner) {
      await dispatchNotification({
        recipientUser: owner,
        recipientRole: ROLES.RESORT_OWNER,
        type: 'BOOKING_CANCELLED',
        title: `Booking Cancelled: ${booking.bookingCode}`,
        message: `Guest ${booking.guestDetails?.name} cancelled booking ${booking.bookingCode} (${fmtDate(booking.checkInDate)} – ${fmtDate(booking.checkOutDate)}). Rooms released.`,
        relatedBooking: booking._id,
        relatedResort: booking.resort?._id,
      });
    }

    for (const admin of admins) {
      await dispatchNotification({
        recipientUser: admin,
        recipientRole: ROLES.ADMIN,
        type: 'BOOKING_CANCELLED',
        title: `Booking Cancelled: ${booking.bookingCode}`,
        message: `Booking ${booking.bookingCode} cancelled. ${refundText}`,
        relatedBooking: booking._id,
        relatedResort: booking.resort?._id,
      });
    }
  } catch (error) {
    console.error('[NotificationService] notifyBookingCancelled error:', error.message);
  }
};

/**
 * Notify Customer (with reason) and Resort Owner when an Admin rejects a pending booking.
 */
const notifyBookingRejected = async (booking, reason, resort, room) => {
  try {
    const [customer, owner] = await Promise.all([
      User.findById(booking.customer),
      User.findById(booking.owner),
    ]);

    const datesLabel = `${fmtDate(booking.checkInDate)} to ${fmtDate(booking.checkOutDate)}`;
    const reasonText = reason || 'Rejected by admin';

    if (customer) {
      await dispatchNotification({
        recipientUser: customer,
        recipientRole: ROLES.CUSTOMER,
        type: 'BOOKING_REJECTED',
        title: `Booking Rejected: ${booking.bookingCode}`,
        message: `Your booking ${booking.bookingCode} at ${resort?.name || 'Stay'} (${room?.name || 'Requested stay'}, ${datesLabel}) was rejected. Reason: ${reasonText}`,
        emailSubject: `Booking Rejected (${booking.bookingCode}) — ${resort?.name || 'One State Many Worlds'}`,
        relatedBooking: booking._id,
        relatedResort: resort?._id || booking.resort,
        metadata: { bookingCode: booking.bookingCode, reason: reasonText },
      });
    }

    if (owner) {
      await dispatchNotification({
        recipientUser: owner,
        recipientRole: ROLES.RESORT_OWNER,
        type: 'BOOKING_REJECTED',
        title: `Booking Rejected: ${booking.bookingCode}`,
        message: `Pending booking ${booking.bookingCode} for ${booking.guestDetails?.name || 'Guest'} (${datesLabel}) was rejected by admin (${reasonText}). Room dates have been released.`,
        emailSubject: `Pending Booking Rejected (${booking.bookingCode}) — ${resort?.name || 'One State Many Worlds'}`,
        relatedBooking: booking._id,
        relatedResort: resort?._id || booking.resort,
        metadata: { bookingCode: booking.bookingCode, reason: reasonText },
      });
    }
  } catch (error) {
    console.error('[NotificationService] notifyBookingRejected error:', error.message);
  }
};

/**
 * Notify Customer and Resort Owner when a pending booking auto-cancels after PENDING_APPROVAL_HOURS.
 */
const notifyPendingBookingExpired = async (booking, resort, room, hours) => {
  try {
    const [customer, owner] = await Promise.all([
      User.findById(booking.customer),
      User.findById(booking.owner),
    ]);

    const datesLabel = `${fmtDate(booking.checkInDate)} to ${fmtDate(booking.checkOutDate)}`;
    const windowLabel = `${hours} hour${hours === 1 ? '' : 's'}`;

    if (customer) {
      await dispatchNotification({
        recipientUser: customer,
        recipientRole: ROLES.CUSTOMER,
        type: 'BOOKING_EXPIRED',
        title: `Booking Auto-Cancelled: ${booking.bookingCode}`,
        message: `Your pending booking ${booking.bookingCode} at ${resort?.name || 'Stay'} (${room?.name || 'Requested stay'}, ${datesLabel}) was automatically cancelled because admin approval was not completed within ${windowLabel}.`,
        emailSubject: `Booking Auto-Cancelled (${booking.bookingCode}) — ${resort?.name || 'One State Many Worlds'}`,
        relatedBooking: booking._id,
        relatedResort: resort?._id || booking.resort,
      });
    }

    if (owner) {
      await dispatchNotification({
        recipientUser: owner,
        recipientRole: ROLES.RESORT_OWNER,
        type: 'BOOKING_EXPIRED',
        title: `Pending Booking Expired: ${booking.bookingCode}`,
        message: `Pending booking ${booking.bookingCode} by ${booking.guestDetails?.name || 'Guest'} (${datesLabel}) was auto-cancelled after ${windowLabel} without admin approval. Room dates have been released.`,
        emailSubject: `Pending Booking Auto-Cancelled (${booking.bookingCode}) — ${resort?.name || 'One State Many Worlds'}`,
        relatedBooking: booking._id,
        relatedResort: resort?._id || booking.resort,
      });
    }
  } catch (error) {
    console.error('[NotificationService] notifyPendingBookingExpired error:', error.message);
  }
};

/**
 * Notify Customer, Owner, and Admins when Admin processes a refund.
 */
const notifyBookingRefunded = async (booking, payment) => {
  try {
    const [customer, owner, admins] = await Promise.all([
      User.findById(booking.customer),
      User.findById(booking.owner),
      getAdminUsers(),
    ]);

    const msg = `Refund of ${fmtInr(payment.refundAmount)} processed for booking ${booking.bookingCode} (Refund Ref: ${payment.refundId}).`;

    if (customer) {
      await dispatchNotification({
        recipientUser: customer,
        recipientRole: ROLES.CUSTOMER,
        type: 'BOOKING_REFUNDED',
        title: `Refund Processed: ${booking.bookingCode}`,
        message: msg,
        relatedBooking: booking._id,
        relatedResort: booking.resort,
      });
    }
    if (owner) {
      await dispatchNotification({
        recipientUser: owner,
        recipientRole: ROLES.RESORT_OWNER,
        type: 'BOOKING_REFUNDED',
        title: `Booking Refunded: ${booking.bookingCode}`,
        message: msg,
        relatedBooking: booking._id,
        relatedResort: booking.resort,
      });
    }
    for (const admin of admins) {
      await dispatchNotification({
        recipientUser: admin,
        recipientRole: ROLES.ADMIN,
        type: 'BOOKING_REFUNDED',
        title: `Refund Logged: ${booking.bookingCode}`,
        message: msg,
        relatedBooking: booking._id,
        relatedResort: booking.resort,
      });
    }
  } catch (error) {
    console.error('[NotificationService] notifyBookingRefunded error:', error.message);
  }
};

/**
 * Notify Admins when a new Resort Owner registers or submits a new Resort.
 */
const notifyOwnerRegistered = async (ownerUser) => {
  try {
    const admins = await getAdminUsers();
    for (const admin of admins) {
      await dispatchNotification({
        recipientUser: admin,
        recipientRole: ROLES.ADMIN,
        type: 'OWNER_REGISTERED',
        title: `New Resort Owner Registration: ${ownerUser.ownerProfile?.businessName || ownerUser.name}`,
        message: `${ownerUser.name} (${ownerUser.email}, ${ownerUser.phone}) registered as a Resort Owner in ${ownerUser.ownerProfile?.district || 'Karnataka'} and awaits approval.`,
      });
    }
  } catch (error) {
    console.error('[NotificationService] notifyOwnerRegistered error:', error.message);
  }
};

const notifyOwnerReviewed = async (ownerUser, status) => {
  try {
    await dispatchNotification({
      recipientUser: ownerUser,
      recipientRole: ROLES.RESORT_OWNER,
      type: status === 'approved' ? 'OWNER_APPROVED' : 'OWNER_REJECTED',
      title: `Resort Owner Account ${status === 'approved' ? 'Approved' : 'Rejected'}`,
      message:
        status === 'approved'
          ? 'Congratulations! Your resort owner account has been approved. You can now list properties and manage rooms.'
          : `Your resort owner registration was rejected: ${ownerUser.ownerProfile?.rejectionReason || 'Contact admin'}.`,
    });
  } catch (error) {
    console.error('[NotificationService] notifyOwnerReviewed error:', error.message);
  }
};

const notifyResortRegistered = async (resort, ownerUser) => {
  try {
    const admins = await getAdminUsers();
    for (const admin of admins) {
      await dispatchNotification({
        recipientUser: admin,
        recipientRole: ROLES.ADMIN,
        type: 'RESORT_REGISTERED',
        title: `New Resort Pending Approval: ${resort.name}`,
        message: `${ownerUser.name} submitted "${resort.name}" in ${resort.district} (${resort.region}) for listing approval.`,
        relatedResort: resort._id,
      });
    }
  } catch (error) {
    console.error('[NotificationService] notifyResortRegistered error:', error.message);
  }
};

const notifyResortReviewed = async (resort, status) => {
  try {
    const ownerUser = resort.owner?._id ? resort.owner : await User.findById(resort.owner);
    if (!ownerUser) return;

    await dispatchNotification({
      recipientUser: ownerUser,
      recipientRole: ROLES.RESORT_OWNER,
      type: status === 'approved' ? 'RESORT_APPROVED' : 'RESORT_REJECTED',
      title: `Resort ${status === 'approved' ? 'Approved' : 'Rejected'}: ${resort.name}`,
      message:
        status === 'approved'
          ? `Your property "${resort.name}" is now live on One State Many Worlds and accepting bookings!`
          : `Your property "${resort.name}" was rejected: ${resort.rejectionReason || 'Please update details'}.`,
      relatedResort: resort._id,
    });
  } catch (error) {
    console.error('[NotificationService] notifyResortReviewed error:', error.message);
  }
};

const notifyClaimRequested = async (resort, ownerUser) => {
  try {
    const admins = await getAdminUsers();
    for (const admin of admins) {
      await dispatchNotification({
        recipientUser: admin,
        recipientRole: ROLES.ADMIN,
        type: 'CLAIM_REQUESTED',
        title: `Property Claim Request: ${resort.name}`,
        message: `${ownerUser.name} (${ownerUser.email}) requested ownership of listed stay "${resort.name}" in ${resort.district}.`,
        relatedResort: resort._id,
      });
    }
  } catch (error) {
    console.error('[NotificationService] notifyClaimRequested error:', error.message);
  }
};

const notifyClaimReviewed = async (resort, ownerUser, status, reason = '') => {
  try {
    if (!ownerUser) return;
    await dispatchNotification({
      recipientUser: ownerUser,
      recipientRole: ROLES.RESORT_OWNER,
      type: 'CLAIM_REVIEWED',
      title: `Property Claim ${status === 'approved' ? 'Approved' : 'Rejected'}: ${resort.name}`,
      message:
        status === 'approved'
          ? `Your claim for "${resort.name}" is approved! It is now partnered and bookable — add rooms/rates in My Resorts.`
          : `Your claim for "${resort.name}" was rejected: ${reason || 'Could not verify ownership'}.`,
      relatedResort: resort._id,
    });
  } catch (error) {
    console.error('[NotificationService] notifyClaimReviewed error:', error.message);
  }
};

const notifyEnquiryReceived = async (enquiry, resort) => {
  try {
    const isStay = enquiry.type === 'stay_enquiry' || Boolean(resort || enquiry.resortName);
    const label = resort?.name || enquiry.resortName || enquiry.subject || 'General Travel Desk';
    const admins = await getAdminUsers();
    const msg = `${isStay ? 'Stay enquiry' : 'Contact enquiry'} from ${enquiry.name || 'Visitor'} (${enquiry.email}${enquiry.phone ? `, ${enquiry.phone}` : ''}) regarding "${label}": ${enquiry.message || enquiry.subject}`;

    for (const admin of admins) {
      await dispatchNotification({
        recipientUser: admin,
        recipientRole: ROLES.ADMIN,
        type: isStay ? 'STAY_ENQUIRY' : 'NEW_ENQUIRY',
        title: `New Enquiry: ${label}`,
        message: msg,
        emailSubject: `New Enquiry (${label}) — One State Many Worlds`,
        relatedResort: resort?._id,
        metadata: {
          enquiryId: String(enquiry._id),
          enquiryType: enquiry.type,
          senderEmail: enquiry.email,
        },
      });
    }
    if (admins.length === 0 && env.adminNotificationEmail) {
      await sendEmail({
        to: env.adminNotificationEmail,
        subject: `New Enquiry: ${label}`,
        html: `<p>${msg}</p>`,
        text: msg,
      });
    }

    // Confirm receipt to customer (email + in-app notification if registered)
    if (enquiry.email) {
      const confirmTitle = 'Enquiry Received — One State Many Worlds';
      const confirmMsg = isStay
        ? `Namaskara ${enquiry.name || 'Traveler'}, we have received your enquiry for "${label}". Our team will get back to you shortly.`
        : `Namaskara ${enquiry.name || 'Traveler'}, we have received your enquiry ("${enquiry.subject || 'Travel Enquiry'}"). Our Karnataka travel desk will respond soon.`;

      await sendEmail({
        to: enquiry.email,
        subject: confirmTitle,
        html: `<p>${confirmMsg}</p>`,
        text: confirmMsg,
      });

      const registeredUser = await User.findOne({ email: String(enquiry.email).trim().toLowerCase() }).select(
        '_id role'
      );
      if (registeredUser) {
        await Notification.create({
          recipient: registeredUser._id,
          recipientRole: registeredUser.role || ROLES.CUSTOMER,
          type: 'ENQUIRY_RECEIVED',
          title: 'Enquiry Received',
          message: confirmMsg,
          relatedResort: resort?._id,
          channels: { inApp: { sent: true, sentAt: new Date() } },
        });
      }
    }
  } catch (error) {
    console.error('[NotificationService] notifyEnquiryReceived error:', error.message);
  }
};

const notifyReviewModeration = async ({ review, action, actorUser, reason = '', targetName = '' }) => {
  try {
    const admins = await getAdminUsers();
    if (action === 'flagged' || action === 'reported') {
      const title =
        action === 'flagged'
          ? `Review Flagged for Moderation`
          : `Review Reported by ${actorUser?.name || 'User'}`;
      const msg =
        action === 'flagged'
          ? `A review for "${targetName || 'Stay/Place'}" contained flagged words (${(review.flaggedWords || []).join(', ')}) and was held from publishing.`
          : `${actorUser?.name || 'A user'} reported review #${review._id}: "${reason || 'Inappropriate content'}".`;

      for (const admin of admins) {
        await dispatchNotification({
          recipientUser: admin,
          recipientRole: ROLES.ADMIN,
          type: action === 'flagged' ? 'REVIEW_FLAGGED' : 'REVIEW_REPORTED',
          title,
          message: msg,
          relatedResort: review.resort || undefined,
          metadata: { reviewId: String(review._id), reason },
        });
      }
    } else if (action === 'deleted' && review?.user) {
      const author = await User.findById(review.user);
      if (author) {
        await dispatchNotification({
          recipientUser: author,
          recipientRole: author.role || ROLES.CUSTOMER,
          type: 'REVIEW_REMOVED',
          title: 'Your review was removed by moderation',
          message: `Your review for "${targetName || 'One State Many Worlds'}" was removed.${reason ? ` Reason: ${reason}` : ''}`,
          relatedResort: review.resort || undefined,
        });
      }
    }
  } catch (error) {
    console.error('[NotificationService] notifyReviewModeration error:', error.message);
  }
};

module.exports = {
  dispatchNotification,
  notifyBookingRequestSubmitted,
  notifyBookingSubmittedForApproval,
  notifyBookingConfirmed,
  notifyBookingRejected,
  notifyPendingBookingExpired,
  notifyPayAtPropertyBooking,
  notifyBookingCancelled,
  notifyBookingRefunded,
  notifyOwnerRegistered,
  notifyOwnerReviewed,
  notifyResortRegistered,
  notifyResortReviewed,
  notifyClaimRequested,
  notifyClaimReviewed,
  notifyEnquiryReceived,
  notifyStayEnquiry: notifyEnquiryReceived,
  notifyReviewModeration,
};
