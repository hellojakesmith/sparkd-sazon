const UserProfile = require('../models/UserProfile');
const { calculateFiberTarget } = require('./macroTargets');

// Spark'd Sazon: clients already know their targets. dailyCalories and
// macros are stored exactly as entered (PUT /sazon/setup is the main writer;
// this generic profile save must never recalculate or "repair" them from
// body stats — the ported Nutra Vida version did, and that is gone). The
// only derived value left is a fiber goal when none was supplied.

const DEFAULT_MEAL_PREFERENCES = { breakfast: 1, lunch: 1, dinner: 1, snacks: 2 };

function toNumberOrZero(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

// Kept for callers that display an Atwater cross-check; never stored over
// an entered calorie target.
function caloriesFromMacros(macros) {
  const p = Math.max(0, Number(macros?.protein) || 0);
  const c = Math.max(0, Number(macros?.carbs) || 0);
  const f = Math.max(0, Number(macros?.fat) || 0);
  return Math.round(p * 4 + c * 4 + f * 9);
}

function normalizeMacros(macros, fallbackMacros = null, dailyCalories = null, dietaryPreference = 'no_restrictions') {
  const resolvedDailyCalories = Number(dailyCalories ?? 0);
  const fiber = Number(macros?.fiber ?? fallbackMacros?.fiber);
  return {
    protein: toNumberOrZero(macros?.protein ?? fallbackMacros?.protein),
    carbs: toNumberOrZero(macros?.carbs ?? fallbackMacros?.carbs),
    fat: toNumberOrZero(macros?.fat ?? fallbackMacros?.fat),
    fiber: Number.isFinite(fiber) && fiber > 0
      ? fiber
      : resolvedDailyCalories > 0
        ? calculateFiberTarget(resolvedDailyCalories, dietaryPreference)
        : 0,
  };
}

// Create or update user profile
const saveUserProfile = async (userId, tenantId, profileData) => {
  const existingProfile = await UserProfile.findOne({ userId, tenantId }).lean();
  const normalizedMealPreferences = {
    ...DEFAULT_MEAL_PREFERENCES,
    ...(existingProfile?.mealPreferences || {}),
    ...(profileData.mealPreferences || {}),
  };
  const normalizedData = { ...profileData };
  if (profileData.macros) {
    normalizedData.macros = normalizeMacros(
      profileData.macros,
      existingProfile?.macros,
      profileData.dailyCalories ?? existingProfile?.dailyCalories,
      normalizedData.dietaryPreference || existingProfile?.dietaryPreference
    );
  }
  const profile = await UserProfile.findOneAndUpdate(
    { userId, tenantId },
    { ...normalizedData, mealPreferences: normalizedMealPreferences, userId, tenantId },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  );
  const plain = profile.toObject ? profile.toObject() : profile;
  return { ...plain, macros: normalizeMacros(plain.macros, null, plain.dailyCalories, plain.dietaryPreference) };
};

// Get user profile
const getUserProfile = async (userId, tenantId) => {
  const profile = await UserProfile.findOne({ userId, tenantId });
  if (!profile) return null;
  const plain = profile.toObject ? profile.toObject() : profile;
  return { ...plain, macros: normalizeMacros(plain.macros, null, plain.dailyCalories, plain.dietaryPreference) };
};

// Delete user profile
const deleteUserProfile = async (userId, tenantId) => {
  await UserProfile.findOneAndDelete({ userId, tenantId });
};

module.exports = { saveUserProfile, getUserProfile, deleteUserProfile, caloriesFromMacros };
