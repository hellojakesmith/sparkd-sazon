import { apiClient } from './api';

export interface SubscriptionStatus {
  hasSubscription: boolean; status: string; isActive: boolean;
  provider: 'stripe' | null; plan: 'monthly' | 'yearly' | null;
  currentPeriodEnd: string | null; willCancelAtPeriodEnd: boolean;
}
export interface BillingConfig {
  configured: boolean; testMode: boolean; publishableKey: string | null;
  plans: Array<{ id: 'monthly' | 'yearly'; label: string; period: string; intended: string; price: string | null }>;
}
async function data<T>(p: Promise<{ success: boolean; data?: T; message?: string }>): Promise<T> {
  const r = await p;
  if (!r.success || !r.data) throw new Error(r.message || 'Billing request failed');
  return r.data;
}
export const subscriptionService = {
  getStatus: () => data(apiClient.get<SubscriptionStatus>('/billing/status')),
  getConfig: () => data(apiClient.get<BillingConfig>('/billing/config')),
  checkout: (plan: 'monthly' | 'yearly') => data(apiClient.post<{ url: string }>('/billing/checkout', { plan })),
  portal: () => data(apiClient.post<{ url: string }>('/billing/portal')),
};
