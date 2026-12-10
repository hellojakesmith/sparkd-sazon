import { apiClient } from './api';

export interface DailyBreakdown {
  _id: string; // 'YYYY-MM-DD'
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  mealCount: number;
}

export interface WeeklySummary {
  period: { start: string; end: string };
  targets: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber: number;
  } | null;
  weekTotals: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber: number;
    mealCount: number;
  };
  dailyBreakdown: DailyBreakdown[];
  daysLogged: number;
  adherence: {
    daysLogged: number;
    daysOnTarget: number;
    rate: number;
  } | null;
  macroAdherence: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber: number;
  } | null;
}

export const analyticsService = {
  async getWeeklySummary(): Promise<WeeklySummary> {
    const response = await apiClient.get<WeeklySummary>('/analytics/weekly');
    if (!response.data) {
      throw new Error(response.message || 'Failed to fetch analytics');
    }
    return response.data;
  },
};
