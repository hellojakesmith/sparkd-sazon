const Meal = require('../models/Meal');
const { normalizeFoodSnapshot } = require('../utils/foodSnapshot');

function normalizeMealData(mealData = {}) {
  const rawFoodItem = mealData.foodItem || mealData;

  return {
    ...mealData,
    foodItem: normalizeFoodSnapshot(rawFoodItem),
  };
}

// Create meal
const createMeal = async (userId, tenantId, mealData) => {
  const meal = await Meal.create({
    ...normalizeMealData(mealData),
    userId,
    tenantId,
  });

  return meal;
};

// Get user meals
const getUserMeals = async (userId, tenantId, filters = {}) => {
  const query = { userId, tenantId, ...filters };
  const meals = await Meal.find(query).sort({ timestamp: -1 });
  return meals;
};

// Get meals by date range
const getMealsByDateRange = async (userId, tenantId, startDate, endDate) => {
  const meals = await Meal.find({
    userId,
    tenantId,
    timestamp: {
      $gte: startDate,
      $lte: endDate,
    },
  }).sort({ timestamp: -1 });

  return meals;
};

// Update meal
const updateMeal = async (mealId, userId, tenantId, updateData) => {
  const meal = await Meal.findOneAndUpdate(
    { _id: mealId, userId, tenantId },
    normalizeMealData(updateData),
    { new: true, runValidators: true }
  );

  if (!meal) {
    throw new Error('Meal not found');
  }

  return meal;
};

// Delete meal
const deleteMeal = async (mealId, userId, tenantId) => {
  const meal = await Meal.findOneAndDelete({ _id: mealId, userId, tenantId });

  if (!meal) {
    throw new Error('Meal not found');
  }

  return meal;
};

module.exports = {
  createMeal,
  getUserMeals,
  getMealsByDateRange,
  updateMeal,
  deleteMeal,
};
