// ==============================================================================
// Razorpay Payment Service
// Handles Test-Mode Razorpay Order creation, HMAC-SHA256 server-side signature
// verification, Webhook signature verification, and Refunds.
// ==============================================================================
const crypto = require('crypto');
const Razorpay = require('razorpay');
const env = require('../config/env');

const isRazorpayConfigured = () =>
  Boolean(
    env.razorpayKeyId &&
      env.razorpayKeySecret &&
      !env.razorpayKeyId.includes('your_key_id') &&
      !env.razorpayKeySecret.includes('your_razorpay_key_secret')
  );

const getRazorpayClient = () => {
  if (!isRazorpayConfigured()) return null;
  return new Razorpay({
    key_id: env.razorpayKeyId,
    key_secret: env.razorpayKeySecret,
  });
};

const getEffectiveSecret = () => {
  if (isRazorpayConfigured()) return env.razorpayKeySecret;
  // Development-only fallback secret when Razorpay test credentials aren't filled yet
  return 'dev_razorpay_test_secret';
};

/**
 * Create a Razorpay Order for server-calculated INR amount.
 */
const createRazorpayOrder = async ({ amountInr, receipt, notes = {} }) => {
  const amountPaise = Math.round(amountInr * 100);
  const client = getRazorpayClient();

  if (client) {
    const order = await client.orders.create({
      amount: amountPaise,
      currency: 'INR',
      receipt,
      notes,
    });
    return {
      orderId: order.id,
      amountPaise: order.amount,
      currency: order.currency,
      keyId: env.razorpayKeyId,
      mockMode: false,
    };
  }

  if (env.nodeEnv === 'production') {
    throw new Error('Razorpay credentials are not configured in production.');
  }

  // Test simulation fallback for local development without live Razorpay keys
  const mockOrderId = `order_test_${crypto.randomBytes(6).toString('hex')}`;
  return {
    orderId: mockOrderId,
    amountPaise,
    currency: 'INR',
    keyId: env.razorpayKeyId || 'rzp_test_dev_placeholder',
    mockMode: true,
  };
};

/**
 * Verify Razorpay checkout signature using HMAC-SHA256.
 */
const verifyPaymentSignature = ({ orderId, paymentId, signature }) => {
  if (!orderId || !paymentId || !signature) return false;
  const secret = getEffectiveSecret();
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(String(signature), 'utf8');
  if (expectedBuf.length !== actualBuf.length) return false;

  return crypto.timingSafeEqual(expectedBuf, actualBuf);
};

/**
 * Verify Razorpay Webhook X-Razorpay-Signature against raw request payload.
 */
const verifyWebhookSignature = (rawBody, signatureHeader) => {
  const webhookSecret = env.razorpayWebhookSecret || getEffectiveSecret();
  if (!rawBody || !signatureHeader || !webhookSecret) return false;

  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(String(signatureHeader), 'utf8');
  if (expectedBuf.length !== actualBuf.length) return false;

  return crypto.timingSafeEqual(expectedBuf, actualBuf);
};

/**
 * Issue a full or partial refund through Razorpay (or simulated dev refund).
 */
const initiateRazorpayRefund = async ({ razorpayPaymentId, amountInr, notes = {} }) => {
  const amountPaise = Math.round(amountInr * 100);
  if (amountPaise <= 0) {
    return { refundId: null, status: 'no_refund_applicable' };
  }

  const client = getRazorpayClient();
  if (client && razorpayPaymentId && !razorpayPaymentId.startsWith('pay_test_')) {
    const refund = await client.payments.refund(razorpayPaymentId, {
      amount: amountPaise,
      notes,
    });
    return {
      refundId: refund.id,
      status: refund.status || 'processed',
      mockMode: false,
    };
  }

  return {
    refundId: `rfnd_test_${crypto.randomBytes(5).toString('hex')}`,
    status: 'processed',
    mockMode: true,
  };
};

module.exports = {
  isRazorpayConfigured,
  createRazorpayOrder,
  verifyPaymentSignature,
  verifyWebhookSignature,
  initiateRazorpayRefund,
};
