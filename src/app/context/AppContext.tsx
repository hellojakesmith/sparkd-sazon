import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { UserProfile, Meal } from '../types';
import { mealService } from '../services/mealService';
import { profileService } from '../services/profileService';
import { userSettingsService } from '../services/userSettingsService';
import { sazonService, type Macros, type SazonSetup } from '../services/sazonService';
import { useAuth } from './AuthContext';

interface AppContextType {
  /** Legacy physical profile (height/weight/age) — may be null for Sazon-only clients. */
  userProfile: UserProfile | null;
  setUserProfile: (profile: UserProfile) => Promise<void>;
  /** Spark'd Sazon setup: the client's targets + how many meals they eat. */
  sazonSetup: SazonSetup | null;
  sazonSetupLoading: boolean;
  sazonSetupError: string | null;
  refreshSazonSetup: () => Promise<SazonSetup | null>;
  /** Daily targets: Sazon setup first, legacy profile as a fallback. */
  targets: (Macros & { fiber?: number }) | null;
  meals: Meal[];
  mealsLoading: boolean;
  addMeal: (meal: Omit<Meal, 'id'>) => Promise<void>;
  /** Meals the server already created (whole-meal / saved-recipe log). */
  recordLoggedMeals: (meals: Meal[]) => void;
  updateMeal: (mealId: string, updates: Partial<Omit<Meal, 'id'>>) => Promise<void>;
  removeMeal: (mealId: string) => Promise<void>;
  onboardingComplete: boolean;
  units: 'metric' | 'imperial';
  updateUnits: (u: 'metric' | 'imperial') => Promise<void>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const [userProfile, setUserProfileState] = useState<UserProfile | null>(null);
  const [sazonSetup, setSazonSetup] = useState<SazonSetup | null>(null);
  const [sazonSetupLoading, setSazonSetupLoading] = useState(false);
  const [sazonSetupError, setSazonSetupError] = useState<string | null>(null);
  const [meals, setMeals] = useState<Meal[]>([]);
  const [mealsLoading, setMealsLoading] = useState(false);
  const [units, setUnits] = useState<'metric' | 'imperial'>('metric');

  const refreshSazonSetup = useCallback(async (): Promise<SazonSetup | null> => {
    setSazonSetupLoading(true);
    try {
      const setup = await sazonService.getSetup();
      setSazonSetup(setup);
      setSazonSetupError(null);
      return setup;
    } catch (err) {
      setSazonSetupError(err instanceof Error ? err.message : 'Could not load your setup');
      return null;
    } finally {
      setSazonSetupLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      setUnits('metric'); setUserProfileState(null); setSazonSetup(null);
      setSazonSetupError(null); setMeals([]);
      return;
    }
    userSettingsService.getSettings().then((s) => setUnits(s.units ?? 'metric')).catch(() => {});
    profileService.getProfile().then(setUserProfileState).catch(() => setUserProfileState(null));
    void refreshSazonSetup();
    setMealsLoading(true);
    const start = new Date(); start.setHours(0, 0, 0, 0);
    const end = new Date(); end.setHours(23, 59, 59, 999);
    mealService.getMeals(start, end).then(setMeals).catch(() => {}).finally(() => setMealsLoading(false));
  }, [isAuthenticated, refreshSazonSetup]);

  const targets: (Macros & { fiber?: number }) | null = sazonSetup?.targets
    ? { ...sazonSetup.targets, fiber: userProfile?.macros.fiber }
    : userProfile
      ? { calories: userProfile.dailyCalories, protein: userProfile.macros.protein,
          carbs: userProfile.macros.carbs, fat: userProfile.macros.fat, fiber: userProfile.macros.fiber }
      : null;

  // State only: every caller already saved through profileService and
  // passes the server's response. Re-saving it here sent the whole profile
  // back (ids, targets and all) on every Settings edit.
  const setUserProfile = async (profile: UserProfile) => {
    setUserProfileState(profile);
  };
  const addMeal = async (meal: Omit<Meal, 'id'>) => {
    const created = await mealService.createMeal(meal);
    setMeals((prev) => [...prev, created]);
  };
  const recordLoggedMeals = (created: Meal[]) => {
    setMeals((prev) => [...prev.filter((m) => !created.some((c) => c.id === m.id)), ...created]);
  };
  const updateMeal = async (mealId: string, updates: Partial<Omit<Meal, 'id'>>) => {
    const updated = await mealService.updateMeal(mealId, updates);
    setMeals((prev) => prev.map((m) => (m.id === mealId ? updated : m)));
  };
  const removeMeal = async (mealId: string) => {
    await mealService.deleteMeal(mealId);
    setMeals((prev) => prev.filter((m) => m.id !== mealId));
  };
  const updateUnits = async (u: 'metric' | 'imperial') => {
    const prev = units; setUnits(u);
    try { await userSettingsService.updateSettings({ units: u }); } catch { setUnits(prev); }
  };

  return (
    <AppContext.Provider value={{
      userProfile, setUserProfile, sazonSetup, sazonSetupLoading, sazonSetupError,
      refreshSazonSetup, targets, meals, mealsLoading, addMeal, recordLoggedMeals, updateMeal, removeMeal,
      onboardingComplete: !!sazonSetup?.configured, units, updateUnits,
    }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (context === undefined) throw new Error('useApp must be used within an AppProvider');
  return context;
}
