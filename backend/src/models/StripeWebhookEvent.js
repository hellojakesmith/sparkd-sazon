const mongoose = require('mongoose');
/** Processed Stripe event IDs — webhook idempotency. */
module.exports = mongoose.model('StripeWebhookEvent', new mongoose.Schema({
  eventId: { type: String, required: true, unique: true },
  type: String,
  processedAt: { type: Date, default: Date.now },
}, { timestamps: true }));
