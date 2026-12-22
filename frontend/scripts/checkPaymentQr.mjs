// ==============================================================================
// Build-time Safety Check: Verify Checkout QR is a Safe Dummy Image
// Fails the build if frontend/public/payment-qr.png decodes to a UPI link,
// UPI ID, email/at-sign, URL, or phone number, or if a payment-qr.jpg exists.
// ==============================================================================
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { PNG } from 'pngjs';
import jsQR from 'jsqr';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDir = path.resolve(__dirname, '..', 'public');
const qrPngPath = path.join(publicDir, 'payment-qr.png');

const forbiddenCopies = ['payment-qr.jpg', 'payment-qr.jpeg'];
for (const name of forbiddenCopies) {
  const fullPath = path.join(publicDir, name);
  if (fs.existsSync(fullPath)) {
    console.error(`[checkPaymentQr] FAIL: Forbidden file found: frontend/public/${name}. Remove it and keep only the dummy payment-qr.png.`);
    process.exit(1);
  }
}

if (!fs.existsSync(qrPngPath)) {
  console.error('[checkPaymentQr] FAIL: frontend/public/payment-qr.png is missing.');
  process.exit(1);
}

const buffer = fs.readFileSync(qrPngPath);
const png = PNG.sync.read(buffer);
const decoded = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);

if (!decoded || !decoded.data) {
  console.error('[checkPaymentQr] FAIL: Could not decode a QR code from frontend/public/payment-qr.png.');
  process.exit(1);
}

const text = decoded.data.trim();
const lower = text.toLowerCase();

const checks = [
  { failed: lower.startsWith('upi:') || lower.includes('upi:'), reason: 'contains "upi:"' },
  { failed: lower.includes('pa='), reason: 'contains "pa="' },
  { failed: text.includes('@'), reason: 'contains "@"' },
  { failed: /https?:\/\//i.test(text) || /www\./i.test(text), reason: 'contains a URL' },
  { failed: /(?:\+?\d[\s\-]?){7,}/.test(text), reason: 'contains digits that look like a phone number' },
];

for (const check of checks) {
  if (check.failed) {
    console.error(`[checkPaymentQr] FAIL: frontend/public/payment-qr.png ${check.reason}. Refusing to continue.`);
    process.exit(1);
  }
}

console.log(`[checkPaymentQr] PASS: frontend/public/payment-qr.png (${png.width}x${png.height} px) decoded to: "${text}"`);
