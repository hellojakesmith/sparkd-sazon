import { apiClient } from './api';

export interface UserSettings {
  units: 'metric' | 'imperial';
  theme: 'light' | 'dark' | 'system';
  language: string;
  notifications: {
    email: boolean;
    push: boolean;
    mealReminders: boolean;
  };
  privacy: {
    shareData: boolean;
  };
}

export const userSettingsService = {
  async getSettings(): Promise<UserSettings> {
    const response = await apiClient.get<UserSettings>('/settings');
    if (!response.data) {
      // Return sensible defaults if nothing stored yet
      return {
        units: 'metric',
        theme: 'system',
        language: 'en',
        notifications: { email: true, push: true, mealReminders: false },
        privacy: { shareData: false },
      };
    }
    return response.data;
  },

  async updateSettings(settings: Partial<UserSettings>): Promise<UserSettings> {
    const response = await apiClient.put<UserSettings>('/settings', settings);
    if (!response.data) throw new Error(response.message || 'Failed to update settings');
    return response.data;
  },

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    const response = await apiClient.put('/auth/password', {
      currentPassword,
      newPassword,
    });
    if (!response.success) throw new Error(response.message || 'Failed to change password');
  },
};
