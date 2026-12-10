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
const mealRoutes = require('./routes/mealRoutes');
const aiRoutes = require('./routes/aiRoutes');
const recipeRoutes = require('./routes/recipeRoutes');
const userSettingsRoutes = require('./routes/userSettingsRoutes');
const foodRoutes = require('./routes/foodRoutes');
const adminSubscriptionRoutes = require('./routes/adminSubscriptionRoutes');
const sazonRoutes = require('./routes/sazonRoutes');
const billingRoutes = require('./routes/billingRoutes');
const mcpRoutes = require('./mcp/http');

// Initialize Express app
const app = express();
const API_VERSION = process.env.API_VERSION || 'v1';

// Connect to MongoDB
connectDB();

// Security middleware
// Allow cross-origin loading of media (images/video) served from this API

// CORS configuration
app.use(cors());

// Body parser middleware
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

// Coach MCP (Diana's Claude): stateless Streamable HTTP, coach-token auth
// inside the router. Top-level /mcp so the connector URL stays clean.
app.use('/mcp', mcpRoutes);

// API routes
app.use(`/api/${API_VERSION}/auth`, authRoutes);
app.use(`/api/${API_VERSION}/sazon`, sazonRoutes);
app.use(`/api/${API_VERSION}/profile`, profileRoutes);
app.use(`/api/${API_VERSION}/meals`, mealRoutes);
app.use(`/api/${API_VERSION}/ai`, aiRoutes);
app.use(`/api/${API_VERSION}/recipes`, recipeRoutes);
app.use(`/api/${API_VERSION}/settings`, userSettingsRoutes);
app.use(`/api/${API_VERSION}/foods`, foodRoutes);
app.use(`/api/${API_VERSION}/billing`, billingRoutes);
app.use(`/api/${API_VERSION}/admin/subscriptions`, adminSubscriptionRoutes);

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
