const mongoose = require('mongoose');

/** Stripe subscription state. Signed webhooks are the source of truth. */
const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  tenantId: { type: String, required: true, index: true },
  provider: { type: String, enum: ['stripe'], required: true, default: 'stripe' },
  stripeCustomerId: { type: String, index: true },
  stripeSubscriptionId: { type: String },
  stripePriceId: { type: String },
  plan: { type: String, enum: ['monthly', 'yearly', null], default: null },
  status: { type: String, default: 'incomplete' }, // Stripe status verbatim
  currentPeriodStart: Date,
  currentPeriodEnd: Date,
  willCancelAtPeriodEnd: { type: Boolean, default: false },
  lastSyncedAt: Date,
}, { timestamps: true });
schema.index({ stripeSubscriptionId: 1 },
  { unique: true, partialFilterExpression: { stripeSubscriptionId: { $type: 'string' } } });
module.exports = mongoose.model('Subscription', schema);
