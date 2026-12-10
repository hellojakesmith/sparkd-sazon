// Sentry must initialize before any other require so it can instrument modules.
const Sentry = require('./config/sentry');

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const compression = require('compression');
const connectDB = require('./config/database');
const errorHandler = require('./middleware/errorHandler');

// Import routes
const authRoutes = require('./routes/authRoutes');
const profileRoutes = require('./routes/profileRoutes');
const activityRoutes = require('./routes/activityRoutes');
const weightRoutes = require('./routes/weightRoutes');
const mealRoutes = require('./routes/mealRoutes');
const aiRoutes = require('./routes/aiRoutes');
const mealPlanRoutes = require('./routes/mealPlanRoutes');
const recipeRoutes = require('./routes/recipeRoutes');
const userSettingsRoutes = require('./routes/userSettingsRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const foodRoutes = require('./routes/foodRoutes');
const stripeRoutes = require('./routes/stripeRoutes');
const iapRoutes = require('./routes/iapRoutes');
const workoutRoutes = require('./routes/workoutRoutes');
const orderRoutes = require('./routes/orderRoutes');
const adminWorkoutRoutes = require('./routes/adminWorkoutRoutes');
const adminSubscriptionRoutes = require('./routes/adminSubscriptionRoutes');
const communityRoutes = require('./routes/communityRoutes');
const userRoutes = require('./routes/userRoutes');
const partnerRoutes = require('./routes/partnerRoutes');
const { startDailyCoachSuggestionScheduler } = require('./services/dailyCoachSuggestionService');

// Initialize Express app
const app = express();
const API_VERSION = process.env.API_VERSION || 'v1';

// Connect to MongoDB
connectDB();

// Pre-generate and refresh the shared daily coach suggestion at 8am Chicago time
startDailyCoachSuggestionScheduler();

// Security middleware
// Allow cross-origin loading of media (images/video) served from this API

// CORS configuration
app.use(cors());

// Body parser middleware
// The `verify` callback captures the raw body buffer — needed to verify PayPal webhook signatures
app.use(
  express.json({
    limit: '50mb',
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Compression middleware
app.use(compression());

// Logging middleware
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
} else {
  app.use(morgan('combined'));
}

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Server is running',
    environment: process.env.NODE_ENV,
    timestamp: new Date().toISOString(),
  });
});

// API routes
app.use(`/api/${API_VERSION}/auth`, authRoutes);
app.use(`/api/${API_VERSION}/profile`, profileRoutes);
app.use(`/api/${API_VERSION}/activity`, activityRoutes);
app.use(`/api/${API_VERSION}/weight`, weightRoutes);
app.use(`/api/${API_VERSION}/meals`, mealRoutes);
app.use(`/api/${API_VERSION}/ai`, aiRoutes);
app.use(`/api/${API_VERSION}/meal-plans`, mealPlanRoutes);
app.use(`/api/${API_VERSION}/recipes`, recipeRoutes);
app.use(`/api/${API_VERSION}/settings`, userSettingsRoutes);
app.use(`/api/${API_VERSION}/analytics`, analyticsRoutes);
app.use(`/api/${API_VERSION}/foods`, foodRoutes);
app.use(`/api/${API_VERSION}/stripe`, stripeRoutes);
app.use(`/api/${API_VERSION}/iap`, iapRoutes);
app.use(`/api/${API_VERSION}/workouts`, workoutRoutes);
app.use(`/api/${API_VERSION}/orders`, orderRoutes);
app.use(`/api/${API_VERSION}/admin/workout-products`, adminWorkoutRoutes);
app.use(`/api/${API_VERSION}/admin/subscriptions`, adminSubscriptionRoutes);
app.use(`/api/${API_VERSION}/community`, communityRoutes);
app.use(`/api/${API_VERSION}/users`, userRoutes);
app.use(`/api/${API_VERSION}/partner`, partnerRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found',
  });
});

// Sentry error handler — must come before the app's own error handler so it
// sees the error first. No-op when SENTRY_DSN isn't configured.
Sentry.setupExpressErrorHandler(app);

// Error handler (must be last)
app.use(errorHandler);

// Start server
const PORT = process.env.PORT || 8000;
const server = app.listen(PORT, () => {
  console.log(`🚀 Server running in ${process.env.NODE_ENV} mode on port ${PORT}`);
  console.log(`📡 API endpoint: http://localhost:${PORT}/api/${API_VERSION}`);
});

// Give Sentry up to 2s to ship the final event before the process dies.
async function flushSentryAndExit(code) {
  try {
    await Sentry.flush(2000);
  } catch (_) { /* swallow — we're already exiting */ }
  process.exit(code);
}

// Handle unhandled promise rejections
process.on('unhandledRejection', (err) => {
  console.error('❌ Unhandled Rejection:', err);
  Sentry.captureException(err);
  server.close(() => flushSentryAndExit(1));
});

// Handle uncaught exceptions
process.on('uncaughtException', (err) => {
  console.error('❌ Uncaught Exception:', err);
  Sentry.captureException(err);
  flushSentryAndExit(1);
});

module.exports = app;
