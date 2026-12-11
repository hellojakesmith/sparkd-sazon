import { apiClient } from './api';
import { shrinkPhotos } from './photoUpload';
import { Meal, FoodItem } from '../types';

import { API_BASE_URL } from './apiBase';

interface BackendMeal {
  _id: string;
  type: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  foodItem: FoodItem;
  quantity: number;
  timestamp: string;
  photoFileIds?: string[];
  photoUrls?: string[];
  sazonDate?: string;
  sazonSlotId?: string;
}

const toMeal = (m: BackendMeal): Meal => ({
  id: m._id,
  type: m.type,
  foodItem: m.foodItem,
  quantity: m.quantity,
  timestamp: new Date(m.timestamp),
  photoUrls: m.photoUrls ?? (m.photoFileIds?.map((_, idx) =>
    `${API_BASE_URL}/meals/${m._id}/photos/${idx}`
  ) ?? []),
  sazonDate: m.sazonDate,
  sazonSlotId: m.sazonSlotId,
});

export const mealService = {
  async getMeals(startDate: Date, endDate: Date): Promise<Meal[]> {
    const response = await apiClient.get<BackendMeal[]>(
      `/meals?startDate=${startDate.toISOString()}&endDate=${endDate.toISOString()}`
    );
    return (response.data ?? []).map(toMeal);
  },

  /** Exactly the meals the day ledger counts for one date, past days too. */
  async getMealsForDate(date: string): Promise<Meal[]> {
    const response = await apiClient.get<BackendMeal[]>(`/meals?sazonDate=${encodeURIComponent(date)}`);
    return (response.data ?? []).map(toMeal);
  },

  async createMeal(meal: Omit<Meal, 'id'>): Promise<Meal> {
    const response = await apiClient.post<BackendMeal>('/meals', {
      type: meal.type,
      foodItem: meal.foodItem,
      quantity: meal.quantity,
      timestamp: meal.timestamp,
      // Off-menu logging: when present, this meal fills that day's Sazon slot.
      ...(meal.sazonDate ? { sazonDate: meal.sazonDate } : {}),
      ...(meal.sazonSlotId ? { sazonSlotId: meal.sazonSlotId } : {}),
    });
    return toMeal(response.data!);
  },

  async updateMeal(
    mealId: string,
    updates: Partial<Pick<Meal, 'type' | 'quantity' | 'timestamp' | 'foodItem' | 'sazonSlotId' | 'sazonDate'>>
  ): Promise<Meal> {
    const response = await apiClient.put<BackendMeal>(`/meals/${mealId}`, updates);
    return toMeal(response.data!);
  },

  async deleteMeal(mealId: string): Promise<void> {
    await apiClient.delete(`/meals/${mealId}`);
  },

  async uploadPhotos(mealId: string, files: File[]): Promise<Meal> {
    const form = new FormData();
    (await shrinkPhotos(files, { maxDimension: 1600 })).forEach((f) => form.append('photos', f, f.name));
    // Through apiClient, not a bare fetch: auth, and a non-JSON 413 reads
    // as a plain message instead of crashing response.json().
    const response = await apiClient.postForm<BackendMeal>(`/meals/${mealId}/photos`, form);
    if (!response.data) throw new Error(response.message ?? 'Upload failed');
    return toMeal(response.data);
  },

  async deletePhoto(mealId: string, index: number): Promise<Meal> {
    const response = await apiClient.delete<BackendMeal>(`/meals/${mealId}/photos/${index}`);
    if (!response.data) throw new Error(response.message ?? 'Delete failed');
    return toMeal(response.data);
  },

  photoUrl(mealId: string, index: number): string {
    return `${API_BASE_URL}/meals/${mealId}/photos/${index}`;
  },
};
