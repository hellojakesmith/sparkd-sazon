import { apiClient } from './api';
import { UserProfile } from '../data/mockData';

function toNumberOrZero(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function normalizeProfile(profile: UserProfile): UserProfile {
  return {
    ...profile,
    dailyCalories: toNumberOrZero(profile.dailyCalories),
    macros: {
      protein: toNumberOrZero(profile.macros?.protein),
      carbs: toNumberOrZero(profile.macros?.carbs),
      fat: toNumberOrZero(profile.macros?.fat),
      fiber: toNumberOrZero(profile.macros?.fiber),
    },
  };
}

export const profileService = {
  async getProfile(): Promise<UserProfile | null> {
    const response = await apiClient.get<UserProfile>('/profile');
    return response.data ? normalizeProfile(response.data) : null;
  },

  async saveProfile(profile: UserProfile): Promise<UserProfile> {
    const response = await apiClient.post<UserProfile>('/profile', profile);
    if (!response.data) {
      throw new Error(response.message || 'Failed to save profile');
    }
    return normalizeProfile(response.data);
  },
};
