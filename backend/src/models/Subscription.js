const mongoose = require('mongoose');

const subscriptionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    tenantId: {
      type: String,
      required: true,
      index: true,
    },

    // ── Payment provider (tracks where the subscription originated) ──────────
    provider: {
      type: String,
      enum: ['stripe', 'apple'],
      required: true,
      index: true,
    },

    // ── Apple IAP fields ─────────────────────────────────────────────────────
    appleOriginalTransactionId: {
      type: String,
      index: true,
      sparse: true,
    },
    appleProductId: {
      type: String,
    },
    appleEnvironment: {
      // Sandbox = sandbox tester purchase. Production = real purchase.
      // Critical: we must NOT treat Sandbox as a paying customer in production.
      type: String,
      enum: ['Sandbox', 'Production', 'Xcode', null],
      default: null,
    },

    // ── Stripe fields (existing) ─────────────────────────────────────────────
    stripeSubscriptionId: {
      type: String,
    },
    stripeCustomerId: {
      type: String,
    },
    stripePriceId: {
      type: String,
    },

    // ── Shared lifecycle fields ──────────────────────────────────────────────
    status: {
      type: String,
      // Mirrors Stripe subscription statuses; Apple states are mapped to these.
      enum: [
        'incomplete',
        'incomplete_expired',
        'trialing',
        'active',
        'past_due',
        'canceled',
        'unpaid',
        'paused',
        'expired',        // Apple: subscription lapsed
        'revoked',        // Apple: refunded/revoked by Apple
        'in_grace_period',// Apple: payment issue but still has access
        'in_billing_retry',// Apple: StoreKit retrying failed payment
      ],
      default: 'incomplete',
    },
    currentPeriodStart: {
      type: Date,
    },
    currentPeriodEnd: {
      type: Date,
    },
    willCancelAtPeriodEnd: {
      type: Boolean,
      default: false,
    },
    lastPaymentDate: {
      type: Date,
    },
    lastPaymentAmount: {
      type: Number,
    },

    // When this document was last reconciled with the payment provider.
    // Useful for cron jobs that periodically re-verify subscription status.
    lastSyncedAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

// Unique only when stripeSubscriptionId is actually a string. Apple IAP rows
// leave the field unset, and a plain `unique + sparse` index treats every
// missing value as null and collides on the second Apple insert. The partial
// filter sidesteps that by only indexing rows that have a real Stripe ID.
subscriptionSchema.index(
  { stripeSubscriptionId: 1 },
  {
    unique: true,
    partialFilterExpression: { stripeSubscriptionId: { $type: 'string' } },
  }
);

module.exports = mongoose.model('Subscription', subscriptionSchema);
