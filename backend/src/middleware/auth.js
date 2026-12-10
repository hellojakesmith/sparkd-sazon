const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { ensureUserHasUsername } = require('../services/usernameService');
const mixpanel = require('../config/mixpanel');

// Fire `user_daily_active` at most once per user per UTC day. The
// findOneAndUpdate is an atomic compare-and-swap: only the first request of
// the day flips the field, so the event fires exactly once regardless of how
// many dynos or concurrent requests there are.
async function trackDailyActiveOnce(user) {
  try {
    const today = new Date().toISOString().slice(0, 10);
    if (user.lastDailyActiveDate === today) return;

    const updated = await User.findOneAndUpdate(
      { _id: user._id, lastDailyActiveDate: { $ne: today } },
      { $set: { lastDailyActiveDate: today } },
      { new: false, projection: { _id: 1 } }
    );
    if (updated) mixpanel.trackDailyActive(user);
  } catch (_) { /* analytics must never block a request */ }
}

const hasValidInternalApiKey = (req) => {
  const expectedKey = process.env.INTERNAL_API_KEY;
  const providedKey = req.header('x-internal-api-key');

  return Boolean(expectedKey && providedKey && providedKey === expectedKey);
};

// Protect routes - verify JWT token
const protect = async (req, res, next) => {
  try {
    if (hasValidInternalApiKey(req)) {
      req.isInternalRequest = true;
      req.tenantId = 'internal';
      req.user = { id: null, role: 'internal' };
      return next();
    }

    let token;

    // Check for token in Authorization header
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    }

    // Fallback for browser-managed media requests (<img>, <video>, etc.)
    // that cannot set Authorization headers.
    if (!token && typeof req.query.token === 'string' && req.query.token.trim()) {
      token = req.query.token.trim();
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized to access this route',
      });
    }

    try {
      // Verify token
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      // Get user from token and add to request
      req.user = await User.findById(decoded.id).select('-password -refreshTokens');
      
      if (!req.user) {
        return res.status(401).json({
          success: false,
          message: 'User not found',
        });
      }

      if (!req.user.isActive) {
        return res.status(401).json({
          success: false,
          message: 'User account is deactivated',
        });
      }

      // Backfill legacy users that predate handle generation.
      await ensureUserHasUsername(req.user);

      // Add tenantId to request for multi-tenancy
      req.tenantId = req.user.tenantId;

      // Fire-and-forget: don't await, so analytics can't slow the request.
      trackDailyActiveOnce(req.user);

      next();
    } catch (error) {
      return res.status(401).json({
        success: false,
        message: 'Invalid token',
      });
    }
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error in authentication',
    });
  }
};

// Tenant isolation middleware
const tenantIsolation = (req, res, next) => {
  if (req.isInternalRequest) {
    return next();
  }

  if (!req.tenantId) {
    return res.status(403).json({
      success: false,
      message: 'Tenant ID is required',
    });
  }
  next();
};

module.exports = { protect, tenantIsolation };
