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
 *                           SubscriptionGuard calls GET /iap/subscription-status;
 *                           if that returns isActive:false it redirects to
 *                           /resubscribe.
 *
 * So to push a user to the pay/reactivate screen we keep isActive:true and mark
 * their subscription expired with a currentPeriodEnd in the past. The status
 * endpoint prioritises currentPeriodEnd over the status string
 * (see getSubscriptionStatus in iapController.js), which is why we MUST backdate
 * the period end rather than only changing the status text.
 *
 * All routes require the x-internal-api-key header.
 *
 * Mounted at: /api/v1/admin/subscriptions
 *
 *   POST /deactivate   — expire a user's subscription (body: { email } or { userId })
 *
 * Note: for genuinely-active Stripe subscriptions, the next status check will
 * re-verify against Stripe (reverifyIfStale) and may flip the user back to
 * active. Apple IAP subscriptions are not re-verified server-side, so the
 * forced expiry sticks until the user resubscribes.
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
 * Expires the user's subscription (status:"expired", currentPeriodEnd:yesterday)
 * across both the Subscription collection and the embedded user.subscription
 * summary, while leaving user.isActive untouched so they can still log in and
 * be routed to /resubscribe.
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

    // Expiration = one day before now, so every downstream "currentPeriodEnd > now"
    // check evaluates to false and the user is treated as lapsed.
    const expiredAt = new Date();
    expiredAt.setDate(expiredAt.getDate() - 1);

    // 1. Source-of-truth Subscription records (may be 0, 1, or several).
    const subResult = await Subscription.updateMany(
      { userId: user._id },
      { $set: { status: 'expired', currentPeriodEnd: expiredAt, willCancelAtPeriodEnd: true } }
    );

    // 2. Embedded summary on the user — covers the fallback path used when no
    //    dedicated Subscription record exists (legacy / coupon accounts).
    //    isActive is intentionally left as-is so login keeps working.
    user.subscription = {
      ...(user.subscription?.toObject ? user.subscription.toObject() : (user.subscription || {})),
      status: 'expired',
      currentPeriodEnd: expiredAt,
    };
    await user.save();

    return res.status(200).json({
      success: true,
      message: 'Subscription expired. User will be routed to /resubscribe on next app open.',
      data: {
        userId: user._id,
        email: user.email,
        isActive: user.isActive,              // unchanged — confirms login still works
        subscriptionStatus: 'expired',
        currentPeriodEnd: expiredAt,
        subscriptionRecordsUpdated: subResult.modifiedCount ?? subResult.nModified ?? 0,
      },
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
