const mongoose = require('mongoose');
const { foodLineItemSchema, nutritionSchema } = require('./schemas/foodSnapshot');

const mealPlanEntrySchema = new mongoose.Schema(
  {
    name: String,
    ingredients: [String],
    lineItems: [foodLineItemSchema],
    nutrition: nutritionSchema,
  },
  { _id: false }
);

const mealPlanSchema = new mongoose.Schema(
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
    date: {
      type: Date,
      required: true,
    },
    breakfast: mealPlanEntrySchema,
    lunch: mealPlanEntrySchema,
    dinner: mealPlanEntrySchema,
    snacks: [mealPlanEntrySchema],
    totalNutrition: nutritionSchema,
  },
  {
    timestamps: true,
  }
);

// Create compound indexes
mealPlanSchema.index({ tenantId: 1, userId: 1, date: -1 });

module.exports = mongoose.model('MealPlan', mealPlanSchema);
