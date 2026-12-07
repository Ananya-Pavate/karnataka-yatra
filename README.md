# One State Many Worlds — Tourism & Resort Booking Platform

Full-stack tourism discovery and stay booking platform for **Karnataka, India** (React + Vite + Tailwind CSS, Node.js + Express, MongoDB + Mongoose, Razorpay Test Mode, Leaflet + OpenStreetMap, Open-Meteo Weather, Nodemailer + PDFKit).

> Setting up with an AI coding agent? See [SETUP_FOR_ANTIGRAVITY.md](./SETUP_FOR_ANTIGRAVITY.md) for numbered automated setup and verification steps.

---

## Step-by-Step Setup Instructions

### Prerequisites
- **Node.js** v18+ and **npm**
- **MongoDB** on `127.0.0.1:27017` — local `mongod`, `docker compose up -d` (using the included `docker-compose.yml`), or a free **MongoDB Atlas** URI

### 1. Start MongoDB (if not already running locally)
```bash
docker compose up -d
```
Or update `MONGODB_URI` in `backend/.env` with your MongoDB Atlas connection string.

### 2. Configure Environment Variables
Copy `backend/.env.example` into `backend/.env`:
```bash
cp backend/.env.example backend/.env
```
Update `backend/.env` with:
- A strong random 64-character `JWT_SECRET`
- Your `ADMIN_EMAIL` and strong `ADMIN_PASSWORD` (wrap in double quotes if it contains `#`)
- Leave Razorpay (`RAZORPAY_*`) and SMTP (`SMTP_*`) as placeholders for local development (**Pay at Property** and console-printed booking/reset emails work without them)

Optional frontend env override:
```bash
cp frontend/.env.example frontend/.env
```

### 3. Install Dependencies & Seed Karnataka Data
```bash
cd backend
npm install
npm run seed
```
Running `npm run seed` idempotently seeds:
- **199 Karnataka Destinations** (English & Kannada names, including offbeat gems)
- **73 Sample Stays & 146 Room Types** across Karnataka (`"Sample listing"` sample entries — replace with real owners' listings before launch)
- **4 Tour Packages, 4 Travel Stories, 7 Festivals**
- **Admin Account** (from `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `backend/.env`)

### 4. Start the Backend & Frontend in Separate Terminals
Terminal 1 — Backend API (`http://127.0.0.1:5001`, health check: `GET /api/health`):
```bash
cd backend
npm run dev
```

Terminal 2 — Frontend (`http://localhost:5173`, proxies `/api` to `http://127.0.0.1:5001`):
```bash
cd frontend
npm install
npm run dev
```

---

## What Works Without External API Keys vs What Needs Keys
- **Works immediately without keys:** Destinations (199 places + English/ಕನ್ನಡ search & typo matching like `"Mysoor"`), 73 sample stays (`Resorts`, `Hotels`, `Homestays`, `Budget stays`), auth & role dashboards (`Customer`, `Resort Owner`, `Admin`), Pay at Property bookings, PDF invoices, Leaflet maps, Open-Meteo weather, and console-printed booking/password-reset emails.
- **Needs keys before production launch:** Razorpay online card/UPI payments & webhooks (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`), real SMTP/Resend email delivery (`SMTP_*` / `RESEND_API_KEY`), and optional MSG91/Twilio SMS/WhatsApp alerts.

## Local Images Checklist
Every destination, sample stay, and package maps to its own unique local file under `frontend/public/images/<type>/<slug>.jpg` (cards display a styled gradient placeholder with the title until images are added). See [IMAGE_CHECKLIST.md](./IMAGE_CHECKLIST.md) for the complete list of filenames.

## Checkout Payment QR Image
- The checkout page renders `frontend/public/payment-qr.png` when manual QR payments are enabled (`MANUAL_PAYMENTS=true`).
- This file is listed in `.gitignore` so your personal QR image is never committed — add `frontend/public/payment-qr.png` manually before running locally (if missing, checkout shows a `"QR not added yet"` placeholder).
