const mongoose = require('mongoose');
const { foodSnapshotSchema } = require('./schemas/foodSnapshot');

const mealSchema = new mongoose.Schema(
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
    type: {
      type: String,
      enum: ['breakfast', 'lunch', 'dinner', 'snack'],
      required: true,
    },
    foodItem: {
      type: foodSnapshotSchema,
      required: true,
    },
    quantity: {
      type: Number,
      required: true,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
    // Photos stored in GridFS
    photoFileIds: [{ type: mongoose.Schema.Types.ObjectId }],
    photoContentTypes: [{ type: String }],
  },
  {
    timestamps: true,
  }
);

// Create compound indexes
mealSchema.index({ tenantId: 1, userId: 1, timestamp: -1 });

module.exports = mongoose.model('Meal', mealSchema);
