const mongoose = require('mongoose');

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
      required: true,
    },
    weight: {
      type: Number,
      required: true,
    },
    targetWeight: {
      type: Number,
      default: null,
    },
    age: {
      type: Number,
      required: true,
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
      snacks: { type: Number, min: 0, max: 6, default: 1 },
    },
    gender: {
      type: String,
      enum: ['male', 'female', 'other'],
      required: true,
    },
    activityLevel: {
      type: String,
      enum: ['sedentary', 'light', 'moderate', 'active', 'very-active'],
      required: true,
    },
    goal: {
      type: String,
      enum: ['lose', 'maintain', 'build'],
      required: true,
    },
    dailyCalories: {
      type: Number,
      required: true,
    },
    macros: {
      protein: { type: Number, required: true },
      carbs: { type: Number, required: true },
      fat: { type: Number, required: true },
      fiber: { type: Number, required: true, default: 0 },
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
