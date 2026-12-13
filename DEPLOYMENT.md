# One State Many Worlds — Deployment Guide (MongoDB Atlas + Render + Vercel)

This guide walks through deploying **One State Many Worlds** with **MongoDB Atlas** (database), **Render** (Node/Express backend API), and **Vercel** (React/Vite frontend SPA).

---

## 1. MongoDB Atlas Setup

1. Sign in to [MongoDB Atlas](https://www.mongodb.com/atlas) and create a new project and cluster (e.g. free **M0** tier in an India region such as `ap-south-1` Mumbai).
2. Under **Database Access**, create a dedicated database user with **Read and write to any database** permissions and save the password securely.
3. Under **Network Access**, add Render's outbound IP ranges (or `0.0.0.0/0` during initial setup).
4. Click **Connect → Drivers → Node.js** and copy your SRV connection string (ensure the database name, e.g. `/karnataka_yatra`, is included before `?retryWrites=true`). Use this string as `MONGODB_URI` on Render.

---

## 2. Backend Deployment on Render

1. Push this repository to your private GitHub repo (`https://github.com/Ananya-Pavate/karnataka-yatra`).
2. In [Render](https://dashboard.render.com/), click **New + → Web Service** and connect the repository.
3. Configure the service settings:
   - **Root Directory**: `backend`
   - **Runtime**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/api/health`
4. Add the required backend environment variables listed in Section 4 below (`NODE_ENV`, `MONGODB_URI`, `JWT_SECRET`, `CLIENT_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, etc.).
   - Note: `app.set('trust proxy', 1)` is enabled so rate-limiting and `secure` + `sameSite: 'none'` refresh cookies work properly behind Render's TLS proxy.
   - Note: If any of `JWT_SECRET`, `MONGODB_URI`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, or `CLIENT_URL` is missing or left as a placeholder, the server exits immediately on startup with a clear error message.
5. Deploy the service and verify `https://<your-render-service>.onrender.com/api/health` returns `200 OK`.
6. **Seed Initial Data**:
   - Open the **Shell** tab on Render (or set a one-time run command) and execute:
     ```bash
     npm run seed
     ```
   - In production, `npm run seed` always upserts the 199 Karnataka destinations, packages, stories, festivals, and the admin account from `ADMIN_EMAIL` / `ADMIN_PASSWORD`.
   - If you want sample stays plus demo owner/customer accounts created in a demo deployment, set `ALLOW_SAMPLE_DATA=true` along with `OWNER_EMAIL` and `OWNER_PASSWORD` (and optional `CUSTOMER_EMAIL` / `CUSTOMER_PASSWORD`) before running `npm run seed`. Every seeded stay is linked to that approved owner, and re-running the seed never deletes existing users, bookings, or payments.

---

## 3. Frontend Deployment on Vercel

1. Sign in to [Vercel](https://vercel.com/), click **Add New… → Project**, and import your private GitHub repository.
2. Configure the build settings:
   - **Root Directory**: `frontend`
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
   - `frontend/vercel.json` is included to rewrite all SPA client routes (`/(.*)`) to `/index.html`.
3. Add the frontend environment variables from Section 4 (`VITE_API_URL` pointing to `https://<your-render-service>.onrender.com/api`, plus optional `VITE_WHATSAPP_NUMBER`).
4. Deploy on Vercel and copy your live Vercel URL (e.g. `https://<your-project>.vercel.app`, with no trailing slash).
5. Return to **Render → Environment** and set `CLIENT_URL` to that exact Vercel URL so CORS with credentials allows your frontend origin.
6. **Optional Checkout QR Image**:
   - `frontend/public/payment-qr.png` is intentionally gitignored so personal payment QR images are not stored in source control. When absent, checkout displays a `"QR not added yet"` placeholder box (while Pay at Property and Razorpay work normally).

---

## 4. Environment Variables Reference (Names Only)

### Render — Backend Service (`backend`)

| Variable Name | Required | Purpose |
| --- | --- | --- |
| `NODE_ENV` | Yes | Set to `production` on Render |
| `PORT` | Optional | HTTP port (injected automatically by Render; defaults to `5001` locally) |
| `CLIENT_URL` | Yes | Exact frontend origin allowed by CORS with credentials |
| `MONGODB_URI` | Yes | MongoDB Atlas connection URI |
| `JWT_SECRET` | Yes | Strong random secret (minimum 32 chars in production) for access tokens |
| `JWT_REFRESH_SECRET` | Optional | Separate secret for refresh cookies (derives from `JWT_SECRET` if omitted) |
| `JWT_ACCESS_EXPIRES_IN` | Optional | Access token lifetime |
| `JWT_REFRESH_EXPIRES_IN` | Optional | Refresh token cookie lifetime |
| `ADMIN_EMAIL` | Yes | Admin login email created/updated by `npm run seed` |
| `ADMIN_PASSWORD` | Yes | Strong password for the seeded admin account |
| `ALLOW_SAMPLE_DATA` | Optional | Set `true` in production only when seeding sample stays & demo accounts |
| `OWNER_EMAIL` | Conditional | Required when `ALLOW_SAMPLE_DATA=true` (or running `npm run set-owner`) |
| `OWNER_PASSWORD` | Conditional | Password for the seeded approved resort owner account |
| `CUSTOMER_EMAIL` | Optional | Optional sample customer email when `ALLOW_SAMPLE_DATA=true` |
| `CUSTOMER_PASSWORD` | Optional | Optional sample customer password when `ALLOW_SAMPLE_DATA=true` |
| `MANUAL_PAYMENTS` | Optional | Enables manual QR checkout (`false` by default in production unless `true`) |
| `PAYMENT_DISPLAY_AMOUNT` | Optional | Stored `amountCharged` on manual payments |
| `RAZORPAY_KEY_ID` | Optional | Razorpay API Key ID (live or test; hides Razorpay option if placeholder/unset) |
| `RAZORPAY_KEY_SECRET` | Optional | Razorpay API Key Secret for order creation and HMAC verification |
| `RAZORPAY_WEBHOOK_SECRET` | Optional | Secret for verifying `X-Razorpay-Signature` on `/api/payments/webhook` |
| `EMAIL_PROVIDER` | Optional | Email transport selector (`nodemailer` or `resend`) |
| `SMTP_HOST` | Optional | SMTP server hostname |
| `SMTP_PORT` | Optional | SMTP server port |
| `SMTP_SECURE` | Optional | Enables TLS on connect (`true` / `false`) |
| `SMTP_USER` | Optional | SMTP authentication username |
| `SMTP_PASS` | Optional | SMTP authentication password |
| `EMAIL_FROM` | Optional | Sender address on transactional emails |
| `ADMIN_NOTIFICATION_EMAIL` | Optional | Fallback admin alert email address |
| `RESEND_API_KEY` | Optional | Resend API key when `EMAIL_PROVIDER=resend` |
| `SMS_PROVIDER` | Optional | SMS/WhatsApp adapter selector (`none`, `msg91`, `twilio`) |
| `MSG91_AUTH_KEY` | Optional | MSG91 authentication key |
| `MSG91_TEMPLATE_ID` | Optional | MSG91 DLT template identifier |
| `TWILIO_ACCOUNT_SID` | Optional | Twilio Account SID |
| `TWILIO_AUTH_TOKEN` | Optional | Twilio Auth Token |
| `TWILIO_WHATSAPP_FROM` | Optional | Twilio WhatsApp sender number |
| `DEFAULT_COMMISSION_PERCENT` | Optional | Default platform commission percentage |
| `PENDING_BOOKING_TIMEOUT_MINUTES` | Optional | Minutes before unpaid pending Razorpay orders auto-expire |
| `PENDING_APPROVAL_HOURS` | Optional | Hours before unapproved pending UPI bookings auto-cancel (default `48`) |

### Vercel — Frontend Service (`frontend`)

| Variable Name | Required | Purpose |
| --- | --- | --- |
| `VITE_API_URL` | Yes | Full backend API base URL ending in `/api` (falls back to `/api` locally) |
| `VITE_WHATSAPP_NUMBER` | Optional | WhatsApp travel desk phone number used in footer and contact links |
