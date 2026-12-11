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
    // Spark'd Sazon off-menu assignment. sazonDate is the client's
    // YYYY-MM-DD and wins over timestamp in day computation; without it the
    // meal counts toward its timestamp's UTC date. sazonSlotId (e.g.
    // 'lunch-1') fills that slot; null = unassigned, still deducted.
    sazonDate: { type: String, default: null },
    sazonSlotId: { type: String, default: null },
    // Set only when this food was logged from one of the client's own
    // recipes, so Today can show that recipe's photo. Old logs have no
    // stored link and are not guessed at.
    myRecipeId: { type: mongoose.Schema.Types.ObjectId, ref: 'MyRecipe', default: null },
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
mealSchema.index({ tenantId: 1, userId: 1, sazonDate: 1 });
// Coach insights / account deletion query by user(s) alone, no tenant.
mealSchema.index({ userId: 1, sazonDate: 1 });
mealSchema.index({ userId: 1, timestamp: -1 });

module.exports = mongoose.model('Meal', mealSchema);
