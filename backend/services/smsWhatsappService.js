// ==============================================================================
// SMS & WhatsApp Extensible Adapter (MSG91 / Twilio Ready)
// Structured so SMS and WhatsApp alerts can be enabled via .env without
// changing any controller or notification business logic.
// ==============================================================================
const env = require('../config/env');

/**
 * Send SMS notification (supports 'msg91' or 'twilio' when configured).
 */
const sendSms = async ({ phone, message, templateVariables = {} }) => {
  if (!phone) return { sent: false, provider: 'none' };

  if (env.smsProvider === 'msg91' && env.msg91AuthKey) {
    // Ready-to-activate MSG91 Flow API integration
    const response = await fetch('https://control.msg91.com/api/v5/flow/', {
      method: 'POST',
      headers: {
        authkey: env.msg91AuthKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        template_id: env.msg91TemplateId,
        recipients: [{ mobiles: `91${phone}`, ...templateVariables }],
      }),
    });
    return { sent: response.ok, provider: 'msg91' };
  }

  if (env.smsProvider === 'twilio' && env.twilioAccountSid && env.twilioAuthToken) {
    // Ready-to-activate Twilio REST API integration
    const auth = Buffer.from(`${env.twilioAccountSid}:${env.twilioAuthToken}`).toString('base64');
    const params = new URLSearchParams({
      To: `+91${phone}`,
      From: env.twilioWhatsappFrom || '',
      Body: message,
    });
    const response = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${env.twilioAccountSid}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params,
      }
    );
    return { sent: response.ok, provider: 'twilio' };
  }

  return { sent: false, provider: 'none' };
};

/**
 * Send WhatsApp notification (Twilio WhatsApp / MSG91 WhatsApp extensible hook).
 */
const sendWhatsApp = async ({ phone, message }) => {
  if (!phone || !env.twilioAccountSid || !env.twilioAuthToken || !env.twilioWhatsappFrom) {
    return { sent: false, provider: 'none' };
  }

  const auth = Buffer.from(`${env.twilioAccountSid}:${env.twilioAuthToken}`).toString('base64');
  const params = new URLSearchParams({
    To: `whatsapp:+91${phone}`,
    From: env.twilioWhatsappFrom,
    Body: message,
  });

  const response = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${env.twilioAccountSid}/Messages.json`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params,
    }
  );
  return { sent: response.ok, provider: 'twilio_whatsapp' };
};

module.exports = {
  sendSms,
  sendWhatsApp,
};
