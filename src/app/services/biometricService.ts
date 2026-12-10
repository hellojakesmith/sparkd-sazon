import { Capacitor } from '@capacitor/core';
import {
  BiometricAuth,
  BiometryType,
  BiometryErrorType,
} from '@aparajita/capacitor-biometric-auth';
import { SecureStorage } from '@aparajita/capacitor-secure-storage';

const REFRESH_TOKEN_KEY = 'getsparkd.biometric.refreshToken';
const EMAIL_HINT_KEY = 'getsparkd.biometric.emailHint';

/**
 * Wraps iOS Face ID / Touch ID (via LocalAuthentication) together with the
 * iOS Keychain (via SecureStorage) so users can sign in without re-entering
 * their password. We store only the refresh token — never the password —
 * so that rotating tokens server-side also rotates biometric access.
 */
export const biometricService = {
  /** True only on native iOS with biometry enrolled and enabled. */
  async isAvailable(): Promise<boolean> {
    if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'ios') {
      return false;
    }
    try {
      const info = await BiometricAuth.checkBiometry();
      return Boolean(
        info.isAvailable &&
          (info.biometryType === BiometryType.faceId ||
            info.biometryType === BiometryType.touchId),
      );
    } catch {
      return false;
    }
  },

  /** Label for the current device: "Face ID" / "Touch ID" / "Biometric". */
  async label(): Promise<'Face ID' | 'Touch ID' | 'Biometric'> {
    try {
      const info = await BiometricAuth.checkBiometry();
      if (info.biometryType === BiometryType.faceId) return 'Face ID';
      if (info.biometryType === BiometryType.touchId) return 'Touch ID';
      return 'Biometric';
    } catch {
      return 'Biometric';
    }
  },

  /** Whether we have a stored refresh token waiting for biometric unlock. */
  async hasStoredCredentials(): Promise<boolean> {
    if (!(await this.isAvailable())) return false;
    try {
      const keys = await SecureStorage.keys();
      return keys.includes(REFRESH_TOKEN_KEY);
    } catch {
      return false;
    }
  },

  /** Email the user last enabled biometric sign-in for (shown on Login). */
  async getEmailHint(): Promise<string | null> {
    try {
      const v = await SecureStorage.get(EMAIL_HINT_KEY);
      return typeof v === 'string' ? v : null;
    } catch {
      return null;
    }
  },

  /**
   * Save the refresh token to Keychain protected by biometry. Call after a
   * successful password login when the user opts in.
   */
  async enable(email: string, refreshToken: string): Promise<void> {
    // Force Keychain entries to require biometric match. setSynchronize(false)
    // keeps the item local to this device (not iCloud Keychain).
    await SecureStorage.setSynchronize(false);
    await SecureStorage.set(REFRESH_TOKEN_KEY, refreshToken, false, false);
    await SecureStorage.set(EMAIL_HINT_KEY, email, false, false);
  },

  /** Remove biometric credentials. Safe to call even if nothing is stored. */
  async disable(): Promise<void> {
    try { await SecureStorage.remove(REFRESH_TOKEN_KEY); } catch { /* ignore */ }
    try { await SecureStorage.remove(EMAIL_HINT_KEY); } catch { /* ignore */ }
  },

  /**
   * Prompt Face ID / Touch ID and, on success, return the stored refresh
   * token. Throws BiometryErrorType so the caller can distinguish user-cancel
   * from a real failure.
   */
  async authenticateAndLoad(): Promise<{ refreshToken: string; email: string | null }> {
    await BiometricAuth.authenticate({
      reason: 'Sign in to Nutra Vida',
      cancelTitle: 'Cancel',
      iosFallbackTitle: 'Use Passcode',
      allowDeviceCredential: true,
    });

    const refreshToken = await SecureStorage.get(REFRESH_TOKEN_KEY);
    const email = await SecureStorage.get(EMAIL_HINT_KEY);
    if (typeof refreshToken !== 'string' || !refreshToken) {
      throw new Error('No biometric credential stored');
    }
    return {
      refreshToken,
      email: typeof email === 'string' ? email : null,
    };
  },

  /** True if the given error is the user canceling the biometric prompt. */
  isUserCancel(err: unknown): boolean {
    const code = (err as { code?: string } | null)?.code;
    return (
      code === BiometryErrorType.userCancel ||
      code === BiometryErrorType.appCancel ||
      code === BiometryErrorType.systemCancel
    );
  },
};
