const express = require('express');
const router = express.Router();
const stripeController = require('../controllers/stripeController');

const { protect } = require('../middleware/auth');

// POST /api/v1/stripe/create-subscription-intent
// Called before registration to create a Stripe customer + subscription.
// Returns the PaymentIntent client secret for the frontend to collect card details.
router.post('/create-subscription-intent', stripeController.createSubscriptionIntent);

// POST /api/v1/stripe/webhook
// Stripe sends subscription lifecycle events here.
// No auth middleware — Stripe signs every request; verified in controller.
router.post('/webhook', stripeController.handleWebhook);

// POST /api/v1/stripe/workout-checkout
// Creates a Stripe Checkout Session for a one-time workout program purchase.
// Returns { url } — open in browser/webview; webhook auto-unlocks the product.
router.post('/workout-checkout', protect, stripeController.createWorkoutCheckout);

// POST /api/v1/stripe/cancel-subscription
// Marks the current authenticated user's subscription to cancel at period end.
router.post('/cancel-subscription', protect, stripeController.cancelSubscription);

// POST /api/v1/stripe/iap-unlock-workout
// Validates an Apple IAP receipt and unlocks a workout product for the user.
router.post('/iap-unlock-workout', protect, stripeController.iapUnlockWorkout);

module.exports = router;
