# Setup Instructions for Antigravity Agent

Follow these steps in order to set up, seed, run, and verify **Karnataka Yatra** on a new computer.

---

## Numbered Setup Steps

1. **Check Node.js (v18+) and npm**
   - Run `node -v` and `npm -v`.
   - If either is missing or Node is older than v18, tell the user to install **Node.js 18+ LTS** from `https://nodejs.org`, then **stop** and wait for them to install it.

2. **Ensure MongoDB is reachable**
   - Check whether MongoDB is listening on `127.0.0.1:27017` (for example with `nc -z 127.0.0.1 27017` or `mongosh --eval "db.runCommand({ ping: 1 })"`).
   - If MongoDB is not running locally, try starting the included container from the project root:
     ```bash
     docker compose up -d
     ```
     (`docker-compose.yml` is included at the repository root.)
   - If Docker is unavailable or `docker compose up -d` fails, guide the user to create a free **MongoDB Atlas** cluster (`https://www.mongodb.com/atlas`) and provide its connection string for `MONGODB_URI` in `backend/.env`.
   - **Do not proceed until MongoDB connects cleanly.**

3. **Create and configure `backend/.env`**
   - Copy `backend/.env.example` to `backend/.env`:
     ```bash
     cp backend/.env.example backend/.env
     ```
   - Generate a random 64-character `JWT_SECRET` yourself (for example with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).
   - Ask the user to choose:
     - `ADMIN_EMAIL` (valid email format, e.g. `admin@example.com`)
     - `ADMIN_PASSWORD` (strong password: 8–64 chars, uppercase, lowercase, digit, special character, no spaces; **must be wrapped in double quotes in `backend/.env` if it contains `#`** because `dotenv` treats unquoted `#` as an inline comment)
   - If using MongoDB Atlas instead of local MongoDB, update `MONGODB_URI`.
   - Leave the Razorpay (`RAZORPAY_*`) and SMTP (`SMTP_*`) variables as their default placeholders — **Pay at Property** bookings and **terminal-printed booking/reset emails** work out of the box without them.

4. **Install dependencies in both `backend` and `frontend`**
   ```bash
   cd backend && npm install
   cd ../frontend && npm install
   ```

5. **Seed the Karnataka database**
   ```bash
   cd backend && npm run seed
   ```
   - Seeds 199 Karnataka destinations (English & Kannada names, including offbeat gems), 73 sample stays with 146 rooms across regional hubs, packages, travel stories, festivals, and the admin account from `ADMIN_EMAIL`/`ADMIN_PASSWORD` (plus development demo accounts when `NODE_ENV` is not `production`).

6. **Start backend and frontend in separate terminals**
   - Terminal 1 (Backend API on port `5001`):
     ```bash
     cd backend && npm run dev
     ```
   - Terminal 2 (Frontend Vite dev server on port `5173`):
     ```bash
     cd frontend && npm run dev
     ```

7. **Verify health, UI, typo search, and admin login**
   - Confirm `GET http://127.0.0.1:5001/api/health` returns HTTP `200` with `"success": true`.
   - Confirm `http://localhost:5173` loads cleanly.
   - Test smart typo search for `"Mysoor"` (via the homepage search bar or `GET http://127.0.0.1:5001/api/search?q=Mysoor`) and confirm **Mysuru** results are returned.
   - Test logging in on `/login` (or `POST /api/auth/login`) using the user's `ADMIN_EMAIL` and `ADMIN_PASSWORD`, verifying HTTP `200` and role `admin`.

8. **Handle failures transparently**
   - If any step fails, diagnose and fix the issue, re-run verification, and tell the user clearly what was changed.

9. **Security & privacy rules**
   - **Never print passwords, JWT secrets, or API keys in chat.**
   - **Never commit `.env`, `backend/.env`, or `frontend/.env`** to version control.

---

## What Works Without External API Keys

- Browsing all **199 destinations** (including offbeat spots) in English & ಕನ್ನಡ, **Packages**, **Festivals**, and **Stories**
- Typo-tolerant smart search (e.g., `"Mysoor"`) and distance-based Haversine `"Where to stay"` stay discovery (`Resorts`, `Hotels`, `Homestays`, `Budget stays`)
- Authentication (Sign up, Sign in, Forgot/Reset password, Change password) and Role-Based Dashboards (`Customer`, `Resort Owner`, `Admin`)
- Password reset links and booking confirmation payloads printed directly to the **backend terminal console** when SMTP is unconfigured
- **Pay at Property** hotel/stay booking flow, PDF invoice generation, and room inventory / blocked-date calendars
- Weather widget (Open-Meteo public API, no key required) and interactive maps (Leaflet + OpenStreetMap, no key required)
- Gradient fallback cards where local images under `frontend/public/images/<type>/<slug>.jpg` haven't been added yet (see `IMAGE_CHECKLIST.md`)

## What Still Needs Keys / Configuration

- **Real online card/UPI checkout & webhooks**: requires valid `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` in `backend/.env`
- **Actual email delivery to user inboxes**: requires real `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` (or `EMAIL_PROVIDER=resend` with `RESEND_API_KEY`) in `backend/.env`
- **Optional SMS / WhatsApp notifications**: requires MSG91 (`MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID`) or Twilio (`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM`) credentials
- **Production real photography**: add the local images listed in `IMAGE_CHECKLIST.md`

> **Important Note on Sample Stays:** All **73 stays** seeded by `npm run seed` are marked `"Sample listing"` in the database for development and testing. They are **not real businesses** and must be replaced with real verified owners' property listings before launch.
