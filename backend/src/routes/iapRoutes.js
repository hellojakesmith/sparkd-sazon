const express = require('express');
const router = express.Router();
const iapController = require('../controllers/iapController');
const { protect } = require('../middleware/auth');

// ─── App Store Server Notifications webhook ───────────────────────────────────
// Apple sends server-to-server notifications here for every subscription
// lifecycle event (renewal, cancel, refund, grace period, etc.).
// Configure this URL in App Store Connect → Your App → App Information →
// App Store Server Notifications → Production/Sandbox Server URL.
// No auth — Apple signs the JWS payload; we verify signature in the controller.
router.post('/apple-webhook', iapController.handleAppleWebhook);

// ─── Refresh current user's subscription status ───────────────────────────────
// Called by the app periodically (or on demand) to re-verify subscription status.
// Useful for detecting server-side state changes that haven't reached the device.
router.post('/refresh-subscription', protect, iapController.refreshSubscription);

// ─── Resubscribe an existing user with a new Apple purchase ──────────────────
// Used when a logged-in user's subscription had expired/cancelled and they
// just completed a fresh StoreKit purchase. Re-activates their account.
router.post('/resubscribe', protect, iapController.resubscribe);

// ─── Get current user's subscription status ───────────────────────────────────
// Frontend uses this to decide whether to show a paywall/resubscribe UI.
router.get('/subscription-status', protect, iapController.getSubscriptionStatus);

module.exports = router;
