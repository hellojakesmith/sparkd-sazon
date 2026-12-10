import { apiClient } from './api';

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface NutritionSource {
  label: string;
  ref: string;
  url: string;
}

export interface MacroRecommendation {
  dailyCalories: number;
  macros: {
    protein: number;
    carbs: number;
    fat: number;
    fiber?: number;
  };
  explanation: string;
  sources?: NutritionSource[];
}

export type MealPlanStyle = 'highProtein' | 'balanced' | 'leanMuscle' | 'custom';

export interface AIMealIngredient {
  name: string;
  quantity: number;
  unit: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number;
}

export interface AIMeal {
  name: string;
  ingredients: AIMealIngredient[];
}

export interface AIMealSection {
  key: string;
  mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  label: string;
  meal: AIMeal;
}

export interface AIMealPlanResponse {
  planName: string;
  mealStructure?: AIMealSection[];
  breakfast?: AIMeal;
  lunch?: AIMeal;
  dinner?: AIMeal;
  snacks?: AIMeal[];
}

export interface ProteinShakeIngredient {
  name: string;
  quantity: number;
  unit: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number;
}

export interface ProteinShake {
  name: string;
  timing: 'Breakfast' | 'Lunch' | 'Dinner' | 'Snack';
  description: string;
  instructions: string;
  ingredients: ProteinShakeIngredient[];
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number;
}

export interface LogChatResponse {
  done: boolean;
  reply: string;
  items?: ParsedMealItem[];
}

export interface ParsedMealItem {
  name: string;
  quantity: number;
  unit: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
}

export const aiService = {
  async chat(message: string, history: ChatMessage[]): Promise<string> {
    const response = await apiClient.post<{ response: string }>('/ai/chat', {
      message,
      history,
    });

    if (!response.data?.response) {
      throw new Error(response.message || 'No response from AI coach');
    }

    return response.data.response;
  },

  async calculateMacros(input: {
    heightCm: number;
    weightKg: number;
    age: number;
    gender: string;
    activityLevel: string;
    goal: string;
    dietaryPreference?: string;
  }): Promise<MacroRecommendation> {
    const response = await apiClient.post<MacroRecommendation>('/ai/calculate-macros', input);

    if (!response.data) {
      throw new Error(response.message || 'Failed to calculate macros');
    }

    return response.data;
  },

  async regenerateMealSection(
    section: string,
    currentPlan: {
      breakfast?: { name: string; ingredients: { name: string; quantity: number; unit: string }[] };
      lunch?: { name: string; ingredients: { name: string; quantity: number; unit: string }[] };
      dinner?: { name: string; ingredients: { name: string; quantity: number; unit: string }[] };
      snacks?: { name: string; ingredients: { name: string; quantity: number; unit: string }[] }[];
    },
    instructions = ''
  ): Promise<AIMeal> {
    const response = await apiClient.post<AIMeal>('/ai/meal-plan/section', {
      section,
      currentPlan,
      instructions,
    });
    if (!response.data) throw new Error(response.message || 'Failed to regenerate meal');
    return response.data;
  },

  async generateMealPlan(
    style: MealPlanStyle,
    customNote = '',
    lockedMealTypes: string[] = []
  ): Promise<AIMealPlanResponse> {
    const response = await apiClient.post<AIMealPlanResponse>('/ai/meal-plan', {
      style,
      customNote,
      lockedMealTypes,
    });

    if (!response.data) {
      throw new Error(response.message || 'Failed to generate meal plan');
    }

    return response.data;
  },

  async logChat(
    message: string,
    history: ChatMessage[],
    mealType: string,
    images?: File[]
  ): Promise<LogChatResponse> {
    if (images && images.length > 0) {
      if (images.length > 5) throw new Error('A maximum of 5 photos is allowed');
      const form = new FormData();
      form.append('message', message);
      form.append('history', JSON.stringify(history));
      form.append('mealType', mealType);
      images.forEach((f) => form.append('photos', f, f.name));
      const response = await apiClient.postForm<LogChatResponse>('/ai/log-chat', form);
      if (!response.data) throw new Error(response.message || 'No response from AI');
      return response.data;
    }

    const response = await apiClient.post<LogChatResponse>('/ai/log-chat', {
      message,
      history,
      mealType,
    });
    if (!response.data) throw new Error(response.message || 'No response from AI');
    return response.data;
  },

  async logPhoto(
    mealType: string,
    images: File[]
  ): Promise<LogChatResponse> {
    if (!images.length) throw new Error('At least one photo is required');
    if (images.length > 5) throw new Error('A maximum of 5 photos is allowed');

    const form = new FormData();
    form.append('mealType', mealType);
    images.forEach((f) => form.append('photos', f, f.name));

    const response = await apiClient.postForm<LogChatResponse>('/ai/log-photo', form);
    if (!response.data) throw new Error(response.message || 'No response from AI');
    return response.data;
  },

  async logFromDescription(description: string, mealType: string): Promise<ParsedMealItem[]> {
    const response = await apiClient.post<{ items: ParsedMealItem[] }>('/ai/log-from-description', {
      description,
      mealType,
    });
    if (!response.data?.items) throw new Error(response.message || 'Failed to parse meal');
    return response.data.items;
  },

  async getTips(): Promise<string[]> {
    const response = await apiClient.get<{ tips: string[] }>('/ai/tips');
    if (!response.data?.tips) throw new Error('No tips returned');
    return response.data.tips;
  },

  async generateProteinShakes(): Promise<ProteinShake[]> {
    const response = await apiClient.post<{ shakes: ProteinShake[] }>('/ai/protein-shakes', {});
    if (!response.data?.shakes) throw new Error('No shakes returned');
    return response.data.shakes;
  },

  async analyzeKitchen(files: File[]): Promise<string> {
    if (!files.length) throw new Error('Select at least one photo');
    if (files.length > 5) throw new Error('A maximum of 5 photos is allowed');

    const form = new FormData();
    files.forEach((f) => form.append('photos', f, f.name));

    const response = await apiClient.postForm<{ ingredientList: string }>('/ai/kitchen-inventory', form);
    if (!response.data?.ingredientList) {
      throw new Error(response.message || 'Failed to analyze kitchen photos');
    }
    return response.data.ingredientList;
  },

  async adjustMacros(
    loggedMeals: Array<{ id: string; type: string; name: string; quantity: number; unit: string; calories: number; protein: number; carbs: number; fat: number; fiber?: number; adjustable?: boolean }>
  ): Promise<{ adjustedMeals: Array<{ id: string; quantity: number; calories: number; protein: number; carbs: number; fat: number; fiber?: number }> }> {
    const response = await apiClient.post<{ adjustedMeals: Array<{ id: string; quantity: number; calories: number; protein: number; carbs: number; fat: number; fiber?: number }> }>('/ai/meal-plan/adjust-macros', {
      loggedMeals,
    });
    if (!response.data?.adjustedMeals) throw new Error(response.message || 'Failed to adjust macros');
    return response.data;
  },
};
