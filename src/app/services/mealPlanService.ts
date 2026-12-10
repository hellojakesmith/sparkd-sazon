import { apiClient } from './api';
import { FoodItem, MealPlan, MealPlanItem } from '../data/mockData';

interface BackendMealItem {
  name: string;
  ingredients?: string[];
  lineItems?: Array<{
    foodItem: Partial<FoodItem> & {
      id?: string;
      gsId?: string;
      name: string;
      servingSize?: number;
      servingUnit?: string;
      source?: string;
      brand?: string;
    };
    quantity?: number;
  }>;
  nutrition: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber?: number;
  };
}

interface BackendMealPlan {
  _id: string;
  name: string;
  date: string;
  breakfast: BackendMealItem;
  lunch: BackendMealItem;
  dinner: BackendMealItem;
  snacks: BackendMealItem[];
  totalNutrition: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber?: number;
  };
}

const parseIngredientString = (str: string) => {
  const match = str.match(/^(.+?)\s+\((\d+(?:\.\d+)?)\s*([a-zA-Z]+)\)$/);
  const name = match ? match[1].trim() : str;
  const quantity = match ? parseFloat(match[2]) : 0;
  const unit = match ? match[3] : '';
  return {
    foodItem: {
      id: `saved-${name.toLowerCase().replace(/\s+/g, '-')}`,
      gsId: `saved-${name.toLowerCase().replace(/\s+/g, '-')}`,
      name,
      source: 'manual',
      calories: 0,
      protein: 0,
      carbs: 0,
      fat: 0,
      servingSize: quantity || 1,
      servingUnit: unit,
    },
    quantity,
  };
};

const normalizeLineItem = (lineItem: NonNullable<BackendMealItem['lineItems']>[number]) => {
  const foodItem = lineItem.foodItem;
  const resolvedId = foodItem.id ?? foodItem.gsId ?? `saved-${(foodItem.name ?? 'food').toLowerCase().replace(/\s+/g, '-')}`;
  const servingSize = Number(foodItem.servingSize ?? 1) || 1;
  return {
    foodItem: {
      id: resolvedId,
      gsId: foodItem.gsId ?? resolvedId,
      name: foodItem.name,
      brand: foodItem.brand,
      source: foodItem.source ?? 'manual',
      calories: Number(foodItem.calories ?? 0),
      protein: Number(foodItem.protein ?? 0),
      carbs: Number(foodItem.carbs ?? 0),
      fat: Number(foodItem.fat ?? 0),
      fiber: Number(foodItem.fiber ?? 0),
      servingSize,
      servingUnit: foodItem.servingUnit ?? '',
    } satisfies FoodItem,
    quantity: Number(lineItem.quantity ?? servingSize) || servingSize,
  };
};

const toMealPlanItem = (item: BackendMealItem): MealPlanItem => ({
  name: item.name,
  ingredients: (item.lineItems?.length
    ? item.lineItems.map(normalizeLineItem)
    : (item.ingredients ?? []).map(parseIngredientString)),
  nutrition: item.nutrition,
});

const toMealPlan = (m: BackendMealPlan): MealPlan => ({
  id: m._id,
  name: m.name,
  date: new Date(m.date),
  breakfast: toMealPlanItem(m.breakfast),
  lunch: toMealPlanItem(m.lunch),
  dinner: toMealPlanItem(m.dinner),
  snacks: m.snacks.map(toMealPlanItem),
  totalNutrition: m.totalNutrition,
});

const toBackendMealItem = (item: MealPlanItem): BackendMealItem => ({
  name: item.name,
  ingredients: item.ingredients.map((ing) => ing.foodItem.name),
  lineItems: item.ingredients.map((ing) => ({
    foodItem: {
      id: ing.foodItem.id,
      gsId: ing.foodItem.gsId ?? ing.foodItem.id,
      name: ing.foodItem.name,
      brand: ing.foodItem.brand,
      source: ing.foodItem.source ?? 'manual',
      calories: ing.foodItem.calories,
      protein: ing.foodItem.protein,
      carbs: ing.foodItem.carbs,
      fat: ing.foodItem.fat,
      fiber: ing.foodItem.fiber,
      sugar: ing.foodItem.sugar,
      sodium: ing.foodItem.sodium,
      servingSize: ing.foodItem.servingSize,
      servingUnit: ing.foodItem.servingUnit,
    },
    quantity: ing.quantity,
  })),
  nutrition: item.nutrition,
});

export const mealPlanService = {
  async getMealPlans(): Promise<MealPlan[]> {
    const response = await apiClient.get<BackendMealPlan[]>('/meal-plans');
    return (response.data ?? []).map(toMealPlan);
  },

  async createMealPlan(plan: Omit<MealPlan, 'id'>): Promise<MealPlan> {
    const response = await apiClient.post<BackendMealPlan>('/meal-plans', {
      name: plan.name,
      date: plan.date,
      breakfast: toBackendMealItem(plan.breakfast),
      lunch: toBackendMealItem(plan.lunch),
      dinner: toBackendMealItem(plan.dinner),
      snacks: plan.snacks.map(toBackendMealItem),
      totalNutrition: plan.totalNutrition,
    });
    return toMealPlan(response.data!);
  },

  async deleteMealPlan(planId: string): Promise<void> {
    await apiClient.delete(`/meal-plans/${planId}`);
  },
};
