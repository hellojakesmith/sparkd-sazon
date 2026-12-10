import { apiClient } from './api';

export interface SubscriptionStatus {
  hasSubscription: boolean;
  status: string;
  isActive: boolean;
  provider: 'apple' | 'stripe' | null;
  currentPeriodEnd: string | null;
  willCancelAtPeriodEnd: boolean;
  environment: 'Sandbox' | 'Production' | 'Xcode' | null;
}

export const subscriptionService = {
  /** Get the current user's subscription status from backend. */
  async getStatus(): Promise<SubscriptionStatus> {
    const response = await apiClient.get<SubscriptionStatus>('/iap/subscription-status');
    if (!response.success || !response.data) {
      throw new Error(response.message || 'Failed to fetch subscription status');
    }
    return response.data;
  },

  /**
   * Resubscribe an already-logged-in user via a fresh Apple IAP purchase.
   * Call after `iapService.purchaseSubscription()` returns a receipt/JWS.
   */
  async resubscribeWithApple(purchase: {
    receipt: string | null;
    jwsRepresentation: string | null;
    productIdentifier: string;
    transactionId: string;
    environment: string | null;
  }): Promise<SubscriptionStatus> {
    const response = await apiClient.post<{ subscription: SubscriptionStatus }>(
      '/iap/resubscribe',
      purchase
    );
    if (!response.success || !response.data) {
      throw new Error(response.message || 'Failed to resubscribe');
    }
    return response.data.subscription as unknown as SubscriptionStatus;
  },
};
