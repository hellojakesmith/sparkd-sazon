const mongoose = require('mongoose');

// Spark'd Sazon: dailyCalories + macros are the client's ENTERED targets
// (PUT /sazon/setup writes them here so the logger/planner share one
// ledger) and mealPreferences holds the slot counts. Body stats are
// optional profile detail — nothing calculates targets from them.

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
    dietaryPreference: {
      type: String,
      enum: [
        'no_restrictions',
        'vegetarian',
        'vegan',
        'pescatarian',
        'keto',
        'dairy_free',
        'gluten_free',
        'high_protein',
      ],
      default: 'no_restrictions',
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
  }
);

// Create compound index
userProfileSchema.index({ tenantId: 1, userId: 1 }, { unique: true });

module.exports = mongoose.model('UserProfile', userProfileSchema);
