// ==============================================================================
// Server Entry Point
// Connects to MongoDB, initializes default platform settings, and starts HTTP server.
// ==============================================================================
const app = require('./app');
const env = require('./config/env');
const connectDB = require('./config/db');
const PlatformSettings = require('./models/PlatformSettings');
const { startBookingCleanupJob } = require('./services/bookingCleanupJob');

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

  // Start background sweeper for 15-minute unpaid pending booking expiry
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
