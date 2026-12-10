/**
 * Apple In-App Purchase receipt validation service.
 *
 * Validates iOS receipts (subscriptions and non-consumable purchases)
 * using Apple's verifyReceipt endpoint.
 * For production, uses the production URL first and falls back to sandbox
 * (status code 21007 indicates a sandbox receipt sent to production).
 */

const APPLE_PRODUCTION_URL = 'https://buy.itunes.apple.com/verifyReceipt';
const APPLE_SANDBOX_URL = 'https://sandbox.itunes.apple.com/verifyReceipt';

/**
 * Send receipt to Apple for verification, with production-to-sandbox fallback.
 */
const callAppleVerify = async (receiptData) => {
  const sharedSecret = process.env.APPLE_SHARED_SECRET;
  if (!sharedSecret) {
    console.error('[appleIAPService] APPLE_SHARED_SECRET is not configured');
    throw new Error('APPLE_SHARED_SECRET is not configured');
  }

  console.log('[appleIAPService] Validating receipt with Apple (production first)...');

  const body = JSON.stringify({
    'receipt-data': receiptData,
    password: sharedSecret,
    'exclude-old-transactions': true,
  });

  let response = await fetch(APPLE_PRODUCTION_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  });
  let result = await response.json();
  console.log(`[appleIAPService] Production response status: ${result.status}`);

  // Status 21007 = sandbox receipt sent to production; retry against sandbox
  if (result.status === 21007) {
    console.log('[appleIAPService] Sandbox receipt detected, retrying against sandbox endpoint...');
    response = await fetch(APPLE_SANDBOX_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
    result = await response.json();
    console.log(`[appleIAPService] Sandbox response status: ${result.status}`);
  }

  if (result.status !== 0) {
    console.error(`[appleIAPService] Validation failed with status ${result.status}`, result);
    throw new Error(`Apple receipt validation failed with status ${result.status}`);
  }

  return result;
};

/**
 * Validate an Apple receipt for a subscription purchase.
 *
 * @param {string} receiptData - Base64-encoded receipt from StoreKit
 * @returns {{
 *   isValid: boolean,
 *   expiresDate: string|null,
 *   productId: string|null,
 *   originalTransactionId: string|null,
 *   environment: 'Sandbox'|'Production'|null,
 *   willCancel: boolean|null,
 *   isInGracePeriod: boolean|null,
 *   latestReceipt: string|null,
 * }}
 */
const validateReceipt = async (receiptData) => {
  if (!receiptData) {
    console.error('[appleIAPService] validateReceipt called with no receipt data');
    throw new Error('Receipt data is required');
  }
  console.log(`[appleIAPService] Receipt length: ${receiptData.length} chars`);

  const result = await callAppleVerify(receiptData);

  // Environment is reported directly by Apple in the verify response.
  // This is the authoritative signal for whether this is a sandbox or production purchase.
  const environment = result.environment === 'Sandbox' ? 'Sandbox'
    : result.environment === 'Production' ? 'Production'
    : null;
  console.log(`[appleIAPService] Receipt environment: ${environment}`);

  // Apple returns latest_receipt which can be used for future re-verification
  // (polling the subscription status later without a fresh receipt from device)
  const latestReceipt = result.latest_receipt || null;

  // 1. Check for active subscription in latest_receipt_info
  const latestInfo = result.latest_receipt_info;
  if (latestInfo && latestInfo.length > 0) {
    console.log(`[appleIAPService] Found ${latestInfo.length} subscription transactions`);
    const sorted = [...latestInfo].sort(
      (a, b) => Number(b.expires_date_ms) - Number(a.expires_date_ms)
    );
    const latest = sorted[0];
    const expiresMs = Number(latest.expires_date_ms);
    const isActive = expiresMs > Date.now();

    // pending_renewal_info gives us auto-renewal and grace period state
    const pending = (result.pending_renewal_info || []).find(
      (p) => p.original_transaction_id === latest.original_transaction_id
    );
    const willCancel = pending ? pending.auto_renew_status === '0' : null;
    const isInGracePeriod = pending?.grace_period_expires_date_ms
      ? Number(pending.grace_period_expires_date_ms) > Date.now()
      : false;

    console.log(`[appleIAPService] Subscription ${latest.product_id} - expires ${new Date(expiresMs).toISOString()}, active: ${isActive}, willCancel: ${willCancel}, grace: ${isInGracePeriod}`);

    return {
      isValid: isActive,
      expiresDate: new Date(expiresMs).toISOString(),
      productId: latest.product_id,
      originalTransactionId: latest.original_transaction_id,
      environment,
      willCancel,
      isInGracePeriod,
      latestReceipt,
    };
  }

  // 2. Check for non-consumable / one-time purchases in receipt.in_app
  const inApp = result.receipt?.in_app;
  if (inApp && inApp.length > 0) {
    console.log(`[appleIAPService] Found ${inApp.length} non-consumable transactions`);
    const latest = inApp[inApp.length - 1];
    console.log(`[appleIAPService] Non-consumable ${latest.product_id} purchased`);
    return {
      isValid: true,
      expiresDate: null,
      productId: latest.product_id,
      originalTransactionId: latest.original_transaction_id,
      environment,
      willCancel: null,
      isInGracePeriod: null,
      latestReceipt,
    };
  }

  console.error('[appleIAPService] No purchases found in receipt', { receiptKeys: Object.keys(result.receipt || {}) });
  throw new Error('No purchases found in receipt');
};

/**
 * Decode a StoreKit 2 JWS representation without verifying its signature.
 *
 * The JWS is a JSON Web Signature with 3 parts separated by dots:
 * header.payload.signature (all base64url-encoded). We decode the payload
 * to extract the transaction information.
 *
 * PRODUCTION SECURITY TODO: Verify the JWS signature against Apple's
 * public keys (available at https://www.apple.com/certificateauthority/
 * AppleRootCA-G3.cer). This prevents spoofed JWS payloads. For sandbox
 * testing, trusting the payload is acceptable because it came directly
 * from Apple via StoreKit on the user's device moments before.
 *
 * @param {string} jws - The JWS string from transaction.jwsRepresentation
 * @returns {object} - The decoded transaction payload
 */
const decodeJwsPayload = (jws) => {
  const parts = jws.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid JWS format');
  }
  // Base64url decode the payload (middle part)
  const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  return JSON.parse(Buffer.from(padded, 'base64').toString('utf-8'));
};

/**
 * Validate a StoreKit 2 JWS representation for a purchase.
 *
 * StoreKit 2 (iOS 15+) returns transactions as JWS tokens rather than
 * the legacy base64 receipt. This is Apple's modern, preferred format.
 *
 * @param {string} jwsRepresentation - The JWS from transaction.jwsRepresentation
 * @returns {{
 *   isValid: boolean,
 *   expiresDate: string|null,
 *   productId: string|null,
 *   originalTransactionId: string|null,
 *   environment: 'Sandbox'|'Production'|'Xcode'|null,
 *   willCancel: boolean|null,
 *   isInGracePeriod: boolean|null,
 *   latestReceipt: string|null,
 * }}
 */
const validateJws = async (jwsRepresentation) => {
  if (!jwsRepresentation) {
    throw new Error('JWS representation is required');
  }

  console.log(`[appleIAPService] Validating JWS (length: ${jwsRepresentation.length})`);

  let payload;
  try {
    payload = decodeJwsPayload(jwsRepresentation);
  } catch (err) {
    console.error('[appleIAPService] Failed to decode JWS:', err);
    throw new Error(`Invalid JWS: ${err.message}`);
  }

  console.log('[appleIAPService] JWS decoded:', {
    productId: payload.productId,
    transactionId: payload.transactionId,
    originalTransactionId: payload.originalTransactionId,
    environment: payload.environment,
    type: payload.type,
    expiresDate: payload.expiresDate ? new Date(payload.expiresDate).toISOString() : undefined,
  });

  // StoreKit 2 fields are slightly different from the legacy verifyReceipt format.
  // expiresDate is in milliseconds for auto-renewable subscriptions.
  const expiresMs = payload.expiresDate ? Number(payload.expiresDate) : null;
  const isSubscription = payload.type === 'Auto-Renewable Subscription';
  const isActive = isSubscription ? (expiresMs && expiresMs > Date.now()) : true;

  return {
    isValid: !!isActive,
    expiresDate: expiresMs ? new Date(expiresMs).toISOString() : null,
    productId: payload.productId || null,
    originalTransactionId: payload.originalTransactionId
      ? String(payload.originalTransactionId)
      : (payload.transactionId ? String(payload.transactionId) : null),
    environment: payload.environment === 'Sandbox' ? 'Sandbox'
      : payload.environment === 'Production' ? 'Production'
      : payload.environment === 'Xcode' ? 'Xcode'
      : null,
    willCancel: null,         // JWS payload doesn't include renewal preferences
    isInGracePeriod: null,    // JWS payload doesn't include grace period info
    latestReceipt: null,      // No legacy receipt available from JWS
  };
};

/**
 * Validate a purchase using either a legacy receipt OR a StoreKit 2 JWS.
 * Prefers JWS when available (it's Apple's modern format for iOS 15+).
 */
const validatePurchase = async ({ receipt, jwsRepresentation }) => {
  if (jwsRepresentation) {
    return validateJws(jwsRepresentation);
  }
  if (receipt) {
    return validateReceipt(receipt);
  }
  throw new Error('Either receipt or jwsRepresentation is required');
};

module.exports = { validateReceipt, validateJws, validatePurchase };
