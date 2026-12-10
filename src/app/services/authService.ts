import { apiClient } from './api';

export interface SocialLinks {
  instagram?: string | null;
  tiktok?: string | null;
  facebook?: string | null;
}

export interface User {
  _id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  username?: string;       // auto-generated handle e.g. "clever-poincare"
  tenantId: string;
  isActive: boolean;
  dietaryPreference?: string;
  profilePhotoUrl?: string | null;
  socialLinks?: SocialLinks | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthResponse {
  user: User;
  accessToken: string;
  refreshToken: string;
}

export interface RegisterData {
  email: string;
  password: string;
  firstName?: string;
  lastName?: string;
  stripeSubscriptionId?: string;
  couponCode?: string;
  dietaryPreference?: string;
}

export interface LoginData {
  email: string;
  password: string;
}

export const authService = {
  async register(data: RegisterData): Promise<AuthResponse> {
    const response = await apiClient.post<AuthResponse>('/auth/register', data);
    
    if (response.success && response.data) {
      // Save tokens
      localStorage.setItem('accessToken', response.data.accessToken);
      localStorage.setItem('refreshToken', response.data.refreshToken);
      apiClient.setToken(response.data.accessToken);
      
      return response.data;
    }
    
    throw new Error(response.message || 'Registration failed');
  },

  async login(data: LoginData): Promise<AuthResponse> {
    const response = await apiClient.post<AuthResponse>('/auth/login', data);
    
    if (response.success && response.data) {
      // Save tokens
      localStorage.setItem('accessToken', response.data.accessToken);
      localStorage.setItem('refreshToken', response.data.refreshToken);
      apiClient.setToken(response.data.accessToken);
      
      return response.data;
    }
    
    throw new Error(response.message || 'Login failed');
  },

  /**
   * Exchange a refresh token (e.g. one retrieved from the biometric-protected
   * Keychain entry) for a fresh session. Used by "Sign in with Face ID".
   */
  async loginWithRefreshToken(refreshToken: string): Promise<User> {
    const response = await apiClient.post<{ accessToken: string; user: User }>(
      '/auth/refresh',
      { refreshToken },
    );
    if (!response.success || !response.data) {
      throw new Error(response.message || 'Biometric sign-in failed');
    }
    localStorage.setItem('accessToken', response.data.accessToken);
    localStorage.setItem('refreshToken', refreshToken);
    apiClient.setToken(response.data.accessToken);
    return response.data.user;
  },

  async getMe(): Promise<User> {
    const response = await apiClient.get<User>('/auth/me');
    
    if (response.success && response.data) {
      return response.data;
    }
    
    throw new Error(response.message || 'Failed to fetch user data');
  },

  async updateUsername(username: string): Promise<string> {
    const response = await apiClient.put<{ username: string }>('/auth/username', { username });
    if (response.success && response.data?.username) {
      return response.data.username;
    }

    throw new Error(response.message || 'Failed to update username');
  },

  async updateSocialLinks(links: SocialLinks): Promise<SocialLinks> {
    const response = await apiClient.put<{ socialLinks: SocialLinks }>('/auth/social-links', links);
    if (!response.success || !response.data?.socialLinks) {
      throw new Error(response.message || 'Failed to update social links');
    }
    return response.data.socialLinks;
  },

  async logout(): Promise<void> {
    const refreshToken = localStorage.getItem('refreshToken');

    try {
      await apiClient.post('/auth/logout', { refreshToken });
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      apiClient.clearToken();
    }
  },

  async deleteAccount(password: string): Promise<void> {
    const response = await apiClient.post('/auth/delete-account', { password });
    if (!response.success) throw new Error(response.message || 'Failed to delete account');
    apiClient.clearToken();
  },

  /**
   * Start the password-reset flow. Backend always returns 200 even if the
   * email isn't registered (to prevent account enumeration).
   */
  async forgotPassword(email: string): Promise<void> {
    const response = await apiClient.post('/auth/forgot-password', { email });
    if (!response.success) {
      throw new Error(response.message || 'Unable to send reset email right now.');
    }
  },

  /** Complete the reset flow using the token from the email link. */
  async resetPassword(token: string, newPassword: string): Promise<void> {
    const response = await apiClient.post('/auth/reset-password', { token, newPassword });
    if (!response.success) {
      throw new Error(response.message || 'Unable to reset your password.');
    }
  },

  isAuthenticated(): boolean {
    return !!localStorage.getItem('accessToken');
  },
};
