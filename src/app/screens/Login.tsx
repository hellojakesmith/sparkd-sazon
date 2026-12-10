import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, AlertCircle, ScanFace, Fingerprint } from 'lucide-react';
import { motion } from 'motion/react';
import logo from '../../assets/logo.png';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../components/ui/dialog';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { spring, tap, fadeUp as fadeUpFactory, staggerContainer as staggerContainerFactory } from '../lib/motion';
import { biometricService } from '../services/biometricService';

const staggerContainer = staggerContainerFactory(0.08);

const fadeUp = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: spring.snappy,
  },
};

const BIOMETRIC_ENROLL_DISMISSED_KEY = 'getsparkd.biometric.enrollDismissed';

export function Login() {
  const navigate = useNavigate();
  const { login, loginWithBiometric, isLoading } = useAuth();
  const { t } = useTranslation();
  const [showPassword, setShowPassword] = useState(false);
  const [formData, setFormData] = useState({
    email: '',
    password: '',
  });
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [loginError, setLoginError] = useState<string | null>(null);

  // Biometric sign-in state
  const [biometricReady, setBiometricReady] = useState(false);
  const [biometricLabel, setBiometricLabel] = useState<'Face ID' | 'Touch ID' | 'Biometric'>('Biometric');
  const [biometricAuthenticating, setBiometricAuthenticating] = useState(false);
  const biometricAutoTriedRef = useRef(false);

  // Enroll prompt (shown once after a successful password login)
  const [showEnrollPrompt, setShowEnrollPrompt] = useState(false);
  const [enrollLabel, setEnrollLabel] = useState<'Face ID' | 'Touch ID' | 'Biometric'>('Biometric');
  const [enrolling, setEnrolling] = useState(false);
  const pendingRefreshTokenRef = useRef<string | null>(null);
  const pendingEmailRef = useRef<string | null>(null);

  /** Map server-side error messages to something user-friendly. */
  const formatLoginError = (err: unknown): string => {
    const raw = err instanceof Error ? err.message : '';
    if (/invalid credentials/i.test(raw) || /incorrect/i.test(raw) || /wrong password/i.test(raw)) {
      return 'Incorrect email or password. Please try again.';
    }
    if (/not found|no user/i.test(raw)) {
      return 'No account found for that email.';
    }
    if (/locked|suspended/i.test(raw)) {
      return raw;
    }
    return raw || t('login.loginFailed');
  };

  // On mount: check whether the user has enrolled in biometric sign-in on this
  // device. If so, show the Face ID button and auto-prompt once.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const available = await biometricService.isAvailable();
      if (!available) return;
      const has = await biometricService.hasStoredCredentials();
      if (cancelled || !has) return;
      const label = await biometricService.label();
      if (cancelled) return;
      setBiometricLabel(label);
      setBiometricReady(true);

      // Auto-trigger Face ID once per Login screen mount
      if (!biometricAutoTriedRef.current) {
        biometricAutoTriedRef.current = true;
        handleBiometricLogin();
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleBiometricLogin = async () => {
    if (biometricAuthenticating) return;
    setBiometricAuthenticating(true);
    setLoginError(null);
    try {
      const { refreshToken } = await biometricService.authenticateAndLoad();
      await loginWithBiometric(refreshToken);
      toast.success(t('login.welcomeBack'));
      navigate('/');
    } catch (err) {
      if (biometricService.isUserCancel(err)) {
        // Silent — user explicitly tapped Cancel.
      } else {
        const msg = err instanceof Error ? err.message : '';
        // Stored refresh token is no longer valid (e.g. password changed,
        // backend rotated tokens). Wipe the Keychain entry and ask for password.
        if (/invalid refresh|unauthorized|401|no biometric/i.test(msg)) {
          await biometricService.disable();
          setBiometricReady(false);
          setLoginError('Face ID sign-in is no longer valid. Please sign in with your password.');
        } else {
          setLoginError(msg || 'Biometric sign-in failed. Try your password instead.');
        }
      }
    } finally {
      setBiometricAuthenticating(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setLoginError(null);

    const newErrors: { email?: string; password?: string } = {};
    if (!formData.email) newErrors.email = 'Email is required';
    if (!formData.password) newErrors.password = 'Password is required';

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      setLoginError(t('login.fillFields'));
      return;
    }

    try {
      await login(formData);

      // Login succeeded — tell the user immediately so the screen doesn't
      // feel stuck while we decide whether to show the Face ID enroll dialog.
      toast.success(t('login.welcomeBack'));

      // Grab the freshly-issued refresh token before we decide whether to ask
      // the user to enable biometric sign-in. authService writes it to
      // localStorage as part of login().
      const freshRefresh = localStorage.getItem('refreshToken');
      pendingRefreshTokenRef.current = freshRefresh;
      pendingEmailRef.current = formData.email;

      let available = false;
      try { available = await biometricService.isAvailable(); } catch { /* ignore */ }
      const alreadyEnrolled = available && (await biometricService.hasStoredCredentials().catch(() => false));
      const dismissed = localStorage.getItem(BIOMETRIC_ENROLL_DISMISSED_KEY) === '1';
      if (available && !alreadyEnrolled && !dismissed && freshRefresh) {
        const label = await biometricService.label().catch(() => 'Biometric' as const);
        setEnrollLabel(label);
        setShowEnrollPrompt(true);
        // Fall through to render enroll dialog; navigation happens after user
        // answers it.
        return;
      }

      navigate('/');
    } catch (error) {
      console.error('[Login] handleSubmit error:', error);
      const friendly = formatLoginError(error);
      setLoginError(friendly);
      // Safety net: also fire a toast so the user always has visible feedback,
      // even if the inline banner is off-screen (e.g. behind keyboard on iOS).
      toast.error(friendly);
    }
  };

  const handleEnrollConfirm = async () => {
    const refreshToken = pendingRefreshTokenRef.current;
    const email = pendingEmailRef.current;
    if (!refreshToken || !email) {
      setShowEnrollPrompt(false);
      navigate('/');
      return;
    }
    setEnrolling(true);
    try {
      await biometricService.enable(email, refreshToken);
      toast.success(`${enrollLabel} sign-in enabled`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Couldn't enable ${enrollLabel}`);
    } finally {
      setEnrolling(false);
      setShowEnrollPrompt(false);
      navigate('/');
    }
  };

  const handleEnrollDismiss = (permanently: boolean) => {
    if (permanently) {
      localStorage.setItem(BIOMETRIC_ENROLL_DISMISSED_KEY, '1');
    }
    setShowEnrollPrompt(false);
    navigate('/');
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={spring.snappy}
      className="min-h-screen bg-white text-gray-900 flex flex-col"
      onFocusCapture={(e: React.FocusEvent) => {
        const target = e.target;
        if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
          setTimeout(() => target.scrollIntoView({ behavior: 'smooth', block: 'center' }), 300);
        }
      }}
    >
      <div className="flex-1 max-w-sm md:max-w-[640px] mx-auto w-full px-6 py-8 flex flex-col justify-center">
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          animate="visible"
        >
          <motion.div variants={fadeUp} className="mb-12 text-center">
            <motion.div
              variants={fadeUp}
              className="flex items-center justify-center gap-2 mb-4"
            >
              <motion.img
                src={logo}
                alt="Nutra Vida"
                className="w-20 h-20 rounded-2xl shadow-[0_12px_28px_rgba(26,26,26,0.10)]"
                whileHover={{ y: -2, scale: 1.01 }}
                transition={spring.snappy}
              />
            </motion.div>
            <motion.h1 variants={fadeUp} className="text-3xl font-bold mb-2">
              {t('common.appName')}
            </motion.h1>
            <motion.p variants={fadeUp} className="text-gray-500">
              {t('login.subtitle')}
            </motion.p>
          </motion.div>

          {biometricReady && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={spring.snappy}
              className="mb-6"
            >
              <motion.div whileHover={{ scale: 1.01 }} whileTap={tap.button} transition={spring.snappy}>
                <Button
                  type="button"
                  onClick={handleBiometricLogin}
                  disabled={biometricAuthenticating || isLoading}
                  className="w-full h-14 bg-white hover:bg-[#F5F5F5] text-[#2F5D50] font-bold text-lg rounded-[20px] border-2 border-[#2F5D50] flex items-center justify-center gap-3 shadow-[0_4px_12px_rgba(47,93,80,0.08)]"
                >
                  {biometricLabel === 'Face ID' ? (
                    <ScanFace className="w-6 h-6" />
                  ) : (
                    <Fingerprint className="w-6 h-6" />
                  )}
                  {biometricAuthenticating ? 'Authenticating…' : `Sign in with ${biometricLabel}`}
                </Button>
              </motion.div>
              <div className="flex items-center gap-3 my-5">
                <div className="flex-1 h-px bg-[#EDE6DF]" />
                <span className="text-xs text-gray-400 uppercase tracking-wider">or</span>
                <div className="flex-1 h-px bg-[#EDE6DF]" />
              </div>
            </motion.div>
          )}

          {loginError && (
            <motion.div
              key={loginError}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={spring.snappy}
              role="alert"
              aria-live="polite"
              className="mb-4 flex items-start gap-2 rounded-[14px] border border-red-200 bg-red-50 px-4 py-3"
            >
              <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-red-700 leading-snug">{loginError}</p>
            </motion.div>
          )}

          <motion.form variants={fadeUp} onSubmit={handleSubmit} className="space-y-6">
            <motion.div variants={fadeUp}>
              <Label htmlFor="email" className="text-gray-700 mb-2 block">
                {t('login.email')}
              </Label>
              <motion.div whileFocus={{ scale: 1.005 }}>
                <Input
                  id="email"
                  type="email"
                  value={formData.email}
                  onChange={(e) => {
                    setFormData({ ...formData, email: e.target.value });
                    setErrors((prev) => ({ ...prev, email: undefined }));
                    if (loginError) setLoginError(null);
                  }}
                  aria-invalid={!!errors.email}
                  className={`bg-white border-[#EDE6DF] text-gray-900 text-lg h-14 rounded-[16px] focus:border-[#2F5D50] focus:ring-2 focus:ring-[#2F5D50]/20 transition-all${errors.email ? ' border-red-400 ring-red-400/20' : ''}`}
                  placeholder={t('login.emailPlaceholder')}
                  disabled={isLoading}
                />
              </motion.div>
              {errors.email && <p className="text-[12px] text-red-500 mt-1 px-1">{errors.email}</p>}
            </motion.div>

            <motion.div variants={fadeUp}>
              <Label htmlFor="password" className="text-gray-700 mb-2 block">
                {t('login.password')}
              </Label>
              <div className="relative">
                <motion.div whileFocus={{ scale: 1.005 }}>
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    value={formData.password}
                    onChange={(e) => {
                      setFormData({ ...formData, password: e.target.value });
                      setErrors((prev) => ({ ...prev, password: undefined }));
                      if (loginError) setLoginError(null);
                    }}
                    aria-invalid={!!errors.password}
                    className={`bg-white border-[#EDE6DF] text-gray-900 text-lg h-14 rounded-[16px] pr-12 focus:border-[#2F5D50] focus:ring-2 focus:ring-[#2F5D50]/20 transition-all${errors.password ? ' border-red-400 ring-red-400/20' : ''}`}
                    placeholder="••••••••"
                    disabled={isLoading}
                  />
                </motion.div>
                <motion.button
                  type="button"
                  whileTap={tap.icon}
                  transition={spring.snappy}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </motion.button>
              </div>
              {errors.password && <p className="text-[12px] text-red-500 mt-1 px-1">{errors.password}</p>}
              <div className="mt-2 text-right">
                <Link
                  to="/forgot-password"
                  className="text-sm text-[#2F5D50] font-semibold hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
            </motion.div>

            <motion.div variants={fadeUp}>
              <motion.div whileHover={{ scale: 1.01 }} whileTap={tap.button} transition={spring.snappy}>
                <Button
                  type="submit"
                  disabled={isLoading}
                  className="w-full h-14 bg-[#2F5D50] hover:bg-[#1F3D35] text-white font-bold text-lg rounded-[20px] disabled:opacity-50 shadow-[0_12px_24px_rgba(47,93,80,0.24)]"
                >
                  {isLoading ? t('login.signingIn') : t('login.signIn')}
                </Button>
              </motion.div>
            </motion.div>
          </motion.form>

          <motion.div variants={fadeUp} className="mt-8 text-center">
            <p className="text-gray-600">
              {t('login.noAccount').split('?')[0]}?{' '}
              <Link to="/register" className="text-[#2F5D50] font-semibold hover:underline">
                {t('login.noAccount').split('? ')[1] ?? 'Create one'}
              </Link>
            </p>
          </motion.div>
        </motion.div>
      </div>

      {/* Post-login prompt: offer to enroll in Face ID / Touch ID */}
      <Dialog open={showEnrollPrompt} onOpenChange={(v) => !v && handleEnrollDismiss(false)}>
        <DialogContent className="max-w-[360px] sm:max-w-[360px] rounded-[24px] sm:rounded-[24px]">
          <DialogHeader>
            <div className="mx-auto mb-2 w-14 h-14 rounded-full bg-[#2F5D50]/10 flex items-center justify-center">
              {enrollLabel === 'Face ID' ? (
                <ScanFace className="w-7 h-7 text-[#2F5D50]" />
              ) : (
                <Fingerprint className="w-7 h-7 text-[#2F5D50]" />
              )}
            </div>
            <DialogTitle className="text-[18px] font-bold text-center">
              Enable {enrollLabel} sign-in?
            </DialogTitle>
            <DialogDescription className="text-[13px] text-center text-[#6B7280] mt-2 leading-relaxed">
              Sign in faster next time with {enrollLabel}. Your credentials are
              stored securely on this device in the iOS Keychain and never
              leave your phone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col gap-2 mt-4 sm:flex-col">
            <Button
              onClick={handleEnrollConfirm}
              disabled={enrolling}
              className="w-full h-12 rounded-[16px] text-[15px] font-semibold bg-[#2F5D50] hover:bg-[#1F3D35] text-white"
            >
              {enrolling ? 'Enabling…' : `Enable ${enrollLabel}`}
            </Button>
            <Button
              variant="ghost"
              onClick={() => handleEnrollDismiss(true)}
              disabled={enrolling}
              className="w-full h-11 rounded-[16px] text-[14px] font-semibold text-gray-600"
            >
              Not now
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}