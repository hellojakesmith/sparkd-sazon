'use strict';

/**
 * adminSubscriptionRoutes.js
 *
 * Internal-only endpoints for manually managing a user's subscription state.
 *
 * The primary use case: force a user back to the in-app /resubscribe screen so
 * they can re-enter payment. The app gates access in two independent places:
 *
 *   1. user.isActive      → controls whether the account can LOG IN at all.
 *                           Setting this false throws "Account is deactivated"
 *                           BEFORE the user ever reaches the paywall — do NOT
 *                           touch it here.
 *   2. subscription status → controls the paywall. After a successful login the
 *                           SubscriptionGuard calls GET /billing/status;
 *                           if that returns isActive:false it redirects to
 *                           /resubscribe.
 *
 * So to push a user to the pay/reactivate screen we keep isActive:true and mark
 * their Stripe subscriptions canceled (a real Stripe status — the old
 * 'expired' was outside the user enum and 400'd AFTER a partial write).
 * Subscription records are the only truth; the deprecated embedded
 * users.subscription is never touched. Coupon grants are not revoked here.
 *
 * All routes require the x-internal-api-key header.
 *
 * Mounted at: /api/v1/admin/subscriptions
 *
 *   POST /deactivate   — cancel a user's Stripe subscription records (body: { email } or { userId })
 *
 * Stripe webhooks may later restore a genuinely active subscription.
 */

const express  = require('express');
const router   = express.Router();
const mongoose = require('mongoose');
const User         = require('../models/User');
const Subscription = require('../models/Subscription');

// ─── auth middleware ──────────────────────────────────────────────────────────

function requireInternalApiKey(req, res, next) {
  const expectedKey = process.env.INTERNAL_API_KEY;
  if (!expectedKey) {
    return res.status(503).json({ success: false, message: 'INTERNAL_API_KEY not configured' });
  }
  const key = req.header('x-internal-api-key');
  if (!key || key !== expectedKey) {
    return res.status(401).json({ success: false, message: 'Invalid internal API key' });
  }
  next();
}

router.use(requireInternalApiKey);

// ─── helpers ──────────────────────────────────────────────────────────────────

/**
 * Look up a user by email (case-insensitive, tolerating the Gmail dot variant)
 * or by Mongo _id. Mirrors the flexibility in authService.findUserByEmailFlexible
 * so we can locate accounts regardless of how the email was stored.
 */
async function findUser({ email, userId }) {
  if (userId) {
    if (!mongoose.Types.ObjectId.isValid(userId)) return null;
    return User.findById(userId);
  }
  if (!email) return null;

  const normalized = String(email).trim().toLowerCase();
  let user = await User.findOne({ email: normalized });
  if (user) return user;

  // Gmail/Googlemail collapse dots in the local-part; try the un-dotted form.
  const [local, domain] = normalized.split('@');
  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    const stripped = local.replace(/\./g, '');
    if (stripped !== local) {
      user = await User.findOne({ email: `${stripped}@${domain}` });
      if (user) return user;
    }
  }
  return null;
}

// ─── routes ───────────────────────────────────────────────────────────────────

/**
 * POST /api/v1/admin/subscriptions/deactivate
 *
 * Body: { "email": "user@example.com" }  — or  { "userId": "<mongo id>" }
 *
 * Cancels the user's Subscription records, leaving user.isActive untouched
 * so they can still log in and be routed to /resubscribe.
 */
router.post('/deactivate', async (req, res, next) => {
  try {
    const { email, userId } = req.body || {};
    if (!email && !userId) {
      return res.status(400).json({
        success: false,
        message: 'Provide an "email" or "userId" in the request body.',
      });
    }

    const user = await findUser({ email, userId });
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    const now = new Date();
    // Source-of-truth Subscription records only (may be 0, 1, or several).
    // 'canceled' is a valid Stripe status; entitlement gives it no access
    // whatever the period end says. No embedded user summary is written.
    const subResult = await Subscription.updateMany(
      { userId: user._id },
      { $set: { status: 'canceled', canceledAt: now, endedAt: now, willCancelAtPeriodEnd: false } }
    );

    return res.status(200).json({
      success: true,
      message: 'Stripe subscription records canceled. User will be routed to /resubscribe on next app open (unexpired coupon grants, if any, still apply).',
      data: {
        userId: user._id,
        email: user.email,
        isActive: user.isActive,              // unchanged — confirms login still works
        subscriptionStatus: 'canceled',
        subscriptionRecordsUpdated: subResult.modifiedCount ?? subResult.nModified ?? 0,
      },
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
