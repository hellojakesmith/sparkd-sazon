'use strict';
const mongoose = require('mongoose');
const Product  = require('../src/models/Product');

const MONGODB_URI =
  process.env.MONGODB_URI ||
  'mongodb://localhost:27017/sparkd-sazon';

const PRODUCTS = [
  // ─── App subscription (shown at registration, not on workouts page) ─────────
  {
    stripe_product_id: process.env.STRIPE_APP_PRODUCT_ID || 'prod_app_subscription',
    stripe_price_id:   process.env.STRIPE_PRICE_ID       || 'price_app_monthly',
    name: 'Nutra Vida',
    tagline:           'Full access to meal planning, macro tracking, and AI coaching',
    type:              'app',
    digital:           true,
    purchase_type:     'subscription',
    price:             9.99,
    price_display:     '$9.99/mo',
    duration:          'Monthly',
    color:             '#2F5D50',
    gradient:          ['#2F5D50', '#1D3A30'],
    visible:           true,
    is_active:         true,
    sort_order:        0,
  },

  // ─── Workout programs ────────────────────────────────────────────────────────
  {
    stripe_product_id: 'sparkd_sazon_product_6',
    stripe_price_id:   'sparkd_sazon_price_3',
    name:              '30 Minute Express',
    tagline:           'Full-body strength in 30 minutes — no gym required',
    type:              'workout',
    digital:           true,
    purchase_type:     'free',
    price:             0,
    price_display:     'FREE',
    duration:          '30 min',
    image_url:         '',
    color:             '#2F5D50',
    gradient:          ['#2F5D50', '#1D3A30'],
    visible:           true,
    is_active:         true,
    sort_order:        1,
  },
  {
    stripe_product_id: 'sparkd_sazon_product_1',
    stripe_price_id:   'sparkd_sazon_price_1',
    name:              'Beginner Shred',
    tagline:           '4 weeks to build strength, boost cardio, and transform your body',
    type:              'workout',
    digital:           true,
    purchase_type:     'one_time',
    price:             49.99,
    price_display:     '$49.99',
    duration:          '4 Weeks',
    image_url:         '',
    color:             '#8A6A4E',
    gradient:          ['#8A6A4E', '#5C4330'],
    visible:           true,
    is_active:         true,
    sort_order:        2,
  },
  {
    stripe_product_id: 'sparkd_sazon_product_2',
    stripe_price_id:   'sparkd_sazon_price_2',
    name:              'Advanced Shred',
    tagline:           '8 weeks of high-intensity weighted training to burn fat and build muscle',
    type:              'workout',
    digital:           true,
    purchase_type:     'upsell',   // upsell from Beginner Shred
    price:             99.99,
    price_display:     '$99.99',
    duration:          '8 Weeks',
    image_url:         '',
    color:             '#C0392B',
    gradient:          ['#C0392B', '#7B241C'],
    visible:           true,
    is_active:         true,
    sort_order:        3,
  },
];

async function main() {
  await mongoose.connect(MONGODB_URI);
  console.log('✅ Connected to MongoDB\n');

  for (const p of PRODUCTS) {
    const result = await Product.findOneAndUpdate(
      { stripe_product_id: p.stripe_product_id },
      p,
      { upsert: true, new: true }
    );
    console.log(`  ✓ ${result.name} (${result.purchase_type}) — ${result.price_display}`);
  }

  console.log('\n✅ Products seeded.');
  await mongoose.disconnect();
}

main().catch((err) => { console.error('Fatal:', err.message); process.exit(1); });
