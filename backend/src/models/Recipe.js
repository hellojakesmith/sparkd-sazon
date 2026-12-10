const mongoose = require('mongoose');
const { foodLineItemSchema, nutritionSchema } = require('./schemas/foodSnapshot');

const recipeSchema = new mongoose.Schema(
  {
    tenantId: {
      type: String,
      required: function () { return !this.isPreset; },
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: function () { return !this.isPreset; },
    },
    name: {
      type: String,
      required: true,
    },
    servings: {
      type: Number,
      required: true,
      min: 1,
    },
    ingredients: [foodLineItemSchema],
    totalNutrition: nutritionSchema,
    perServingNutrition: nutritionSchema,
    // Preset / cookbook fields
    isPreset: { type: Boolean, default: false, index: true },
    sourceCommunityPostId: { type: mongoose.Schema.Types.ObjectId, ref: 'CommunityPost', default: null },
    source: { type: String },       // "Protein Girl Summer" | "Strong con Sazón"
    category: { type: String },     // breakfast | lunch_dinner | cocktails | desserts
    cookingInstructions: [{ type: String }],
    description: { type: String },
    tags: [{ type: String }],
    // Photos stored in GridFS
    photoFileIds: [{ type: mongoose.Schema.Types.ObjectId }],
    photoContentTypes: [{ type: String }],
  },
  {
    timestamps: true,
  }
);

recipeSchema.index({ tenantId: 1, userId: 1 });
recipeSchema.index({ isPreset: 1, category: 1 });

module.exports = mongoose.model('Recipe', recipeSchema);
