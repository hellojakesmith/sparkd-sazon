import { apiClient } from './api';
import { shrinkPhotoDataUrl } from './photoUpload';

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
  role?: 'client' | 'coach';
  isActive: boolean;
  /** This user's own stable referral code, to share with friends. */
  referralCode?: string;
  phoneNumber?: string | null;
  marketingConsent?: {
    texts?: { optedIn?: boolean; phoneNumber?: string | null };
    emailOptedOut?: boolean;
  } | null;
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
  /** Optional code of the person who referred them (not their own code). */
  referralCode?: string;
  /** Optional in-app coupon code (free time; separate from referral). */
  couponCode?: string;
  instagramHandle?: string;
  /** Required at registration. */
  phoneNumber: string;
  marketingTextsConsent?: boolean;
}

export interface ContactUpdate {
  /** '' or null clears the stored handle. */
  instagramHandle?: string | null;
  /** Editable, but required — it cannot be blanked. */
  phoneNumber?: string;
  marketingTextsConsent?: boolean;
  marketingEmailOptedOut?: boolean;
}

export interface ContactInfo {
  socialLinks: SocialLinks;
  phoneNumber: string | null;
  marketingConsent?: User['marketingConsent'];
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

  /** Instagram handle (''/null clears) + required phone (cannot be blanked). */
  async updateContact(contact: ContactUpdate): Promise<ContactInfo> {
    const response = await apiClient.put<ContactInfo>('/auth/contact', contact);
    if (!response.success || !response.data) {
      throw new Error(response.message || 'Failed to update contact details');
    }
    return response.data;
  },

  /** Profile photo (moved here from the removed community service). */
  async uploadAvatar(file: File): Promise<string> {
    // Shrunk first (photoUpload.ts): a raw phone photo base64'd into JSON
    // crosses Vercel's body ceiling even faster than multipart does.
    const photoBase64 = await shrinkPhotoDataUrl(file, { maxDimension: 800, maxBytes: 500_000 });
    const res = await apiClient.post<{ profilePhotoUrl: string }>('/auth/avatar', { photoBase64 });
    if (!res.data?.profilePhotoUrl) throw new Error(res.message ?? 'Failed to upload photo');
    return res.data.profilePhotoUrl;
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
