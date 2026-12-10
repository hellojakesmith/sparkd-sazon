'use strict';
const mongoose = require('mongoose');

const productSchema = new mongoose.Schema(
  {
    stripe_product_id:  { type: String, required: true, unique: true, index: true },
    stripe_price_id:    { type: String, required: true },
    name:               { type: String, required: true },
    tagline:            { type: String, default: '' },
    type:               { type: String, enum: ['app', 'workout', 'coaching', 'nutrition'], required: true },
    digital:            { type: Boolean, default: true },
    purchase_type:      { type: String, enum: ['free', 'one_time', 'upsell', 'subscription'], required: true },
    price:              { type: Number, default: 0 },
    price_display:      { type: String, default: 'FREE' },
    duration:           { type: String, default: '' },
    image_url:          { type: String, default: '' },
    image_file_id:      { type: mongoose.Schema.Types.ObjectId },
    image_content_type: { type: String, default: '' },
    color:              { type: String, default: '' },
    gradient:           { type: [String], default: [] },
    visible:            { type: Boolean, default: true },  // controls frontend visibility
    is_active:          { type: Boolean, default: true },  // controls whether product can be purchased
    sort_order:         { type: Number, default: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Product', productSchema);
