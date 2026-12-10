import type { UserProfile } from '../data/mockData';
import { aiService } from '../services/aiService';

export const ACTIVITY_MULTIPLIERS: Record<UserProfile['activityLevel'], number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  'very-active': 1.9,
};

export function estimateTDEE(
  heightCm: number,
  weightKg: number,
  age: number,
  gender: UserProfile['gender'],
  activityLevel: UserProfile['activityLevel']
): number {
  const offset = gender === 'male' ? 5 : gender === 'female' ? -161 : -78;
  const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + offset;
  return Math.round(bmr * (ACTIVITY_MULTIPLIERS[activityLevel] ?? 1.55));
}

/**
 * Recalculate daily calories + macros for a profile.
 * Returns a new profile with updated dailyCalories and macros.
 * Used whenever weight, goal, or activity level changes.
 */
export async function recalculateNutritionTargets(
  profile: UserProfile,
  dietaryPreference?: UserProfile['dietaryPreference']
): Promise<UserProfile> {
  const rec = await aiService.calculateMacros({
    heightCm: profile.height,
    weightKg: profile.weight,
    age: profile.age,
    gender: profile.gender,
    activityLevel: profile.activityLevel,
    goal: profile.goal,
    dietaryPreference: dietaryPreference ?? profile.dietaryPreference,
  });
  const macros = {
    protein: Number(rec.macros?.protein) || 0,
    carbs: Number(rec.macros?.carbs) || 0,
    fat: Number(rec.macros?.fat) || 0,
    fiber: Number(rec.macros?.fiber) || 0,
  };
  return {
    ...profile,
    dailyCalories: Number(rec.dailyCalories) || 0,
    macros,
  };
}
