import { apiClient } from './api';

export interface PresetRecipe {
  _id: string;
  name: string;
  source: 'Protein Girl Summer' | 'Strong con Sazón';
  category: 'breakfast' | 'lunch_dinner' | 'cocktails' | 'desserts';
  servings: number;
  description?: string;
  tags: string[];
  ingredients: Array<{
    foodItem: {
      name: string;
      servingSize: number;
      servingUnit: string;
    };
    quantity: number;
  }>;
  cookingInstructions: string[];
  perServingNutrition: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber?: number;
  };
  totalNutrition: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber?: number;
  };
}

export const CATEGORY_LABELS: Record<string, string> = {
  breakfast: 'Breakfast',
  lunch_dinner: 'Lunch & Dinner',
  cocktails: 'Cocktails',
  desserts: 'Desserts',
};

export const SOURCE_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  'Protein Girl Summer': { bg: 'bg-[#E8F5E9]', text: 'text-[#2F5D50]', border: 'border-[#2F5D50]/30' },
  'Strong con Sazón':    { bg: 'bg-[#FFF3E0]', text: 'text-[#B06A4E]', border: 'border-[#B06A4E]/30' },
};

export async function getPresetRecipes(params?: {
  category?: string;
  source?: string;
}): Promise<PresetRecipe[]> {
  const query = new URLSearchParams();
  if (params?.category) query.set('category', params.category);
  if (params?.source) query.set('source', params.source);
  const qs = query.toString();
  const res = await apiClient.get<{ data: PresetRecipe[] }>(
    `/recipes/preset${qs ? `?${qs}` : ''}`
  );
  return (res as unknown as { data: PresetRecipe[] }).data ?? [];
}
