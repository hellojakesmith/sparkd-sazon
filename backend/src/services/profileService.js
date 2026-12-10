const UserProfile = require('../models/UserProfile');
const aiService = require('./aiService');
const { calculateFiberTarget } = require('./macroTargets');

const DEFAULT_MEAL_PREFERENCES = {
  breakfast: 1,
  lunch: 1,
  dinner: 1,
  snacks: 1,
};

// Atwater factors: 4 kcal/g protein, 4 kcal/g carbs, 9 kcal/g fat.
// Keeps dailyCalories coherent with the macro targets even if an older client
// posts a stale calorie value. Single source of truth on the server.
function caloriesFromMacros(macros) {
  const p = Math.max(0, Number(macros?.protein) || 0);
  const c = Math.max(0, Number(macros?.carbs) || 0);
  const f = Math.max(0, Number(macros?.fat) || 0);
  return Math.round(p * 4 + c * 4 + f * 9);
}

const MACRO_DRIVING_FIELDS = [
  'height',
  'weight',
  'age',
  'gender',
  'activityLevel',
  'goal',
  'dietaryPreference',
];

function hasValue(value) {
  return value !== undefined && value !== null && value !== '';
}

function toNumberOrZero(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function normalizeMacros(macros, fallbackMacros = null, dailyCalories = null, dietaryPreference = 'no_restrictions') {
  const resolvedDailyCalories = Number(dailyCalories ?? fallbackMacros?.dailyCalories ?? 0);
  const resolvedFiber = Number(macros?.fiber);
  return {
    protein: toNumberOrZero(macros?.protein ?? fallbackMacros?.protein),
    carbs: toNumberOrZero(macros?.carbs ?? fallbackMacros?.carbs),
    fat: toNumberOrZero(macros?.fat ?? fallbackMacros?.fat),
    fiber: Number.isFinite(resolvedFiber) && resolvedFiber > 0
      ? resolvedFiber
      : resolvedDailyCalories > 0
        ? calculateFiberTarget(resolvedDailyCalories, dietaryPreference)
        : toNumberOrZero(fallbackMacros?.fiber),
  };
}

function shouldRecalculateMacros(existingProfile, profileData) {
  if (!existingProfile) return true;
  return MACRO_DRIVING_FIELDS.some((field) =>
    hasValue(profileData[field]) && String(profileData[field]) !== String(existingProfile[field])
  );
}

function hasInvalidMacros(macros) {
  if (!macros) return true;
  return !Number.isFinite(Number(macros.protein))
    || !Number.isFinite(Number(macros.carbs))
    || !Number.isFinite(Number(macros.fat))
    || !Number.isFinite(Number(macros.fiber));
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
  // Precedence: if the client posted a usable macros object (all four fields,
  // including fiber, finite), trust it — that's the user's explicit intent
  // for this save. Only fall back to server-side recalculation when they
  // didn't post macros at all, or what they posted is malformed. Previously
  // this checked the *existing stored* record instead of what was just
  // posted, so any profile with invalid/missing stored macros (e.g. any
  // account created before fiber was tracked) had its posted macros
  // silently discarded and replaced on every single save.
  const recalculateMacros = profileData.macros
    ? hasInvalidMacros(profileData.macros)
    : shouldRecalculateMacros(existingProfile, profileData);

  if (recalculateMacros) {
    const source = {
      ...(existingProfile || {}),
      ...profileData,
    };
    const recalculated = await aiService.calculateMacros({
      heightCm: Number(source.height) || 0,
      weightKg: Number(source.weight) || 0,
      age: Number(source.age) || 0,
      gender: source.gender,
      activityLevel: source.activityLevel,
      goal: source.goal,
      dietaryPreference: source.dietaryPreference || 'no_restrictions',
    });
    normalizedData.dailyCalories = recalculated.dailyCalories;
    normalizedData.macros = normalizeMacros(recalculated.macros, null, recalculated.dailyCalories, normalizedData.dietaryPreference || source.dietaryPreference);
  } else if (profileData.macros) {
    normalizedData.dailyCalories = caloriesFromMacros(profileData.macros);
    normalizedData.macros = normalizeMacros(
      profileData.macros,
      existingProfile?.macros,
      normalizedData.dailyCalories,
      normalizedData.dietaryPreference || existingProfile?.dietaryPreference
    );
  }

  const profile = await UserProfile.findOneAndUpdate(
    { userId, tenantId },
    {
      ...normalizedData,
      mealPreferences: normalizedMealPreferences,
      userId,
      tenantId,
    },
    {
      new: true,
      upsert: true,
      runValidators: true,
      setDefaultsOnInsert: true,
    }
  );

  const plainProfile = profile.toObject ? profile.toObject() : profile;
  return {
    ...plainProfile,
    macros: normalizeMacros(
      plainProfile.macros,
      normalizedData.macros,
      plainProfile.dailyCalories ?? normalizedData.dailyCalories,
      plainProfile.dietaryPreference ?? normalizedData.dietaryPreference
    ),
    dailyCalories: Number.isFinite(Number(plainProfile.dailyCalories))
      ? plainProfile.dailyCalories
      : normalizedData.dailyCalories,
  };
};

// Get user profile
const getUserProfile = async (userId, tenantId) => {
  const profile = await UserProfile.findOne({ userId, tenantId });
  if (!profile) return null;

  const needsMacroRepair = hasInvalidMacros(profile.macros);

  if (needsMacroRepair) {
    const recalculated = await aiService.calculateMacros({
      heightCm: Number(profile.height) || 0,
      weightKg: Number(profile.weight) || 0,
      age: Number(profile.age) || 0,
      gender: profile.gender,
      activityLevel: profile.activityLevel,
      goal: profile.goal,
      dietaryPreference: profile.dietaryPreference || 'no_restrictions',
    });
    profile.macros = normalizeMacros(recalculated.macros, profile.macros, recalculated.dailyCalories, profile.dietaryPreference);
    profile.dailyCalories = recalculated.dailyCalories;

    await UserProfile.findOneAndUpdate(
      { userId, tenantId },
      {
        macros: profile.macros,
        dailyCalories: profile.dailyCalories,
      },
      { new: false }
    );
  } else {
    profile.macros = normalizeMacros(profile.macros, null, profile.dailyCalories, profile.dietaryPreference);
  }

  return {
    ...(profile.toObject ? profile.toObject() : profile),
    macros: normalizeMacros(profile.macros, null, profile.dailyCalories, profile.dietaryPreference),
  };
};

// Delete user profile
const deleteUserProfile = async (userId, tenantId) => {
  await UserProfile.findOneAndDelete({ userId, tenantId });
};

module.exports = {
  saveUserProfile,
  getUserProfile,
  deleteUserProfile,
  caloriesFromMacros,
};
