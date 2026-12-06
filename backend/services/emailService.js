// ==============================================================================
// Email Delivery Service
// Uses Nodemailer SMTP (or optional Resend API when EMAIL_PROVIDER=resend).
// Gracefully logs email payloads in development if SMTP credentials aren't set.
// ==============================================================================
const nodemailer = require('nodemailer');
const env = require('../config/env');

let cachedTransporter = null;

const isSmtpConfigured = () =>
  Boolean(
    env.smtpHost &&
      env.smtpUser &&
      env.smtpPass &&
      !env.smtpUser.includes('your_smtp_username')
  );

const getTransporter = () => {
  if (cachedTransporter) return cachedTransporter;
  if (!isSmtpConfigured()) return null;

  cachedTransporter = nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpSecure,
    auth: {
      user: env.smtpUser,
      pass: env.smtpPass,
    },
  });

  return cachedTransporter;
};

/**
 * Send an HTML email with optional file attachments (e.g., PDF invoice).
 */
const sendEmail = async ({ to, subject, html, text, attachments = [] }) => {
  if (!to) return { sent: false, error: 'Recipient email missing' };

  try {
    // Optional Resend REST API integration
    if (env.emailProvider === 'resend' && env.resendApiKey && !env.resendApiKey.includes('your_resend')) {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: env.emailFrom,
          to: [to],
          subject,
          html,
          attachments: attachments.map((a) => ({
            filename: a.filename,
            content: Buffer.isBuffer(a.content) ? a.content.toString('base64') : a.content,
          })),
        }),
      });

      if (!response.ok) {
        const errBody = await response.text();
        throw new Error(`Resend HTTP ${response.status}: ${errBody}`);
      }
      return { sent: true, provider: 'resend' };
    }

    const transporter = getTransporter();
    if (!transporter) {
      // Safe non-crashing log in local development before SMTP keys are supplied
      if (env.nodeEnv !== 'test') {
        console.log(`[Email:DevLog] To: ${to} | Subject: ${subject} | Attachments: ${attachments.length}`);
      }
      return { sent: false, error: 'SMTP credentials not configured (logged in console)' };
    }

    await transporter.sendMail({
      from: env.emailFrom,
      to,
      subject,
      text: text || subject,
      html,
      attachments,
    });

    return { sent: true, provider: 'nodemailer' };
  } catch (error) {
    console.error(`[Email] Failed to send to ${to}:`, error.message);
    return { sent: false, error: error.message };
  }
};

module.exports = {
  sendEmail,
};
