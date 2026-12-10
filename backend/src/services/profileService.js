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

function normalizeMacros(macros, fallbackMacros = null, dailyCalories = null) {
  const resolvedDailyCalories = Number(dailyCalories ?? 0);
  const fiber = Number(macros?.fiber ?? fallbackMacros?.fiber);
  return {
    protein: toNumberOrZero(macros?.protein ?? fallbackMacros?.protein),
    carbs: toNumberOrZero(macros?.carbs ?? fallbackMacros?.carbs),
    fat: toNumberOrZero(macros?.fat ?? fallbackMacros?.fat),
    fiber: Number.isFinite(fiber) && fiber > 0
      ? fiber
      : resolvedDailyCalories > 0
        ? calculateFiberTarget(resolvedDailyCalories)
        : 0,
  };
}

/** Response shape: normalized macros, and no legacy dietaryPreference. */
function profileView(profile) {
  const plain = profile.toObject ? profile.toObject() : { ...profile };
  delete plain.dietaryPreference;
  return { ...plain, macros: normalizeMacros(plain.macros, null, plain.dailyCalories) };
}

/**
 * Present-field validation for the generic writer: PUT /sazon/setup has
 * its own strict rules, but this save must not be the back door that
 * stores negative targets or absurd meal counts into the same ledger.
 * Absent/null fields are left alone (0 targets = not configured yet).
 */
function validateProfileData(profileData = {}) {
  const bad = (m) => { const e = new Error(m); e.statusCode = 400; return e; };
  const range = (value, label, max) => {
    if (value === undefined || value === null) return;
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0 || n > max) throw bad(`${label} must be a number 0-${max}`);
  };
  range(profileData.dailyCalories, 'dailyCalories', 10000);
  for (const [key, max] of [['protein', 1000], ['carbs', 1500], ['fat', 600], ['fiber', 200]]) {
    range(profileData.macros?.[key], `macros.${key}`, max);
  }
  for (const key of ['breakfast', 'lunch', 'dinner', 'snacks']) {
    const v = profileData.mealPreferences?.[key];
    if (v !== undefined && v !== null && (!Number.isInteger(Number(v)) || Number(v) < 0 || Number(v) > 4)) {
      throw bad(`mealPreferences.${key} must be an integer 0-4`);
    }
  }
  for (const key of ['stepGoal', 'activeCalorieGoal', 'exerciseGoalMinutes', 'sleepGoalMinutes']) {
    range(profileData[key], key, 100000);
  }
}

// Create or update user profile
const saveUserProfile = async (userId, tenantId, profileData) => {
  validateProfileData(profileData);
  const existingProfile = await UserProfile.findOne({ userId, tenantId }).lean();
  const normalizedMealPreferences = {
    ...DEFAULT_MEAL_PREFERENCES,
    ...(existingProfile?.mealPreferences || {}),
    ...(profileData.mealPreferences || {}),
  };
  const normalizedData = { ...profileData };
  // Removed from the product: never accepted back in, even from an old client.
  delete normalizedData.dietaryPreference;
  delete normalizedData._id;
  delete normalizedData.__v;
  if (profileData.macros) {
    normalizedData.macros = normalizeMacros(
      profileData.macros,
      existingProfile?.macros,
      profileData.dailyCalories ?? existingProfile?.dailyCalories
    );
  }
  const profile = await UserProfile.findOneAndUpdate(
    { userId, tenantId },
    { ...normalizedData, mealPreferences: normalizedMealPreferences, userId, tenantId },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  );
  return profileView(profile);
};

// Get user profile
const getUserProfile = async (userId, tenantId) => {
  const profile = await UserProfile.findOne({ userId, tenantId });
  if (!profile) return null;
  return profileView(profile);
};

// Delete user profile
const deleteUserProfile = async (userId, tenantId) => {
  await UserProfile.findOneAndDelete({ userId, tenantId });
};

module.exports = { saveUserProfile, getUserProfile, deleteUserProfile, caloriesFromMacros };
