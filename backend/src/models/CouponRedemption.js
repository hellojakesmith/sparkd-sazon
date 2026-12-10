const mongoose = require('mongoose');

/** One free-access grant. Entitlement reads freeUntil here (the coupon may
 *  later be edited/deactivated — the grant stands, code snapshotted). */
const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  couponId: { type: mongoose.Schema.Types.ObjectId, ref: 'Coupon', required: true, index: true },
  code: { type: String, required: true, uppercase: true }, // snapshot
  redeemedAt: { type: Date, required: true, default: Date.now },
  freeFrom: { type: Date, required: true },
  lifetime: { type: Boolean, default: false, index: true },
  freeUntil: { type: Date, default: null, index: true }, // null only when lifetime
  source: { type: String, enum: ['registration', 'paywall', 'settings', 'api'], default: 'api' },
  // 1..perUserLimit claim slot; the unique index below makes the per-user
  // limit race-safe without a multi-document transaction.
  slot: { type: Number, required: true, min: 1 },
}, { timestamps: true });
schema.index({ couponId: 1, userId: 1, slot: 1 }, { unique: true });
module.exports = mongoose.model('CouponRedemption', schema);
