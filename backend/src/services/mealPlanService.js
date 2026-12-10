const MealPlan = require('../models/MealPlan');
const { normalizeMealPlanEntry } = require('../utils/foodSnapshot');

function normalizeMealPlanData(mealPlanData = {}) {
  const normalized = { ...mealPlanData };

  ['breakfast', 'lunch', 'dinner'].forEach((slot) => {
    if (mealPlanData[slot]) {
      normalized[slot] = normalizeMealPlanEntry(mealPlanData[slot]);
    }
  });

  if (Array.isArray(mealPlanData.snacks)) {
    normalized.snacks = mealPlanData.snacks.map(normalizeMealPlanEntry);
  }

  return normalized;
}

// Create meal plan
const createMealPlan = async (userId, tenantId, mealPlanData) => {
  const mealPlan = await MealPlan.create({
    ...normalizeMealPlanData(mealPlanData),
    userId,
    tenantId,
  });

  return mealPlan;
};

// Get user meal plans
const getMealPlans = async (userId, tenantId, filters = {}) => {
  const query = { userId, tenantId, ...filters };
  const mealPlans = await MealPlan.find(query).sort({ date: -1 });
  return mealPlans;
};

// Get meal plans by date range
const getMealPlansByDateRange = async (userId, tenantId, startDate, endDate) => {
  const mealPlans = await MealPlan.find({
    userId,
    tenantId,
    date: {
      $gte: startDate,
      $lte: endDate,
    },
  }).sort({ date: -1 });

  return mealPlans;
};

// Get single meal plan by id
const getMealPlanById = async (mealPlanId, userId, tenantId) => {
  const mealPlan = await MealPlan.findOne({ _id: mealPlanId, userId, tenantId });

  if (!mealPlan) {
    throw new Error('Meal plan not found');
  }

  return mealPlan;
};

// Update meal plan
const updateMealPlan = async (mealPlanId, userId, tenantId, updateData) => {
  const mealPlan = await MealPlan.findOneAndUpdate(
    { _id: mealPlanId, userId, tenantId },
    normalizeMealPlanData(updateData),
    { new: true, runValidators: true }
  );

  if (!mealPlan) {
    throw new Error('Meal plan not found');
  }

  return mealPlan;
};

// Delete meal plan
const deleteMealPlan = async (mealPlanId, userId, tenantId) => {
  const mealPlan = await MealPlan.findOneAndDelete({ _id: mealPlanId, userId, tenantId });

  if (!mealPlan) {
    throw new Error('Meal plan not found');
  }

  return mealPlan;
};

module.exports = {
  createMealPlan,
  getMealPlans,
  getMealPlansByDateRange,
  getMealPlanById,
  updateMealPlan,
  deleteMealPlan,
};
