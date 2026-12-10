const mongoose = require('mongoose');
const { foodLineItemSchema, nutritionSchema } = require('./schemas/foodSnapshot');

const recipeSchema = new mongoose.Schema(
  {
    tenantId: {
      type: String,
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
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
    category: { type: String },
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

module.exports = mongoose.model('Recipe', recipeSchema);
