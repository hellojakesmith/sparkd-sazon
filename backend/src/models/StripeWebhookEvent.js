const mongoose = require('mongoose');
/** Stripe event ledger — idempotency WITHOUT losing events.
 *  processing -> processed | failed. Failed (or stale-processing) events are
 *  reclaimable when Stripe retries; only `processed` is a duplicate. */
module.exports = mongoose.model('StripeWebhookEvent', new mongoose.Schema({
  eventId: { type: String, required: true, unique: true },
  type: String,
  status: { type: String, enum: ['processing', 'processed', 'failed'], default: 'processing', index: true },
  attempts: { type: Number, default: 1 },
  lastError: { type: String, default: null },
  processedAt: { type: Date, default: null },
}, { timestamps: true }));
