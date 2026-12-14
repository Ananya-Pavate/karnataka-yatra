// ==============================================================================
// Express Application Setup
// Configures security headers, CORS, JSON parsing, rate limiting, API routes,
// and centralized error handling.
// ==============================================================================
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');

const env = require('./config/env');
const { apiRateLimiter } = require('./middleware/rateLimiter');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const authRoutes = require('./routes/authRoutes');
const searchRoutes = require('./routes/searchRoutes');
const destinationRoutes = require('./routes/destinationRoutes');
const districtRoutes = require('./routes/districtRoutes');
const destinationController = require('./controllers/destinationController');
const resortRoutes = require('./routes/resortRoutes');
const roomRoutes = require('./routes/roomRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const reviewRoutes = require('./routes/reviewRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const contentRoutes = require('./routes/contentRoutes');
const adminRoutes = require('./routes/adminRoutes');
const locationRoutes = require('./routes/locationRoutes');

const app = express();
app.set('trust proxy', 1);

// Security & HTTP utility middleware
app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow same-origin / server-to-server / health checks with no Origin header
      if (!origin) return callback(null, true);
      const allowedOrigin = String(env.clientUrl || '').replace(/\/+$/, '');
      if (origin.replace(/\/+$/, '') === allowedOrigin) {
        return callback(null, true);
      }
      return callback(new Error('Origin not allowed by CORS'));
    },
    credentials: true,
  })
);
app.use(compression());
app.use(cookieParser());

if (env.nodeEnv !== 'test') {
  app.use(morgan('dev'));
}

// Parse JSON payloads with strict body size limit (preserving rawBody for Razorpay webhook)
app.use(
  express.json({
    limit: '256kb',
    verify: (req, _res, buf) => {
      if (req.originalUrl && req.originalUrl.includes('/api/payments/webhook')) {
        req.rawBody = buf.toString('utf8');
      }
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: '256kb' }));

// Apply general API rate limiter
app.use('/api', apiRateLimiter);

// Health Check Endpoint
app.get('/api/health', (_req, res) => {
  res.status(200).json({
    success: true,
    service: 'One State Many Worlds API',
    environment: env.nodeEnv,
    timestamp: new Date().toISOString(),
  });
});

// Stage 1 Routes: Authentication & Role Management
app.use('/api/auth', authRoutes);

// Stage 2 Routes: Destinations, 31 Districts, Weather & Smart Region Search
app.use('/api/search', searchRoutes);
app.use('/api/destinations', destinationRoutes);
app.use('/api/districts', districtRoutes);
app.use('/api/location', locationRoutes);
app.get('/api/weather', destinationController.getWeather);

// Stage 3 Routes: Resorts, Rooms, Availability, Bookings, Razorpay Payments & Reviews
app.use('/api/resorts', resortRoutes);
app.use('/api/rooms', roomRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/reviews', reviewRoutes);

// Stage 4 Routes: In-App Notifications & Unread Counts
app.use('/api/notifications', notificationRoutes);

// Stage 5 Content Routes: Packages, Blogs, Festivals, Enquiries, Newsletter
app.use('/api/content', contentRoutes);

// Stage 6 Routes: Admin Analytics, Approvals, Settings & CMS
app.use('/api/admin', adminRoutes);

// 404 & Error Handlers
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
