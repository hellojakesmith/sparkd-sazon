const mongoose = require('mongoose');
const Meal = require('../models/Meal');
const { normalizeFoodSnapshot } = require('../utils/foodSnapshot');
const { isRealDateString } = require('../utils/dates');

const SAZON_SLOT_RE = /^(breakfast|lunch|dinner|snack)-[1-9]\d*$/;
const MACRO_FIELDS = ['calories', 'protein', 'carbs', 'fat', 'fiber', 'sugar', 'sodium'];

function bad(message) {
  const err = new Error(message);
  err.statusCode = 400;
  return err;
}

function assertNonNegative(value, label) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) throw bad(`${label} must be a finite number >= 0`);
  return n;
}

/**
 * Whitelist + validate logger writes. Present fields only (partial updates
 * stay partial); a stored negative/NaN macro or impossible date would
 * silently corrupt the day ledger, so bad shapes are a 400 here, never
 * dropped or zeroed by the snapshot normaliser.
 */
function normalizeMealData(mealData = {}) {
  const out = {};
  for (const key of ['type', 'quantity', 'timestamp', 'sazonDate', 'sazonSlotId', 'myRecipeId']) {
    if (mealData[key] !== undefined) out[key] = mealData[key];
  }
  const rawFoodItem = mealData.foodItem || (mealData.name !== undefined ? mealData : null);
  if (rawFoodItem) {
    for (const key of MACRO_FIELDS) {
      if (rawFoodItem[key] !== undefined && rawFoodItem[key] !== null && rawFoodItem[key] !== '') {
        assertNonNegative(rawFoodItem[key], `foodItem.${key}`);
      }
    }
    if (rawFoodItem.servingSize !== undefined && rawFoodItem.servingSize !== null) {
      if (!(Number(rawFoodItem.servingSize) > 0) || !Number.isFinite(Number(rawFoodItem.servingSize))) {
        throw bad('foodItem.servingSize must be a positive number');
      }
    }
    out.foodItem = normalizeFoodSnapshot(rawFoodItem);
  }
  if (out.quantity !== undefined) out.quantity = assertNonNegative(out.quantity, 'quantity');
  if (out.timestamp !== undefined && Number.isNaN(new Date(out.timestamp).getTime())) {
    throw bad('timestamp must be a valid date');
  }
  // Optional Spark'd Sazon off-menu assignment (see Meal model).
  if (out.sazonDate != null && !isRealDateString(out.sazonDate)) {
    throw bad('sazonDate must be a real YYYY-MM-DD date');
  }
  if (out.sazonSlotId != null && !SAZON_SLOT_RE.test(String(out.sazonSlotId))) {
    throw bad('sazonSlotId must look like lunch-1');
  }
  // A photo reference only: the day ledger resolves it against the
  // owner's own recipes, so a foreign id can never surface a photo.
  if (out.myRecipeId != null && !mongoose.isValidObjectId(out.myRecipeId)) {
    throw bad('myRecipeId must be a recipe id');
  }
  return out;
}

// A slot assignment must name a slot that day actually has (current setup,
// or the day's snapshot for a past day). Lazy require: sazonService is the
// day-ledger owner and mealService must not create a load cycle with it.
async function assertSlotExists(userId, tenantId, data) {
  if (!data.sazonSlotId) return;
  const sazon = require('./sazon/sazonService');
  if (!(await sazon.slotExistsForDate(userId, tenantId, data.sazonDate, data.sazonSlotId))) {
    throw bad(`Unknown slot ${data.sazonSlotId} for the configured meals`);
  }
}

function mealIdQuery(mealId, userId, tenantId) {
  if (!mongoose.isValidObjectId(mealId)) {
    const err = new Error('Meal not found');
    err.statusCode = 404;
    throw err;
  }
  return { _id: mealId, userId, tenantId };
}

// Create meal
const createMeal = async (userId, tenantId, mealData) => {
  const data = normalizeMealData(mealData);
  await assertSlotExists(userId, tenantId, data);
  return Meal.create({ ...data, userId, tenantId });
};

// Get user meals
const getUserMeals = async (userId, tenantId, filters = {}) => {
  const query = { userId, tenantId, ...filters };
  const meals = await Meal.find(query).sort({ timestamp: -1 });
  return meals;
};

/** Meals counting toward one Sazon day: sazonDate when present, else the
 *  timestamp's UTC date — the same rule the day ledger reads by, so the
 *  Log can edit exactly what Today shows, past days included. */
const getMealsForSazonDate = async (userId, tenantId, date) => {
  if (!isRealDateString(date)) throw bad('sazonDate must be a real YYYY-MM-DD date');
  const start = new Date(`${date}T00:00:00.000Z`);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return Meal.find({
    userId, tenantId,
    $or: [
      { sazonDate: date },
      { sazonDate: null, timestamp: { $gte: start, $lt: end } },
      { sazonDate: { $exists: false }, timestamp: { $gte: start, $lt: end } },
    ],
  }).sort({ timestamp: 1 });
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
  const query = mealIdQuery(mealId, userId, tenantId);
  const data = normalizeMealData(updateData);
  await assertSlotExists(userId, tenantId, data);
  if (data.type && data.sazonSlotId === undefined) {
    // Editing breakfast -> lunch must move it: drop the stale slot and let
    // the day ledger map it by its new type.
    const existing = await Meal.findOne(query).select('type').lean();
    if (existing && existing.type !== data.type) data.sazonSlotId = null;
  }
  const meal = await Meal.findOneAndUpdate(query, data, { new: true, runValidators: true });

  if (!meal) {
    const err = new Error('Meal not found');
    err.statusCode = 404;
    throw err;
  }

  return meal;
};

// Delete meal
const deleteMeal = async (mealId, userId, tenantId) => {
  const meal = await Meal.findOneAndDelete(mealIdQuery(mealId, userId, tenantId));

  if (!meal) {
    const err = new Error('Meal not found');
    err.statusCode = 404;
    throw err;
  }

  return meal;
};

module.exports = {
  createMeal,
  getUserMeals,
  getMealsByDateRange,
  getMealsForSazonDate,
  updateMeal,
  deleteMeal,
};
