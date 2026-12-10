'use strict';
const mongoose = require('mongoose');

const userProductSchema = new mongoose.Schema(
  {
    user_id:              { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    stripe_product_id:    { type: String, required: true, index: true },
    stripe_price_id:      { type: String },
    stripe_session_id:    { type: String },               // Stripe Checkout session ID
    stripe_payment_intent: { type: String },              // payment_intent ID for receipts
    purchase_type:        { type: String, enum: ['free', 'one_time', 'upsell', 'subscription', 'gifted'], required: true },
    purchased_at:         { type: Date, default: Date.now },
    is_active:            { type: Boolean, default: true },
    revoked_at:           { type: Date },                 // if access is ever removed
    revoke_reason:        { type: String },
  },
  { timestamps: true }
);

// A user can only own each product once
userProductSchema.index({ user_id: 1, stripe_product_id: 1 }, { unique: true });

module.exports = mongoose.model('UserProduct', userProductSchema);
