const mongoose = require('mongoose');

/** App-wide settings the coach can change without a deploy — ONE singleton
 *  document (`key: 'app'`), currently only the Stripe Price IDs pasted in
 *  the coach panel Billing section. A stored ID overrides the
 *  STRIPE_PRICE_MONTHLY / STRIPE_PRICE_YEARLY env fallback; clearing it
 *  (null) returns to env. Price IDs are not secrets. Stripe secret/webhook
 *  keys are NEVER stored here — env only (services/stripeBilling.js). */
module.exports = mongoose.model('AppSettings', new mongoose.Schema({
  key: { type: String, required: true, unique: true, default: 'app' },
  stripePriceMonthly: { type: String, default: null },
  stripePriceYearly: { type: String, default: null },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true }));
