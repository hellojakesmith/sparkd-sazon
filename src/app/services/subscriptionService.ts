import { apiClient } from './api';

export interface SubscriptionStatus {
  hasSubscription: boolean; status: string; isActive: boolean;
  source: 'stripe' | 'coupon' | null;
  provider: 'stripe' | null; plan: 'monthly' | 'yearly' | null;
  currentPeriodEnd: string | null; willCancelAtPeriodEnd: boolean;
  trialEnd: string | null; trialUsed: boolean; trialEligible: boolean; trialDays: number;
  coupon: { code: string; freeUntil: string | null; lifetime: boolean } | null;
  hasStripeCustomer: boolean;
}
export interface BillingConfig {
  configured: boolean; testMode: boolean; publishableKey: string | null; trialDays: number;
  plans: Array<{ id: 'monthly' | 'yearly'; label: string; period: string; intended: string; price: string | null }>;
}
export interface Coupon {
  id: string; code: string; description: string;
  duration: { amount: number | null; unit: 'days' | 'months' | 'years' | 'lifetime' };
  maxRedemptions: number | null; perUserLimit: number;
  validFrom: string | null; validUntil: string | null;
  active: boolean; newUsersOnly: boolean; redemptionCount: number;
}
export interface CouponRedemption {
  id: string; couponId: string; code: string;
  user: { id: string; email: string; name: string | null } | null;
  redeemedAt: string; freeFrom: string; freeUntil: string | null; lifetime: boolean; source: string;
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
  resync: () => data(apiClient.post<SubscriptionStatus>('/billing/resync')),
  /** Our in-app coupon (not a Stripe promo code): free time, no card. */
  redeemCoupon: (code: string, source: 'paywall' | 'settings') =>
    data(apiClient.post<{ code: string; freeUntil: string | null; lifetime: boolean }>('/billing/coupons/redeem', { code, source })),
  // Coach panel
  listCoupons: async () => (await data(apiClient.get<{ coupons: Coupon[] }>('/billing/coupons'))).coupons,
  createCoupon: (body: Record<string, unknown>) => data(apiClient.post<Coupon>('/billing/coupons', body)),
  updateCoupon: (id: string, body: Record<string, unknown>) => data(apiClient.put<Coupon>(`/billing/coupons/${id}`, body)),
  deactivateCoupon: (id: string) => data(apiClient.post<Coupon>(`/billing/coupons/${id}/deactivate`)),
  couponRedemptions: async (id: string) =>
    (await data(apiClient.get<{ redemptions: CouponRedemption[] }>(`/billing/coupons/${id}/redemptions`))).redemptions,
};
export const fmtBillingDate = (iso: string | null | undefined) => iso
  ? new Date(iso).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }) : null;
export const couponGrantLabel = (g: { freeUntil: string | null; lifetime?: boolean }) =>
  g.lifetime ? 'free for life' : `free until ${fmtBillingDate(g.freeUntil)}`;
