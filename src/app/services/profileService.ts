import { apiClient } from './api';
import { UserProfile } from '../types';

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

/**
 * A partial profile save. POST /profile upserts and preserves omitted
 * fields, so callers send only what they changed — never a whole cached
 * profile, which could overwrite newer targets saved through /sazon/setup.
 * Body stats are optional and `null` clears one (the route accepts nulls).
 */
export type ProfileUpdate = Partial<Omit<UserProfile, 'height' | 'weight' | 'age'>> & {
  height?: number | null;
  weight?: number | null;
  age?: number | null;
};

export const profileService = {
  async getProfile(): Promise<UserProfile | null> {
    const response = await apiClient.get<UserProfile>('/profile');
    return response.data ? normalizeProfile(response.data) : null;
  },

  async saveProfile(profile: ProfileUpdate): Promise<UserProfile> {
    const response = await apiClient.post<UserProfile>('/profile', profile);
    if (!response.data) {
      throw new Error(response.message || 'Failed to save profile');
    }
    return normalizeProfile(response.data);
  },
};
