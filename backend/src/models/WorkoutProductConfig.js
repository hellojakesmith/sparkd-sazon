'use strict';

const mongoose = require('mongoose');

/**
 * WorkoutProductConfig — joins the exercise library to products.
 *
 * Instead of baking stripe_product_id into each Workout document,
 * this model acts as a many-to-many mapping so any exercise can be
 * assigned to any product without touching the exercise record.
 *
 * To change a product's exercise lineup:
 *   1. Edit the relevant file in scripts/product-configs/
 *   2. Run: node scripts/seedProductWorkouts.js
 */
const schema = new mongoose.Schema(
  {
    stripe_product_id: { type: String, required: true, trim: true },
    workout_id:        { type: mongoose.Schema.Types.ObjectId, ref: 'Workout', required: true },
    section:           { type: String, enum: ['warmup', 'strength', 'cooldown'], default: 'strength' },
    sets:              { type: Number },
    reps:              { type: Number },
    reps_note:         { type: String, trim: true, default: '' },
    order:             { type: Number, default: 0 },
  },
  { timestamps: true }
);

// Each exercise may only appear once per product
schema.index({ stripe_product_id: 1, workout_id: 1 }, { unique: true });
// Fast ordered fetch for a product
schema.index({ stripe_product_id: 1, order: 1 });

module.exports = mongoose.model('WorkoutProductConfig', schema);
