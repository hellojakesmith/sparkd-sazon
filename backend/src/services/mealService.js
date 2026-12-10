const Meal = require('../models/Meal');
const { normalizeFoodSnapshot } = require('../utils/foodSnapshot');

const SAZON_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SAZON_SLOT_RE = /^(breakfast|lunch|dinner|snack)-[1-9]\d*$/;

function normalizeMealData(mealData = {}) {
  const rawFoodItem = mealData.foodItem || mealData;
  const out = { ...mealData, foodItem: normalizeFoodSnapshot(rawFoodItem) };
  // Optional Spark'd Sazon off-menu assignment (see Meal model). Bad shapes
  // are a 400, never silently stored where day computation would miss them.
  if (out.sazonDate != null && !SAZON_DATE_RE.test(String(out.sazonDate))) {
    const err = new Error('sazonDate must be YYYY-MM-DD'); err.statusCode = 400; throw err;
  }
  if (out.sazonSlotId != null && !SAZON_SLOT_RE.test(String(out.sazonSlotId))) {
    const err = new Error('sazonSlotId must look like lunch-1'); err.statusCode = 400; throw err;
  }
  return out;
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
