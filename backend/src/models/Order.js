'use strict';
const mongoose = require('mongoose');

const orderItemSchema = new mongoose.Schema({
  stripe_product_id: { type: String },
  stripe_price_id:   { type: String },
  name:              { type: String, required: true },
  description:       { type: String },
  amount:            { type: Number, required: true }, // in dollars (e.g. 49.99)
  quantity:          { type: Number, default: 1 },
}, { _id: false });

const orderSchema = new mongoose.Schema(
  {
    order_number:          { type: String, unique: true, index: true },
    user_id:               { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: {
      type: String,
      enum: ['subscription', 'subscription_renewal', 'one_time', 'free', 'coupon', 'iap'],
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'completed', 'failed', 'refunded', 'canceled'],
      default: 'pending',
    },
    items:                 { type: [orderItemSchema], default: [] },
    subtotal:              { type: Number, default: 0 }, // in dollars
    total:                 { type: Number, default: 0 }, // in dollars (after discounts)
    currency:              { type: String, default: 'usd' },

    // Stripe references
    stripe_customer_id:    { type: String },
    stripe_session_id:     { type: String, index: true, sparse: true },
    stripe_payment_intent: { type: String, index: true, sparse: true },
    stripe_subscription_id:{ type: String, index: true, sparse: true },
    stripe_invoice_id:     { type: String, index: true, sparse: true },

    // Extra context
    coupon_code:           { type: String },
    billing_email:         { type: String },
    notes:                 { type: String },
    completed_at:          { type: Date },
  },
  { timestamps: true }
);

// Auto-generate order_number before save if not set
orderSchema.pre('save', async function (next) {
  if (!this.order_number) {
    const year = new Date().getFullYear();
    const count = await mongoose.model('Order').countDocuments();
    this.order_number = `ORD-${year}-${String(count + 1).padStart(5, '0')}`;
  }
  next();
});

module.exports = mongoose.model('Order', orderSchema);
