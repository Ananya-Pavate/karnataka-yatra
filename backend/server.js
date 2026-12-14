// ==============================================================================
// Server Entry Point
// Connects to MongoDB, initializes default platform settings, and starts HTTP server.
// ==============================================================================
const app = require('./app');
const env = require('./config/env');
const connectDB = require('./config/db');
const PlatformSettings = require('./models/PlatformSettings');
const Destination = require('./models/Destination');
const { seedDestinations } = require('./data/seed');
const { startBookingCleanupJob } = require('./services/bookingCleanupJob');

const syncCuratedDestinationsIfNeeded = async () => {
  if (env.nodeEnv === 'test') return;
  try {
    const [totalCount, incompleteCount] = await Promise.all([
      Destination.countDocuments(),
      Destination.countDocuments({
        $or: [
          { 'gallery.2': { $exists: false } },
          { image: { $regex: '^/images/destinations/' } },
          { 'details.overview': { $in: ['', null] } },
        ],
      }),
    ]);
    if (totalCount < 207 || incompleteCount > 0) {
      console.log(
        `[StartupSync] Detected ${incompleteCount} destination(s) needing gallery/detail sync (total: ${totalCount}); upserting curated destination records...`
      );
      await seedDestinations();
    }
  } catch (err) {
    console.warn('[StartupSync] Curated destination sync skipped:', err.message);
  }
};

const startServer = async () => {
  try {
    env.validateStartupEnv();
  } catch (err) {
    console.error(`[StartupError] ${err.message}`);
    process.exit(1);
  }

  await connectDB();

  // Ensure singleton platform settings document exists on startup
  await PlatformSettings.getSettings();

  // Safely sync curated destination galleries/details/categories if DB is behind (never touches users/bookings/payments)
  await syncCuratedDestinationsIfNeeded();

  // Start background sweeper for pending booking expiry
  startBookingCleanupJob();

  const server = app.listen(env.port, () => {
    console.log(`[Server] One State Many Worlds API running in ${env.nodeEnv} mode on port ${env.port}`);
  });

  // Graceful shutdown handling
  process.on('unhandledRejection', (err) => {
    console.error('[UnhandledRejection]', err.message);
    server.close(() => process.exit(1));
  });
};

if (require.main === module) {
  startServer();
}

module.exports = startServer;
