const mongoose = require('mongoose');

const nutritionFields = {
  calories: Number,
  protein: Number,
  carbs: Number,
  fat: Number,
  fiber: Number,
  sugar: Number,
  sodium: Number,
};

const nutritionSchema = new mongoose.Schema(nutritionFields, { _id: false });

const foodSnapshotSchema = new mongoose.Schema(
  {
    foodId: String,
    gsId: String,
    name: { type: String, required: true },
    brand: String,
    source: String,
    servingSize: Number,
    servingUnit: String,
    servingNote: String,
    ...nutritionFields,
  },
  { _id: false }
);

const foodLineItemSchema = new mongoose.Schema(
  {
    foodItem: {
      type: foodSnapshotSchema,
      required: true,
    },
    quantity: {
      type: Number,
      required: true,
      default: 1,
      min: 0,
    },
  },
  { _id: false }
);

module.exports = {
  nutritionSchema,
  foodSnapshotSchema,
  foodLineItemSchema,
};
