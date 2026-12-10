const mongoose = require('mongoose');

/**
 * Daily Food Dataset Model
 * ──────────────────────────────────
 * Stores the Daily Foods Dataset food database.
 * This collection is global (no tenantId) — shared across all users.
 *
 * Text index on name + aliases enables fast, relevance-ranked search.
 * dsId is the stable slug (e.g. "ds-chicken-breast") used as the external ID.
 */
const dailyFoodDatasetSchema = new mongoose.Schema(
  {
    dsId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    brand: {
      type: String,
      default: 'Daily Foods Dataset',
      trim: true,
    },
    // Alternate names used for broader search matching
    aliases: {
      type: [String],
      default: [],
    },
    calories: {
      type: Number,
      required: true,
      min: 0,
    },
    protein: {
      type: Number,
      required: true,
      min: 0,
    },
    carbs: {
      type: Number,
      required: true,
      min: 0,
    },
    fat: {
      type: Number,
      required: true,
      min: 0,
    },
    fiber: {
      type: Number,
      default: 0,
      min: 0,
    },
    sugar: {
      type: Number,
      default: 0,
      min: 0,
    },
    sodium: {
      type: Number,
      default: 0,
      min: 0,
    },
    servingSize: {
      type: Number,
      required: true,
      min: 0,
    },
    servingUnit: {
      type: String,
      required: true,
      trim: true,
    },
    // Human-readable note, e.g. "cooked weight", "measured dry", "raw"
    servingNote: {
      type: String,
      trim: true,
      default: '',
    },
    category: {
      type: String,
      trim: true,
      default: '',
    },
    source: {
      type: String,
      default: 'daily_dataset',
    },
    // Soft-delete: set to false to hide without removing from DB
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  {
    timestamps: true,
    collection: 'dailyfooddatasets',
  }
);

// ── Indexes ──────────────────────────────────────────────────────────────────

// Full-text search index — name weighted higher than aliases
dailyFoodDatasetSchema.index(
  { name: 'text', aliases: 'text' },
  {
    weights: { name: 10, aliases: 5 },
    name: 'daily_food_text',
  }
);

// Case-insensitive name index for exact/prefix lookups
dailyFoodDatasetSchema.index({ name: 1 });

// ── Virtuals ─────────────────────────────────────────────────────────────────

// Expose dsId as "id" so the shape matches the FoodItem interface on the frontend
dailyFoodDatasetSchema.virtual('id').get(function () {
  return this.dsId;
});

dailyFoodDatasetSchema.set('toJSON', {
  virtuals: true,
  transform: (_doc, ret) => {
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('DailyFoodDataset', dailyFoodDatasetSchema);
