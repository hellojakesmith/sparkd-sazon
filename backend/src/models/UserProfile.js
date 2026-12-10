const mongoose = require('mongoose');

// Spark'd Sazon: dailyCalories + macros are the targets the client
// confirmed in setup (PUT /sazon/setup writes them here so the
// logger/planner share one ledger) and mealPreferences holds the slot
// counts. targetsSource says where they came from: assigned by the coach
// (the main path) or the optional calculator the client applied. Body
// stats are optional profile detail; the calculator's inputs land in them
// only when a calculated result is actually saved.

const userProfileSchema = new mongoose.Schema(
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
    height: {
      type: Number,
    },
    weight: {
      type: Number,
    },
    targetWeight: {
      type: Number,
      default: null,
    },
    age: {
      type: Number,
    },
    mealPreferences: {
      breakfast: { type: Number, min: 0, max: 6, default: 1 },
      lunch: { type: Number, min: 0, max: 6, default: 1 },
      dinner: { type: Number, min: 0, max: 6, default: 1 },
      snacks: { type: Number, min: 0, max: 6, default: 2 },
    },
    gender: {
      type: String,
      enum: ['male', 'female', 'other'],
    },
    activityLevel: {
      type: String,
      enum: ['sedentary', 'light', 'moderate', 'active', 'very-active'],
    },
    goal: {
      type: String,
      enum: ['lose', 'maintain', 'build'],
    },
    dailyCalories: {
      type: Number,
    },
    // Where dailyCalories/macros came from. Absent on pre-calculator
    // profiles (all coach-entered); setup defaults those to 'coach'.
    targetsSource: {
      type: String,
      enum: ['coach', 'calculated'],
    },
    macros: {
      protein: { type: Number, default: 0 },
      carbs: { type: Number, default: 0 },
      fat: { type: Number, default: 0 },
      fiber: { type: Number, default: 0 },
    },
    // Daily activity targets — defaulted from activityLevel client-side
    // and persisted here once the user changes them.
    stepGoal: {
      type: Number,
      default: null,
    },
    activeCalorieGoal: {
      type: Number,
      default: null,
    },
    // Minutes of exercise per day (seeded from activityLevel; overridable)
    exerciseGoalMinutes: {
      type: Number,
      default: null,
    },
    // Minutes of sleep per night (default 480 = 8h; overridable)
    sleepGoalMinutes: {
      type: Number,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: function (doc, ret) {
        // Removed from the product; a legacy DB value must never resurface.
        delete ret.dietaryPreference;
        return ret;
      },
    },
  }
);

// Create compound index
userProfileSchema.index({ tenantId: 1, userId: 1 }, { unique: true });

module.exports = mongoose.model('UserProfile', userProfileSchema);
