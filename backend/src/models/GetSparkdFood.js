const mongoose = require('mongoose');

/**
 * GetSparkd Proprietary Food Model
 * ──────────────────────────────────
 * Stores the co-founder-verified food database.
 * This collection is global (no tenantId) — shared across all users.
 *
 * Text index on name + aliases enables fast, relevance-ranked search.
 * gsId is the stable slug (e.g. "gs-chicken-breast") used as the external ID.
 */
const getSparkdFoodSchema = new mongoose.Schema(
  {
    gsId: {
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
      default: 'GetSparkd',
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
    // Optional grocery grouping when the food record knows it.
    category: { type: String, trim: true, default: null },
    // Real whole-unit weight for shopper counts (e.g. 1 onion = 150 g).
    // Absent = planner shows honest grams only, never an invented count.
    groceryUnitLabel: { type: String, trim: true, default: null },
    groceryUnitPlural: { type: String, trim: true, default: null },
    groceryUnitGrams: { type: Number, default: null },
    source: {
      type: String,
      default: 'getsparkd',
    },
    // Coach draft food whose label is not fully known yet ("60-calorie
    // buns", lookup came up empty): missing macros are stored 0 ONLY
    // because the schema requires numbers, and these two fields are the
    // truth. Recipes using it stay drafts — publishing is blocked until
    // update_food fills the label in — and the client logger never shows it.
    nutritionIncomplete: { type: Boolean, default: false },
    missingNutritionFields: { type: [String], default: [] },
    // UPC/EAN barcode — populated when the item was first discovered via a scan
    barcode: {
      type: String,
      trim: true,
      default: null,
      index: true,    // fast lookup by barcode on future scans
      sparse: true,   // only index docs that have a barcode value
    },
    // Additional scan identifiers (EAN-13 variants, GTIN, etc.) mapped to this item.
    barcodeIdentifiers: {
      type: [String],
      default: [],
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
    collection: 'getsparkdfoods',
  }
);

// ── Indexes ──────────────────────────────────────────────────────────────────

// Full-text search index — name weighted higher than aliases
getSparkdFoodSchema.index(
  { name: 'text', aliases: 'text' },
  {
    weights: { name: 10, aliases: 5 },
    name: 'getsparkd_food_text',
  }
);

// Case-insensitive name index for exact/prefix lookups
getSparkdFoodSchema.index({ name: 1 });
// Fast cache lookup across alternate barcode encodings.
getSparkdFoodSchema.index({ barcodeIdentifiers: 1 });

// ── Virtuals ─────────────────────────────────────────────────────────────────

// Expose gsId as "id" so the shape matches the FoodItem interface on the frontend
getSparkdFoodSchema.virtual('id').get(function () {
  return this.gsId;
});

getSparkdFoodSchema.set('toJSON', {
  virtuals: true,
  transform: (_doc, ret) => {
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('GetSparkdFood', getSparkdFoodSchema);
