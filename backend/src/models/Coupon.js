const mongoose = require('mongoose');

/**
 * OUR coupon (coach-created, in this database) — NOT a Stripe promotion
 * code. Redeeming one grants free access for `duration` with no card at all;
 * CouponRedemption is the grant. TITILOVESJAKE (lifetime, Jake's code) is
 * ensured once at boot; every other code is coach-created (samples are
 * dev-seed only).
 * Deactivating a coupon stops new redemptions; it never revokes grants.
 */
module.exports = mongoose.model('Coupon', new mongoose.Schema({
  code: {
    type: String, required: true, unique: true, uppercase: true, trim: true,
    match: [/^[A-Z0-9][A-Z0-9_-]{2,39}$/, 'Coupon code must be 3-40 letters, numbers, - or _'],
  },
  description: { type: String, trim: true, maxlength: 500, default: '' },
  duration: {
    // amount is null for lifetime — a real duration type, not a huge year count
    amount: { type: Number, default: null, min: 1, max: 120 },
    unit: { type: String, enum: ['days', 'months', 'years', 'lifetime'], required: true },
  },
  maxRedemptions: { type: Number, default: null, min: 1 }, // null = unlimited
  perUserLimit: { type: Number, default: 1, min: 1, max: 100 },
  validFrom: { type: Date, default: null },
  validUntil: { type: Date, default: null },
  active: { type: Boolean, default: true, index: true },
  newUsersOnly: { type: Boolean, default: false },
  redemptionCount: { type: Number, default: 0, min: 0 },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true }));
