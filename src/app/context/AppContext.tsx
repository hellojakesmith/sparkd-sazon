import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { UserProfile, Meal, Recipe, MealPlan } from '../data/mockData';
import { mealService } from '../services/mealService';
import { recipeService } from '../services/recipeService';
import { mealPlanService } from '../services/mealPlanService';
import { profileService } from '../services/profileService';
import { userSettingsService } from '../services/userSettingsService';
import { useAuth } from './AuthContext';

interface AppContextType {
  userProfile: UserProfile | null;
  setUserProfile: (profile: UserProfile) => Promise<void>;
  meals: Meal[];
  mealsLoading: boolean;
  addMeal: (meal: Omit<Meal, 'id'>) => Promise<void>;
  updateMeal: (mealId: string, updates: Partial<Omit<Meal, 'id'>>) => Promise<void>;
  removeMeal: (mealId: string) => Promise<void>;
  recipes: Recipe[];
  recipesLoading: boolean;
  addRecipe: (recipe: Omit<Recipe, 'id'>) => Promise<Recipe>;
  updateRecipe: (recipeId: string, updates: Partial<Omit<Recipe, 'id'>>) => Promise<Recipe>;
  removeRecipe: (recipeId: string) => Promise<void>;
  refreshRecipes: () => Promise<void>;
  mealPlans: MealPlan[];
  mealPlansLoading: boolean;
  addMealPlan: (plan: Omit<MealPlan, 'id'>) => Promise<void>;
  removeMealPlan: (planId: string) => Promise<void>;
  onboardingComplete: boolean;
  setOnboardingComplete: (complete: boolean) => void;
  units: 'metric' | 'imperial';
  updateUnits: (u: 'metric' | 'imperial') => Promise<void>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const [userProfile, setUserProfileState] = useState<UserProfile | null>(null);
  const [meals, setMeals] = useState<Meal[]>([]);
  const [mealsLoading, setMealsLoading] = useState(false);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [recipesLoading, setRecipesLoading] = useState(false);
  const [mealPlans, setMealPlans] = useState<MealPlan[]>([]);
  const [mealPlansLoading, setMealPlansLoading] = useState(false);
  const [onboardingComplete, setOnboardingComplete] = useState(false);
  const [units, setUnits] = useState<'metric' | 'imperial'>('metric');

  const refreshRecipes = useCallback(async () => {
    setRecipesLoading(true);
    try {
      const fetched = await recipeService.getRecipes();
      setRecipes(fetched);
    } catch {
      // Not logged in yet or network error — keep current state
    } finally {
      setRecipesLoading(false);
    }
  }, []);

  // Load unit preference alongside profile
  useEffect(() => {
    if (!isAuthenticated) { setUnits('metric'); return; }
    userSettingsService.getSettings()
      .then((s) => setUnits(s.units ?? 'metric'))
      .catch(() => {});
  }, [isAuthenticated]);

  // Load profile whenever auth state changes
  useEffect(() => {
    const loadProfile = async () => {
      if (!isAuthenticated) {
        setUserProfileState(null);
        setOnboardingComplete(false);
        return;
      }

      try {
        const profile = await profileService.getProfile();
        if (profile) {
          setUserProfileState(profile);
          setOnboardingComplete(true);
          return;
        }

        setUserProfileState(null);
        setOnboardingComplete(false);
      } catch {
        // Network/server error — keep user in onboarding flow until profile can be loaded
        setUserProfileState(null);
        setOnboardingComplete(false);
      }
    };

    loadProfile();
  }, [isAuthenticated]);

  // Load today's meals from the API on mount
  useEffect(() => {
    const loadTodaysMeals = async () => {
      setMealsLoading(true);
      try {
        const start = new Date();
        start.setHours(0, 0, 0, 0);
        const end = new Date();
        end.setHours(23, 59, 59, 999);
        const fetched = await mealService.getMeals(start, end);
        setMeals(fetched);
      } catch {
        // Not logged in yet or network error — start with empty state
      } finally {
        setMealsLoading(false);
      }
    };

    loadTodaysMeals();
  }, []);

  useEffect(() => {
    refreshRecipes();
  }, [refreshRecipes]);

  useEffect(() => {
    const loadMealPlans = async () => {
      setMealPlansLoading(true);
      try {
        const fetched = await mealPlanService.getMealPlans();
        setMealPlans(fetched);
      } catch {
        // Not logged in yet or network error — start with empty state
      } finally {
        setMealPlansLoading(false);
      }
    };

    loadMealPlans();
  }, []);

  const setUserProfile = async (profile: UserProfile) => {
    const saved = await profileService.saveProfile(profile);
    setUserProfileState(saved);
  };

  const addMeal = async (meal: Omit<Meal, 'id'>) => {
    const created = await mealService.createMeal(meal);
    setMeals((prev) => [...prev, created]);
  };

  const updateMeal = async (mealId: string, updates: Partial<Omit<Meal, 'id'>>) => {
    const updated = await mealService.updateMeal(mealId, updates);
    setMeals((prev) => prev.map((meal) => (meal.id === mealId ? updated : meal)));
  };

  const removeMeal = async (mealId: string) => {
    await mealService.deleteMeal(mealId);
    setMeals((prev) => prev.filter((m) => m.id !== mealId));
  };

  const addRecipe = async (recipe: Omit<Recipe, 'id'>): Promise<Recipe> => {
    const created = await recipeService.createRecipe(recipe);
    setRecipes((prev) => [...prev, created]);
    return created;
  };

  const updateRecipe = async (recipeId: string, updates: Partial<Omit<Recipe, 'id'>>): Promise<Recipe> => {
    const updated = await recipeService.updateRecipe(recipeId, updates);
    setRecipes((prev) => prev.map((r) => (r.id === recipeId ? updated : r)));
    return updated;
  };

  const removeRecipe = async (recipeId: string) => {
    await recipeService.deleteRecipe(recipeId);
    setRecipes((prev) => prev.filter((r) => r.id !== recipeId));
  };

  const addMealPlan = async (plan: Omit<MealPlan, 'id'>) => {
    const created = await mealPlanService.createMealPlan(plan);
    setMealPlans((prev) => [...prev, created]);
  };

  const updateUnits = async (u: 'metric' | 'imperial') => {
    const prev = units;
    setUnits(u);
    try {
      await userSettingsService.updateSettings({ units: u });
    } catch {
      setUnits(prev);
    }
  };

  const removeMealPlan = async (planId: string) => {
    await mealPlanService.deleteMealPlan(planId);
    setMealPlans((prev) => prev.filter((p) => p.id !== planId));
  };

  return (
    <AppContext.Provider
      value={{
        userProfile,
        setUserProfile,
        meals,
        mealsLoading,
        addMeal,
        updateMeal,
        removeMeal,
        recipes,
        recipesLoading,
        addRecipe,
        updateRecipe,
        removeRecipe,
        refreshRecipes,
        mealPlans,
        mealPlansLoading,
        addMealPlan,
        removeMealPlan,
        onboardingComplete,
        setOnboardingComplete,
        units,
        updateUnits,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}
