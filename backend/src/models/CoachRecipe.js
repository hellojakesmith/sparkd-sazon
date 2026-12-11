const mongoose = require('mongoose');

/**
 * A recipe Diana (the coach) publishes for every client.
 *
 * Global, like GetSparkdFood — deliberately NOT tenant-scoped: each user has
 * their own tenantId in this codebase, so a tenant filter here would hide
 * the coach's menu from her clients. Writes are coach-only (requireCoach);
 * clients only ever see status 'published'.
 *
 * Ingredients reference GetSparkdFood.gsId plus a base amount in that food's
 * servingUnit. Macros are always computed server-side from the food records
 * — totals are never hand-typed or stored here.
 */
const coachRecipeSchema = new mongoose.Schema(
  {
    coachId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    category: { type: String, enum: ['breakfast', 'lunch', 'dinner', 'snack'], required: true, index: true },
    status: { type: String, enum: ['draft', 'published'], default: 'draft', index: true },
    prepTimeMinutes: { type: Number, default: 0, min: 0 },
    cookTimeMinutes: { type: Number, default: 0, min: 0 },
    instructions: [{ type: String }],
    ingredients: [
      {
        _id: false,
        foodId: { type: String, required: true, trim: true }, // GetSparkdFood.gsId
        amount: { type: Number, required: true, min: 0 },     // in the food's servingUnit
        tag: { type: String, enum: ['protein', 'carb', 'fat', 'fixed'], default: 'fixed' },
        // Menu-import provenance (absent for panel-created recipes): the line
        // as written, its normalization into the food unit for ONE serving,
        // the whole-recipe amount, and the store form when it differs.
        originalText: { type: String, default: null },
        writtenQuantity: { type: Number, default: null },
        writtenUnit: { type: String, default: null },
        normalizedAmount: { type: Number, default: null },
        normalizedUnit: { type: String, default: null },
        wholeRecipeAmount: { type: Number, default: null },
        prepNote: { type: String, default: '' },
        optional: { type: Boolean, default: false },
        substitution: { type: String, default: null },
        conversion: { type: String, default: null },
        scaleBounds: { type: mongoose.Schema.Types.Mixed, default: null },
        purchaseFoodId: { type: String, default: null },
      },
    ],
    // Lunch & Dinner book dishes: category stays the primary slot, this is
    // every slot the dish can fill (scaled to that slot). Empty = [category].
    eligibleCategories: { type: [String], default: [] },
    tags: { type: [String], default: [] },
    alcohol: { type: Boolean, default: false },
    servingsMade: { type: Number, default: null },
    servingDefinition: { type: String, default: null },
    // Printed book macros, preserved for review only — scaling always uses
    // macros computed from ingredients. variancePercent = computed vs printed kcal.
    statedMacros: { type: mongoose.Schema.Types.Mixed, default: null },
    variancePercent: { type: Number, default: null },
    source: { type: mongoose.Schema.Types.Mixed, default: null }, // {book, page, section, notes}
    sourceIngredients: { type: [mongoose.Schema.Types.Mixed], default: [] },
    unquantifiedIngredients: { type: [String], default: [] },
    reviewFlags: { type: [String], default: [] },
    // Stable caller-supplied ID for idempotent MCP imports (src/mcp).
    // Null for recipes created in the coach panel; unique per coach below.
    externalId: { type: String, default: null, trim: true },
    // Diana's menu position within the recipe's client tab (MCP reorder_menu
    // writes 10, 20, 30…; lunch and dinner share one tab, so one field is
    // enough). Null = never ordered: after ordered recipes, alphabetical.
    sortOrder: { type: Number, default: null },
    // Photo in GridFS, served via GET /sazon/recipes/:id/photo
    photoFileId: { type: mongoose.Schema.Types.ObjectId, default: null },
    photoContentType: { type: String, default: null },
    // True = Diana uploaded this GridFS photo (it overrides the static book
    // photo). False = seeded book photo, served statically from the CDN.
    // Null = pre-flag row; seedMenu.classifyRecipePhotos backfills it from
    // GridFS metadata at backend init.
    photoIsCoachUpload: { type: Boolean, default: null },
  },
  { timestamps: true }
);

coachRecipeSchema.index({ status: 1, category: 1, name: 1 });
// Menu tabs match published recipes by eligible slot (multikey).
coachRecipeSchema.index({ status: 1, eligibleCategories: 1 });
coachRecipeSchema.index(
  { coachId: 1, externalId: 1 },
  { unique: true, partialFilterExpression: { externalId: { $type: 'string' } } }
);

module.exports = mongoose.model('CoachRecipe', coachRecipeSchema);
