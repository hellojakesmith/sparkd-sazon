import { Capacitor } from '@capacitor/core';
import { NativePurchases, PURCHASE_TYPE } from '@capgo/native-purchases';

// Product ID configured in App Store Connect
const SUBSCRIPTION_PRODUCT_ID = 'com.getsparkd.sazon.monthly';

export interface IAPProduct {
  identifier: string;
  title: string;
  description: string;
  priceString: string;
  price: number;
}

export interface IAPPurchaseResult {
  transactionId: string;
  receipt: string | null;
  jwsRepresentation: string | null;
  productIdentifier: string;
  environment: 'Sandbox' | 'Production' | 'Xcode' | null;
  expirationDate: string | null;
  originalPurchaseDate: string | null;
  isActive: boolean | null;
  willCancel: boolean | null;
  subscriptionState: string | null;
}

export interface IAPDiagnostics {
  platform: string;
  isNativePlatform: boolean;
  isBillingSupported: boolean | null;
  getProductError: string | null;
  getProductsCount: number | null;
}

const formatError = (err: unknown): string => {
  if (err instanceof Error) return err.message;
  if (typeof err === 'string') return err;
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
};

/**
 * Convert a plugin Transaction into our IAPPurchaseResult.
 * Captures environment (Sandbox/Production) and subscription state fields
 * so the backend can keep track of the correct context.
 */
const mapTransaction = (t: any): IAPPurchaseResult => ({
  transactionId: t.transactionId,
  receipt: t.receipt ?? null,
  jwsRepresentation: t.jwsRepresentation ?? null,
  productIdentifier: t.productIdentifier,
  environment: t.environment ?? null,
  expirationDate: t.expirationDate ?? null,
  originalPurchaseDate: t.originalPurchaseDate ?? null,
  isActive: typeof t.isActive === 'boolean' ? t.isActive : null,
  willCancel: typeof t.willCancel === 'boolean' ? t.willCancel : null,
  subscriptionState: t.subscriptionState ?? null,
});

let transactionListenerAttached = false;

export const iapService = {
  isAvailable(): boolean {
    // IAP is only wired up for iOS right now — Android IAP would need separate setup
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios';
  },

  /**
   * Attach StoreKit 2 transaction listeners. Call once on app startup.
   * Fires on app launch if there are unfinished transactions (e.g. from a
   * purchase that completed while the app was closed) and for any updates
   * afterward. Also listens for verification failures.
   */
  async initialize(): Promise<void> {
    if (!this.isAvailable()) return;
    if (transactionListenerAttached) return;

    try {
      await NativePurchases.addListener('transactionUpdated', (transaction: any) => {
        console.log('[iapService] transactionUpdated:', transaction?.transactionId, transaction?.productIdentifier, 'isActive:', transaction?.isActive);
      });

      await NativePurchases.addListener('transactionVerificationFailed', (payload: any) => {
        console.error('[iapService] transactionVerificationFailed:', payload?.transactionId, payload?.error);
      });

      transactionListenerAttached = true;
      console.log('[iapService] StoreKit 2 transaction listeners attached');
    } catch (err) {
      console.error('[iapService] Failed to attach transaction listeners:', err);
    }
  },

  async getSubscriptionProduct(): Promise<IAPProduct | null> {
    if (!this.isAvailable()) return null;

    // Verify billing is supported on this device
    try {
      const { isBillingSupported } = await NativePurchases.isBillingSupported();
      console.log('[iapService] Billing supported:', isBillingSupported);
      if (!isBillingSupported) {
        console.error('[iapService] Billing is not supported on this device');
        return null;
      }
    } catch (err) {
      console.error('[iapService] isBillingSupported check failed:', err);
    }

    // Use getProducts (plural) — the plugin docs warn getProduct (singular)
    // has race conditions. Retry up to 3 times since StoreKit can be slow
    // on first call after app launch.
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        console.log(`[iapService] Fetching subscription products (attempt ${attempt}/3):`, SUBSCRIPTION_PRODUCT_ID);
        const { products } = await NativePurchases.getProducts({
          productIdentifiers: [SUBSCRIPTION_PRODUCT_ID],
          productType: PURCHASE_TYPE.SUBS,
        });

        const product = products?.find((p) => p.identifier === SUBSCRIPTION_PRODUCT_ID) ?? products?.[0];

        if (product && product.identifier) {
          console.log('[iapService] Got subscription product:', product.identifier, product.priceString);
          return {
            identifier: product.identifier,
            title: product.title,
            description: product.description,
            priceString: product.priceString,
            price: product.price,
          };
        }
        console.warn('[iapService] Empty products array, retrying...');
      } catch (err) {
        console.error(`[iapService] getProducts attempt ${attempt} failed:`, err);
        if (attempt < 3) {
          await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
        }
      }
    }

    console.error('[iapService] All product fetch attempts failed');
    return null;
  },

  async purchase(): Promise<IAPPurchaseResult> {
    console.log('[iapService] Starting purchase for:', SUBSCRIPTION_PRODUCT_ID);

    // Verify product is available before purchasing - prevents stuck "Processing" state
    try {
      const { products } = await NativePurchases.getProducts({
        productIdentifiers: [SUBSCRIPTION_PRODUCT_ID],
        productType: PURCHASE_TYPE.SUBS,
      });
      if (!products || products.length === 0) {
        throw new Error('No products returned by StoreKit');
      }
    } catch (err) {
      console.error('[iapService] Product not available in StoreKit:', err);
      throw new Error('Subscription product is not available. Please ensure you are signed into a sandbox Apple ID and the subscription is configured in App Store Connect.');
    }

    console.log('[iapService] Calling purchaseProduct...');
    const transaction = await Promise.race([
      NativePurchases.purchaseProduct({
        productIdentifier: SUBSCRIPTION_PRODUCT_ID,
        productType: PURCHASE_TYPE.SUBS,
        quantity: 1,
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Purchase timed out after 60 seconds')), 60000)
      ),
    ]);
    console.log('[iapService] Purchase complete:', {
      transactionId: transaction.transactionId,
      environment: transaction.environment,
      expirationDate: transaction.expirationDate,
      receiptLength: transaction.receipt?.length,
    });

    return mapTransaction(transaction);
  },

  async getProduct(productId: string, type: 'subs' | 'inapp' = 'inapp'): Promise<IAPProduct | null> {
    if (!this.isAvailable()) return null;
    try {
      const { product } = await NativePurchases.getProduct({
        productIdentifier: productId,
        productType: type === 'subs' ? PURCHASE_TYPE.SUBS : PURCHASE_TYPE.INAPP,
      });
      return {
        identifier: product.identifier,
        title: product.title,
        description: product.description,
        priceString: product.priceString,
        price: product.price,
      };
    } catch (err) {
      console.error('[iapService] Failed to get product:', productId, err);
      return null;
    }
  },

  async purchaseProduct(productId: string, type: 'subs' | 'inapp' = 'inapp'): Promise<IAPPurchaseResult> {
    const transaction = await NativePurchases.purchaseProduct({
      productIdentifier: productId,
      productType: type === 'subs' ? PURCHASE_TYPE.SUBS : PURCHASE_TYPE.INAPP,
      quantity: 1,
    });

    return mapTransaction(transaction);
  },

  async restorePurchases(): Promise<IAPPurchaseResult[]> {
    await NativePurchases.restorePurchases();
    // onlyCurrentEntitlements=true prevents cross-account purchase leakage
    // on shared/refurbished devices and matches what the user is entitled to now.
    const { purchases } = await NativePurchases.getPurchases({
      productType: PURCHASE_TYPE.SUBS,
      onlyCurrentEntitlements: true,
    });

    return purchases
      .filter((t) => t.isActive)
      .map(mapTransaction);
  },

  /**
   * Opens the native App Store subscription management page so the user
   * can view, upgrade, downgrade, or cancel their subscription.
   * Required by Apple Guideline 3.1.2.
   */
  async manageSubscriptions(): Promise<void> {
    if (!this.isAvailable()) {
      throw new Error('manageSubscriptions is only available on native iOS');
    }
    await NativePurchases.manageSubscriptions();
  },

  /**
   * Trigger a fresh Apple IAP purchase for the monthly subscription.
   * Used by the resubscribe flow (logged-in user whose sub expired).
   * Identical to `purchase()` but doesn't require the caller to be
   * in the registration flow.
   */
  async purchaseSubscription(): Promise<IAPPurchaseResult> {
    return this.purchase();
  },

  async getSubscriptionDiagnostics(): Promise<IAPDiagnostics> {
    const platform = Capacitor.getPlatform();
    const isNativePlatform = this.isAvailable();

    if (!isNativePlatform) {
      return {
        platform,
        isNativePlatform,
        isBillingSupported: null,
        getProductError: 'Not running on native platform',
        getProductsCount: null,
      };
    }

    // Helper to race any promise against a 5s timeout
    const withTimeout = <T>(p: Promise<T>, label: string): Promise<T> =>
      Promise.race([
        p,
        new Promise<T>((_, reject) =>
          setTimeout(() => reject(new Error(`${label} timed out after 5s`)), 5000)
        ),
      ]);

    let isBillingSupported: boolean | null = null;
    let getProductError: string | null = null;
    let getProductsCount: number | null = null;

    try {
      const billingSupport = await withTimeout(
        NativePurchases.isBillingSupported(),
        'isBillingSupported'
      );
      isBillingSupported = billingSupport.isBillingSupported;
    } catch (err) {
      getProductError = `isBillingSupported failed: ${formatError(err)}`;
    }

    try {
      const productsResult = await withTimeout(
        NativePurchases.getProducts({
          productIdentifiers: [SUBSCRIPTION_PRODUCT_ID],
          productType: PURCHASE_TYPE.SUBS,
        }),
        'getProducts'
      );
      getProductsCount = productsResult.products?.length ?? 0;
    } catch (err) {
      getProductError = `getProducts failed: ${formatError(err)}`;
    }

    return {
      platform,
      isNativePlatform,
      isBillingSupported,
      getProductError,
      getProductsCount,
    };
  },
};
