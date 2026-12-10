import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Eye,
  EyeOff,
  CheckCircle2,
  ArrowLeft,
  CreditCard,
  Lock,
  Tag,
  X,
  ExternalLink,
  ScanFace,
  Fingerprint,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import logo from '../../assets/logo.png';
import { loadStripe } from '@stripe/stripe-js';
import {
  Elements,
  PaymentElement,
  useStripe,
  useElements,
} from '@stripe/react-stripe-js';
import { Capacitor } from '@capacitor/core';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../services/api';
import { iapService } from '../services/iapService';
import { biometricService } from '../services/biometricService';
import { Button } from '../components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../components/ui/dialog';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { spring, tap, staggerContainer as staggerContainerFactory } from '../lib/motion';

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

function NativeRegisterScreen() {
  const navigate = useNavigate();
  const { refreshUser } = useAuth();
  const [step, setStep] = useState<1 | 2>(1);
  const [formData, setFormData] = useState<FormData>({
    email: '',
    password: '',
    confirmPassword: '',
    firstName: '',
    lastName: '',
    dietaryPreference: 'no_restrictions',
  });
  const [iapProduct, setIapProduct] = useState<{ priceString: string; title: string } | null>(null);
  const [purchasing, setPurchasing] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [loadingProduct, setLoadingProduct] = useState(true);

  // Face ID enrollment prompt (shown once after a successful fresh signup)
  const [showEnrollPrompt, setShowEnrollPrompt] = useState(false);
  const [enrollLabel, setEnrollLabel] = useState<'Face ID' | 'Touch ID' | 'Biometric'>('Biometric');
  const [enrolling, setEnrolling] = useState(false);

  const loadProduct = async () => {
    setLoadingProduct(true);
    // Hard guarantee: spinner stops after 12 seconds no matter what
    const safetyTimeout = setTimeout(() => {
      console.warn('[NativeRegister] Safety timeout reached, forcing loading=false');
      setLoadingProduct(false);
    }, 12000);

    try {
      const product = await Promise.race([
        iapService.getSubscriptionProduct(),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 10000)),
      ]);
      if (product) {
        setIapProduct({ priceString: product.priceString, title: product.title });
      } else {
        setIapProduct(null);
        // Run diagnostics in background — don't block UI on it
        iapService.getSubscriptionDiagnostics()
          .then((diagnostics) => {
            console.error('[NativeRegister] IAP diagnostics after null product:', diagnostics);
          })
          .catch((err) => {
            console.error('[NativeRegister] Diagnostics call failed:', err);
          });
      }
    } catch (err) {
      console.error('[NativeRegister] Failed to load IAP product:', err);
      setIapProduct(null);
    } finally {
      clearTimeout(safetyTimeout);
      setLoadingProduct(false);
    }
  };

  useEffect(() => {
    loadProduct();
  }, []);

  const handleChange = (patch: Partial<FormData>) => {
    setFormData((prev) => ({ ...prev, ...patch }));
  };

  const handlePurchaseAndRegister = async () => {
    setPurchasing(true);
    try {
      const purchaseResult = await iapService.purchase();

      // Register the account with the Apple receipt
      const response = await apiClient.post<{ user: any; accessToken: string; refreshToken: string }>('/auth/register-iap', {
        email: formData.email,
        password: formData.password,
        firstName: formData.firstName,
        lastName: formData.lastName,
        dietaryPreference: formData.dietaryPreference,
        receipt: purchaseResult.receipt,
        jwsRepresentation: purchaseResult.jwsRepresentation,
        productIdentifier: purchaseResult.productIdentifier,
        transactionId: purchaseResult.transactionId,
        environment: purchaseResult.environment,
        expirationDate: purchaseResult.expirationDate,
        originalPurchaseDate: purchaseResult.originalPurchaseDate,
      });

      if (response.success && response.data) {
        localStorage.setItem('accessToken', response.data.accessToken);
        localStorage.setItem('refreshToken', response.data.refreshToken);
        apiClient.setToken(response.data.accessToken);
        // Populate AuthContext's user state BEFORE navigating so ProtectedRoute
        // doesn't bounce us to /login. refreshUser() fetches /auth/me and sets
        // the user in context, which makes isAuthenticated=true.
        await refreshUser();
        toast.success('Welcome to Nutra Vida!');

        // Ask the user whether to enable Face ID / Touch ID before proceeding
        // to onboarding. If biometric isn't available or they previously said
        // "not now" on login, skip straight to onboarding.
        const available = await biometricService.isAvailable();
        const dismissed = localStorage.getItem(BIOMETRIC_ENROLL_DISMISSED_KEY) === '1';
        if (available && !dismissed) {
          const label = await biometricService.label();
          setEnrollLabel(label);
          setShowEnrollPrompt(true);
          return;
        }
        navigate('/onboarding');
      } else {
        throw new Error(response.message || 'Registration failed');
      }
    } catch (err: unknown) {
      console.error('[NativeRegister] Purchase error:', err);
      const msg = err instanceof Error ? err.message : 'Purchase failed';
      const code = (err as any)?.code;
      // Don't show error if user explicitly cancelled the purchase
      if (code === 'USER_CANCELLED' || msg.toLowerCase().includes('user cancelled') || msg.toLowerCase().includes('user canceled')) {
        return;
      }
      toast.error(`${msg}${code ? ` (${code})` : ''}`);
    } finally {
      setPurchasing(false);
    }
  };

  const handleEnrollConfirm = async () => {
    const refreshToken = localStorage.getItem('refreshToken');
    const email = formData.email;
    if (!refreshToken || !email) {
      setShowEnrollPrompt(false);
      navigate('/onboarding');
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
      navigate('/onboarding');
    }
  };

  const handleEnrollDismiss = (permanently: boolean) => {
    if (permanently) {
      localStorage.setItem(BIOMETRIC_ENROLL_DISMISSED_KEY, '1');
    }
    setShowEnrollPrompt(false);
    navigate('/onboarding');
  };

  const handleRestore = async () => {
    setRestoring(true);
    try {
      const purchases = await iapService.restorePurchases();
      if (purchases.length > 0) {
        toast.success('Subscription restored! Please sign in with your existing account.');
        navigate('/login');
      } else {
        toast.error('No active subscriptions found.');
      }
    } catch {
      toast.error('Failed to restore purchases.');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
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
        <motion.div variants={staggerContainer} initial="hidden" animate="visible">
          <motion.div variants={fadeUp} className="mb-8 text-center">
            <div className="flex items-center justify-center gap-2 mb-4">
              <motion.img
                src={logo}
                alt="Nutra Vida"
                className="w-20 h-20 rounded-2xl shadow-[0_12px_28px_rgba(26,26,26,0.10)]"
                whileHover={{ y: -2, scale: 1.01 }}
                transition={spring.snappy}
              />
            </div>
            <h1 className="text-3xl font-bold mb-1">Nutra Vida</h1>
            <p className="text-gray-500 text-sm">
              {step === 1 ? 'Create your account' : 'Subscribe to get started'}
            </p>
          </motion.div>

          <motion.div variants={fadeUp} className="mb-8">
            <div className="relative h-2 rounded-full bg-[#EDE6DF] overflow-hidden mb-3">
              <motion.div
                initial={{ width: '50%' }}
                animate={{ width: step === 2 ? '100%' : '50%' }}
                transition={{ duration: 0.4 }}
                className="absolute inset-y-0 left-0 bg-[#2F5D50] rounded-full"
              />
            </div>
            <div className="flex items-center gap-2">
              {([1, 2] as const).map((s) => (
                <div key={s} className="flex-1 flex items-center gap-2">
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 transition-colors ${step >= s ? 'bg-[#2F5D50] text-white' : 'bg-[#EDE6DF] text-gray-400'}`}>
                    {s}
                  </div>
                  {s < 2 && <div className={`flex-1 h-0.5 rounded-full transition-colors ${step > s ? 'bg-[#2F5D50]' : 'bg-[#EDE6DF]'}`} />}
                </div>
              ))}
            </div>
          </motion.div>

          <AnimatePresence mode="wait">
            {step === 1 ? (
              <motion.div
                key="account-step"
                initial={{ opacity: 0, x: 40 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -40 }}
                transition={{ duration: 0.35 }}
              >
                <AccountStep formData={formData} onChange={handleChange} onNext={() => setStep(2)} />
              </motion.div>
            ) : (
              <motion.div
                key="iap-step"
                initial={{ opacity: 0, x: 40 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -40 }}
                transition={{ duration: 0.35 }}
              >
                <div className="space-y-5">
                  <div
                    className="bg-white rounded-[20px] border border-[#EDE6DF] p-5 space-y-3 shadow-[0_10px_24px_rgba(26,26,26,0.05)]"
                  >
                    {[
                      'AI-generated meal plans',
                      'Macro tracking & food logging',
                      'USDA food database (900k+ foods)',
                      'Community & recipe sharing',
                      'AI chatbot',
                    ].map((feature) => (
                      <div key={feature} className="flex items-center gap-3">
                        <CheckCircle2 className="w-4 h-4 text-[#2F5D50] flex-shrink-0" />
                        <span className="text-sm text-gray-700">{feature}</span>
                      </div>
                    ))}
                  </div>

                  <div className="text-center">
                    <div className="flex items-baseline justify-center gap-1 min-h-[48px]">
                      {loadingProduct ? (
                        <svg className="animate-spin w-6 h-6 text-[#2F5D50]" viewBox="0 0 24 24" fill="none">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                        </svg>
                      ) : iapProduct ? (
                        <>
                          <span className="text-4xl font-bold text-gray-900">
                            {iapProduct.priceString}
                          </span>
                          <span className="text-gray-500 text-sm">/month</span>
                        </>
                      ) : (
                        <div className="text-center w-full space-y-2">
                          <p className="text-sm text-amber-700 font-semibold">App Store subscription unavailable</p>
                          <p className="text-xs text-gray-600">Continue on the web to subscribe and create your account.</p>
                          <button
                            onClick={loadProduct}
                            className="text-xs text-[#2F5D50] font-semibold underline"
                          >
                            Tap to retry
                          </button>
                        </div>
                      )}
                    </div>
                    {iapProduct && (
                      <p className="text-xs text-gray-400 mt-1">Cancel anytime · No hidden fees</p>
                    )}
                  </div>

                  <div className="space-y-3">
                    {iapProduct ? (
                      <motion.div whileTap={tap.button} transition={spring.snappy}>
                        <Button
                          onClick={handlePurchaseAndRegister}
                          disabled={purchasing}
                          className="w-full h-14 bg-[#2F5D50] hover:bg-[#1F3D35] text-white font-bold text-lg rounded-[20px] flex items-center justify-center gap-2 shadow-[0_12px_24px_rgba(47,93,80,0.24)]"
                        >
                          {purchasing ? (
                            <>
                              <svg className="animate-spin w-5 h-5 text-white" viewBox="0 0 24 24" fill="none">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                              </svg>
                              Processing...
                            </>
                          ) : (
                            'Subscribe & Create Account'
                          )}
                        </Button>
                      </motion.div>
                    ) : (
                      // Fallback when IAP unavailable: open web checkout in external browser
                      <motion.div whileTap={tap.button} transition={spring.snappy}>
                        <Button
                          onClick={() => {
                            const url = 'https://getsparkd.life/register';
                            window.open(url, '_blank');
                          }}
                          disabled={loadingProduct}
                          className="w-full h-14 bg-[#2F5D50] hover:bg-[#1F3D35] text-white font-bold text-lg rounded-[20px] flex items-center justify-center gap-2 shadow-[0_12px_24px_rgba(47,93,80,0.24)]"
                        >
                          <ExternalLink className="w-5 h-5" />
                          Continue on Web
                        </Button>
                      </motion.div>
                    )}

                    <motion.button
                      whileTap={tap.button}
                      transition={spring.snappy}
                      onClick={() => setStep(1)}
                      className="w-full py-3 rounded-[16px] border border-[#EDE6DF] text-gray-600 text-sm font-semibold hover:bg-[#F5F5F5] transition-colors flex items-center justify-center gap-2"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      Back to Account Details
                    </motion.button>
                  </div>

                  <div className="text-center">
                    <button
                      onClick={handleRestore}
                      disabled={restoring}
                      className="text-[#2F5D50] text-sm font-semibold hover:underline disabled:opacity-50"
                    >
                      {restoring ? 'Restoring...' : 'Restore Purchases'}
                    </button>
                  </div>

                  <p className="text-[10px] text-gray-400 text-center leading-relaxed">
                    Payment is charged to your Apple ID account at confirmation of purchase. <strong>Nutra Vida Premium</strong> is a <strong>monthly auto-renewing subscription</strong> priced at <strong>{iapProduct?.priceString ?? 'the listed amount'}/month</strong>. Subscription automatically renews unless it is canceled at least 24 hours before the end of the current period. You can manage and cancel subscriptions in your Account Settings on the App Store.
                  </p>

                  <p className="text-[10px] text-gray-400 text-center leading-relaxed">
                    By subscribing, you agree to our{' '}
                    <a href="/eula" target="_blank" rel="noopener noreferrer" className="text-[#2F5D50] underline font-medium">
                      Terms of Use (EULA)
                    </a>
                    {' '}and{' '}
                    <a href="/privacy" target="_blank" rel="noopener noreferrer" className="text-[#2F5D50] underline font-medium">
                      Privacy Policy
                    </a>.
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {step === 1 && (
            <motion.div variants={fadeUp} className="mt-6 text-center">
              <p className="text-gray-600 text-sm">
                Already have an account?{' '}
                <Link to="/login" className="text-[#2F5D50] font-semibold hover:underline">
                  Sign in
                </Link>
              </p>
            </motion.div>
          )}
        </motion.div>
      </div>

      {/* Post-signup prompt: offer to enroll in Face ID / Touch ID */}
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

const stripePublishableKey = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY as string | undefined;
const stripePromise = stripePublishableKey ? loadStripe(stripePublishableKey) : null;

type DietaryPreference =
  | 'no_restrictions'
  | 'vegetarian'
  | 'vegan'
  | 'pescatarian'
  | 'keto'
  | 'dairy_free'
  | 'gluten_free'
  | 'high_protein';

const DIETARY_OPTIONS: { value: DietaryPreference; label: string }[] = [
  { value: 'no_restrictions', label: 'No Restrictions' },
  { value: 'vegetarian', label: 'Vegetarian' },
  { value: 'vegan', label: 'Vegan' },
  { value: 'pescatarian', label: 'Pescatarian' },
  { value: 'keto', label: 'Keto' },
  { value: 'dairy_free', label: 'Dairy-Free' },
  { value: 'gluten_free', label: 'Gluten-Free' },
  { value: 'high_protein', label: 'High-Protein' },
];

interface FormData {
  email: string;
  password: string;
  confirmPassword: string;
  firstName: string;
  lastName: string;
  dietaryPreference: DietaryPreference;
}

interface SubscriptionIntent {
  subscriptionId: string;
  clientSecret: string;
}

interface AccountStepProps {
  formData: FormData;
  onChange: (patch: Partial<FormData>) => void;
  onNext: () => void;
}

function AccountStep({ formData, onChange, onNext }: AccountStepProps) {
  const { t } = useTranslation();
  const [showPassword, setShowPassword] = useState(false);
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string; confirmPassword?: string }>({});

  const handleNext = (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});

    const newErrors: { email?: string; password?: string; confirmPassword?: string } = {};
    if (!formData.email) newErrors.email = 'Email is required';
    if (!formData.password) newErrors.password = 'Password is required';
    else if (formData.password.length < 6) newErrors.password = 'Must be at least 6 characters';
    if (formData.password && formData.password !== formData.confirmPassword) {
      newErrors.confirmPassword = 'Passwords don\'t match';
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      if (newErrors.email) toast.error(t('register.fillFields'));
      else if (newErrors.password) toast.error(t('register.passwordLength'));
      else if (newErrors.confirmPassword) toast.error(t('register.passwordMatch'));
      return;
    }
    if (!ageConfirmed) {
      toast.error('You must be 18 or older to create an account.');
      return;
    }
    if (!termsAccepted) {
      toast.error('You must accept the Terms & Conditions to continue.');
      return;
    }
    onNext();
  };

  return (
    <motion.form
      onSubmit={handleNext}
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className="space-y-5"
    >
      <motion.div variants={fadeUp} className="grid grid-cols-2 gap-4">
        <div>
          <Label htmlFor="firstName" className="text-gray-700 mb-2 block text-sm">
            {t('register.firstName')}
          </Label>
          <Input
            id="firstName"
            type="text"
            value={formData.firstName}
            onChange={(e) => onChange({ firstName: e.target.value })}
            className="bg-white border-[#EDE6DF] text-gray-900 h-12 rounded-[16px] focus:border-[#2F5D50] focus:ring-2 focus:ring-[#2F5D50]/20 transition-all"
            placeholder="John"
          />
        </div>
        <div>
          <Label htmlFor="lastName" className="text-gray-700 mb-2 block text-sm">
            {t('register.lastName')}
          </Label>
          <Input
            id="lastName"
            type="text"
            value={formData.lastName}
            onChange={(e) => onChange({ lastName: e.target.value })}
            className="bg-white border-[#EDE6DF] text-gray-900 h-12 rounded-[16px] focus:border-[#2F5D50] focus:ring-2 focus:ring-[#2F5D50]/20 transition-all"
            placeholder="Doe"
          />
        </div>
      </motion.div>

      <motion.div variants={fadeUp}>
        <Label htmlFor="email" className="text-gray-700 mb-2 block text-sm">
          {t('register.email')} *
        </Label>
        <Input
          id="email"
          type="email"
          value={formData.email}
          onChange={(e) => {
            onChange({ email: e.target.value });
            setErrors((prev) => ({ ...prev, email: undefined }));
          }}
          aria-invalid={!!errors.email}
          className={`bg-white border-[#EDE6DF] text-gray-900 h-12 rounded-[16px] focus:border-[#2F5D50] focus:ring-2 focus:ring-[#2F5D50]/20 transition-all${errors.email ? ' border-red-400 ring-red-400/20' : ''}`}
          placeholder="you@example.com"
          required
        />
        {errors.email && <p className="text-[12px] text-red-500 mt-1 px-1">{errors.email}</p>}
      </motion.div>

      <motion.div variants={fadeUp}>
        <Label htmlFor="password" className="text-gray-700 mb-2 block text-sm">
          {t('register.password')} *
        </Label>
        <div className="relative">
          <Input
            id="password"
            type={showPassword ? 'text' : 'password'}
            value={formData.password}
            onChange={(e) => {
              onChange({ password: e.target.value });
              setErrors((prev) => ({ ...prev, password: undefined }));
            }}
            aria-invalid={!!errors.password}
            className={`bg-white border-[#EDE6DF] text-gray-900 h-12 rounded-[16px] pr-12 focus:border-[#2F5D50] focus:ring-2 focus:ring-[#2F5D50]/20 transition-all${errors.password ? ' border-red-400 ring-red-400/20' : ''}`}
            placeholder="••••••••"
            required
          />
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
        <p className="text-xs text-gray-500 mt-1">{t('register.passwordHint')}</p>
        {errors.password && <p className="text-[12px] text-red-500 mt-1 px-1">{errors.password}</p>}
      </motion.div>

      <motion.div variants={fadeUp}>
        <Label htmlFor="confirmPassword" className="text-gray-700 mb-2 block text-sm">
          {t('register.confirmPassword')} *
        </Label>
        <Input
          id="confirmPassword"
          type={showPassword ? 'text' : 'password'}
          value={formData.confirmPassword}
          onChange={(e) => {
            onChange({ confirmPassword: e.target.value });
            setErrors((prev) => ({ ...prev, confirmPassword: undefined }));
          }}
          aria-invalid={!!errors.confirmPassword}
          className={`bg-white border-[#EDE6DF] text-gray-900 h-12 rounded-[16px] focus:border-[#2F5D50] focus:ring-2 focus:ring-[#2F5D50]/20 transition-all${errors.confirmPassword ? ' border-red-400 ring-red-400/20' : ''}`}
          placeholder="••••••••"
          required
        />
        {errors.confirmPassword && <p className="text-[12px] text-red-500 mt-1 px-1">{errors.confirmPassword}</p>}
      </motion.div>

      <motion.div variants={fadeUp}>
        <label className="text-gray-700 mb-2 block text-sm font-medium">
          Dietary Preference
        </label>
        <div className="flex flex-wrap gap-2">
          {DIETARY_OPTIONS.map(({ value, label }) => {
            const selected = formData.dietaryPreference === value;
            return (
              <motion.button
                key={value}
                type="button"
                whileTap={tap.button}
                transition={spring.snappy}
                onClick={() => onChange({ dietaryPreference: value })}
                className={`px-3 py-1.5 rounded-full text-sm font-semibold border transition-colors ${
                  selected
                    ? 'bg-[#2F5D50] text-white border-[#2F5D50]'
                    : 'bg-[#F5F5F5] text-gray-700 border-[#EDE6DF] hover:border-[#2F5D50] hover:text-[#2F5D50]'
                }`}
              >
                {label}
              </motion.button>
            );
          })}
        </div>
      </motion.div>

      <motion.label variants={fadeUp} className="flex items-start gap-3 cursor-pointer select-none mt-2">
        <div className="relative mt-0.5 flex-shrink-0">
          <input
            type="checkbox"
            checked={ageConfirmed}
            onChange={(e) => setAgeConfirmed(e.target.checked)}
            className="sr-only"
          />
          <div
            className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-colors ${
              ageConfirmed ? 'bg-[#2F5D50] border-[#2F5D50]' : 'bg-white border-gray-300'
            }`}
          >
            {ageConfirmed && (
              <svg className="w-3 h-3 text-white" viewBox="0 0 12 12" fill="none">
                <path d="M2 6l3 3 5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
          </div>
        </div>
        <span className="text-sm text-gray-600 leading-snug">
          I confirm that I am <strong className="text-gray-900">18 years of age or older</strong> and
          I agree to the{' '}
          <a href="/privacy" target="_blank" className="text-[#2F5D50] underline font-medium">
            Privacy Policy
          </a>
          {' '}and the{' '}
          <a href="/cookies" target="_blank" className="text-[#2F5D50] underline font-medium">
            Cookie Policy
          </a>
          .
        </span>
      </motion.label>

      <motion.label variants={fadeUp} className="flex items-start gap-3 cursor-pointer select-none">
        <div className="relative mt-0.5 flex-shrink-0">
          <input
            type="checkbox"
            checked={termsAccepted}
            onChange={(e) => setTermsAccepted(e.target.checked)}
            className="sr-only"
          />
          <div
            className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-colors ${
              termsAccepted ? 'bg-[#2F5D50] border-[#2F5D50]' : 'bg-white border-gray-300'
            }`}
          >
            {termsAccepted && (
              <svg className="w-3 h-3 text-white" viewBox="0 0 12 12" fill="none">
                <path d="M2 6l3 3 5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
          </div>
        </div>
        <span className="text-sm text-gray-600 leading-snug">
          I have read and agree to the{' '}
          <a href="/terms" target="_blank" className="text-[#2F5D50] underline font-medium">
            Terms &amp; Conditions
          </a>
          , including the <strong className="text-gray-900">no-refund policy</strong>.
        </span>
      </motion.label>

      <motion.div variants={fadeUp}>
        <motion.div whileHover={{ scale: 1.01 }} whileTap={tap.button} transition={spring.snappy}>
          <Button
            type="submit"
            disabled={!ageConfirmed || !termsAccepted}
            className="w-full h-14 bg-[#2F5D50] hover:bg-[#1F3D35] text-white font-bold text-lg rounded-[20px] mt-6 disabled:opacity-50 disabled:cursor-not-allowed shadow-[0_12px_24px_rgba(47,93,80,0.24)]"
          >
            {t('register.continueToPayment')}
          </Button>
        </motion.div>
      </motion.div>
    </motion.form>
  );
}

interface CardFormProps {
  subscriptionId: string;
  onSuccess: (subscriptionId: string) => Promise<void>;
}

function CardForm({ subscriptionId, onSuccess }: CardFormProps) {
  const stripe = useStripe();
  const elements = useElements();
  const { t } = useTranslation();
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements) return;

    setSubmitting(true);
    try {
      const { error } = await stripe.confirmPayment({
        elements,
        redirect: 'if_required',
      });

      if (error) {
        toast.error(error.message ?? t('register.paymentFailed'));
        return;
      }

      await onSuccess(subscriptionId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('register.registrationFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <motion.form
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={spring.snappy}
      onSubmit={handleSubmit}
      className="space-y-5"
    >
      <motion.div
        whileHover={{ y: -2 }}
        transition={spring.snappy}
        className="bg-white rounded-[20px] border border-[#EDE6DF] p-5 shadow-[0_10px_24px_rgba(26,26,26,0.05)]"
      >
        <PaymentElement
          options={{
            layout: 'tabs',
            paymentMethodOrder: ['card', 'apple_pay', 'google_pay'],
          }}
        />
      </motion.div>

      <motion.div whileHover={{ scale: 1.01 }} whileTap={tap.button} transition={spring.snappy}>
        <Button
          type="submit"
          disabled={!stripe || submitting}
          className="w-full h-14 bg-[#2F5D50] hover:bg-[#1F3D35] text-white font-bold text-lg rounded-[20px] disabled:opacity-50 shadow-[0_12px_24px_rgba(47,93,80,0.24)]"
        >
          {submitting ? (
            <span className="flex items-center gap-2">
              <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              {t('register.activating')}
            </span>
          ) : (
            <span className="flex items-center justify-center gap-2">
              <Lock className="w-4 h-4" />
              {t('register.subscribe')}
            </span>
          )}
        </Button>
      </motion.div>
    </motion.form>
  );
}

interface CouponSectionProps {
  onCouponApplied: (code: string) => void;
}

function CouponSection({ onCouponApplied }: CouponSectionProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [validating, setValidating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleApply = async () => {
    if (!code.trim()) return;
    setValidating(true);
    setError(null);
    try {
      const response = await apiClient.post<{ valid: boolean }>('/auth/validate-coupon', { code });
      if (response.data?.valid) {
        onCouponApplied(code.trim());
      } else {
        setError(t('register.invalidCoupon'));
      }
    } catch {
      setError(t('register.couponError'));
    } finally {
      setValidating(false);
    }
  };

  if (!open) {
    return (
      <motion.button
        type="button"
        whileTap={tap.button}
        transition={spring.snappy}
        onClick={() => setOpen(true)}
        className="flex items-center gap-1.5 text-sm text-[#2F5D50] hover:underline mx-auto"
      >
        <Tag className="w-3.5 h-3.5" />
        {t('register.haveCoupon')}
      </motion.button>
    );
  }

  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: 'auto', opacity: 1 }}
      transition={{ duration: 0.3 }}
      className="bg-white rounded-[16px] border border-[#EDE6DF] p-4 space-y-3 overflow-hidden shadow-[0_8px_20px_rgba(26,26,26,0.05)]"
    >
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-gray-700 flex items-center gap-1.5">
          <Tag className="w-4 h-4 text-[#2F5D50]" />
          {t('register.haveCoupon')}
        </p>
        <motion.button
          type="button"
          whileTap={tap.icon}
          transition={spring.snappy}
          onClick={() => {
            setOpen(false);
            setError(null);
          }}
        >
          <X className="w-4 h-4 text-gray-400 hover:text-gray-600" />
        </motion.button>
      </div>

      <div className="flex gap-2">
        <Input
          value={code}
          onChange={(e) => {
            setCode(e.target.value);
            setError(null);
          }}
          onKeyDown={(e) => e.key === 'Enter' && handleApply()}
          placeholder={t('register.couponPlaceholder')}
          className="bg-[#F5F5F5] border-[#EDE6DF] text-gray-900 h-11 rounded-[12px] flex-1 uppercase tracking-widest text-sm focus:border-[#2F5D50] focus:ring-2 focus:ring-[#2F5D50]/20 transition-all"
          disabled={validating}
          autoFocus
        />
        <motion.div whileTap={tap.button} transition={spring.snappy}>
          <Button
            type="button"
            onClick={handleApply}
            disabled={!code.trim() || validating}
            className="h-11 px-5 bg-[#2F5D50] hover:bg-[#1F3D35] text-white font-bold rounded-[12px] disabled:opacity-50"
          >
            {validating ? (
              <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin block" />
            ) : (
              t('common.apply')
            )}
          </Button>
        </motion.div>
      </div>

      {error && <p className="text-xs text-red-600">{error}</p>}
    </motion.div>
  );
}

interface CouponAppliedProps {
  code: string;
  onClear: () => void;
  onRegister: () => Promise<void>;
  registering: boolean;
}

function CouponApplied({ code, onClear, onRegister, registering }: CouponAppliedProps) {
  const { t } = useTranslation();
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={spring.snappy}
      className="space-y-4"
    >
      <div className="bg-emerald-50 border border-emerald-200 rounded-[16px] p-4 flex items-start gap-3 shadow-[0_8px_20px_rgba(16,185,129,0.08)]">
        <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-emerald-800">{t('register.couponApplied')}</p>
          <p className="text-xs text-emerald-700 mt-0.5">
            {t('register.couponFreeAccess', { code })}
          </p>
        </div>
        <motion.button type="button" whileTap={tap.icon} transition={spring.snappy} onClick={onClear} className="text-emerald-500 hover:text-emerald-700">
          <X className="w-4 h-4" />
        </motion.button>
      </div>

      <motion.div whileHover={{ scale: 1.01 }} whileTap={tap.button} transition={spring.snappy}>
        <Button
          type="button"
          onClick={onRegister}
          disabled={registering}
          className="w-full h-14 bg-[#2F5D50] hover:bg-[#1F3D35] text-white font-bold text-lg rounded-[20px] disabled:opacity-50 shadow-[0_12px_24px_rgba(47,93,80,0.24)]"
        >
          {registering ? (
            <span className="flex items-center gap-2">
              <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              {t('register.creating')}
            </span>
          ) : (
            t('register.createAccount')
          )}
        </Button>
      </motion.div>
    </motion.div>
  );
}

interface PaymentStepProps {
  email: string;
  onBack: () => void;
  onStripeSuccess: (subscriptionId: string) => Promise<void>;
  onCouponSuccess: (couponCode: string) => Promise<void>;
}

function PaymentStep({ email, onBack, onStripeSuccess, onCouponSuccess }: PaymentStepProps) {
  const { t } = useTranslation();
  const [intent, setIntent] = useState<SubscriptionIntent | null>(null);
  const [loadingIntent, setLoadingIntent] = useState(false);
  const [intentError, setIntentError] = useState<string | null>(null);
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [registering, setRegistering] = useState(false);

  const planFeatures = [
    t('register.feature1'),
    t('register.feature2'),
    t('register.feature3'),
    t('register.feature4'),
    t('register.feature5'),
  ];

  const loadIntent = useCallback(async () => {
    setLoadingIntent(true);
    setIntentError(null);
    try {
      const response = await apiClient.post<SubscriptionIntent>(
        '/stripe/create-subscription-intent',
        { email },
      );
      if (!response.data) throw new Error(response.message || 'Failed to initialise payment');
      setIntent(response.data);
    } catch (err) {
      setIntentError(err instanceof Error ? err.message : 'Failed to load payment form');
    } finally {
      setLoadingIntent(false);
    }
  }, [email]);

  useEffect(() => {
    if (!appliedCoupon && !intent && !loadingIntent && !intentError) {
      loadIntent();
    }
  }, [appliedCoupon, intent, loadingIntent, intentError, loadIntent]);

  const handleCouponRegister = async () => {
    if (!appliedCoupon) return;
    setRegistering(true);
    try {
      await onCouponSuccess(appliedCoupon);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('register.registrationFailed'));
      setRegistering(false);
    }
  };

  if (!stripePublishableKey) {
    return (
      <div className="rounded-[16px] bg-yellow-50 border border-yellow-200 p-4 text-sm text-yellow-800">
        {t('register.stripeConfig')}
      </div>
    );
  }

  return (
    <motion.div
      key="payment-step"
      initial={{ opacity: 0, x: 40 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -40 }}
      transition={{ duration: 0.35 }}
      className="space-y-5"
    >
      <motion.button
        type="button"
        whileTap={tap.button}
        transition={spring.snappy}
        onClick={onBack}
        className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700"
        disabled={loadingIntent || registering}
      >
        <ArrowLeft className="w-4 h-4" />
        {t('common.back')}
      </motion.button>

      <motion.div
        whileHover={{ y: -2 }}
        transition={spring.snappy}
        className="bg-white rounded-[20px] border border-[#EDE6DF] p-5 shadow-[0_10px_24px_rgba(26,26,26,0.05)]"
      >
        <div className="flex items-start justify-between mb-4">
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">
              {t('register.monthlySubscription')}
            </p>
            <div className="flex items-baseline gap-1">
              <span className={`text-4xl font-bold ${appliedCoupon ? 'line-through text-gray-300' : 'text-gray-900'}`}>
                $25
              </span>
              {appliedCoupon ? (
                <span className="text-emerald-600 font-bold text-lg ml-1">{t('register.free')}</span>
              ) : (
                <span className="text-gray-500 text-sm">{t('register.perMonth')}</span>
              )}
            </div>
            {!appliedCoupon && <p className="text-xs text-gray-400 mt-1">{t('register.cancelAnytime')}</p>}
          </div>
          <div className={`rounded-full p-2 ${appliedCoupon ? 'bg-emerald-500' : 'bg-[#2F5D50]'}`}>
            {appliedCoupon ? (
              <CheckCircle2 className="w-5 h-5 text-white" />
            ) : (
              <CreditCard className="w-5 h-5 text-white" />
            )}
          </div>
        </div>

        <ul className="space-y-2">
          {planFeatures.map((feature) => (
            <li key={feature} className="flex items-center gap-2 text-sm text-gray-700">
              <CheckCircle2 className="w-4 h-4 text-[#2F5D50] flex-shrink-0" />
              {feature}
            </li>
          ))}
        </ul>
      </motion.div>

      {appliedCoupon ? (
        <CouponApplied
          code={appliedCoupon}
          onClear={() => {
            setAppliedCoupon(null);
            if (!intent) loadIntent();
          }}
          onRegister={handleCouponRegister}
          registering={registering}
        />
      ) : (
        <>
          {loadingIntent && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex items-center justify-center gap-2 py-6 text-gray-500 text-sm"
            >
              <div className="w-4 h-4 border-2 border-gray-400 border-t-transparent rounded-full animate-spin" />
              {t('common.loading')}
            </motion.div>
          )}

          {intentError && (
            <div className="space-y-3">
              <div className="rounded-[16px] bg-red-50 border border-red-200 p-4 text-sm text-red-700">
                {intentError}
              </div>
              <motion.div whileTap={tap.button} transition={spring.snappy}>
                <Button
                  type="button"
                  onClick={loadIntent}
                  className="w-full h-12 bg-[#2F5D50] hover:bg-[#1F3D35] text-white font-bold rounded-[16px]"
                >
                  Try Again
                </Button>
              </motion.div>
            </div>
          )}

          {intent && stripePromise && (
            <Elements
              stripe={stripePromise}
              options={{
                clientSecret: intent.clientSecret,
                appearance: {
                  theme: 'stripe',
                  variables: {
                    colorPrimary: '#2F5D50',
                    borderRadius: '12px',
                    fontFamily: 'system-ui, sans-serif',
                  },
                },
              }}
            >
              <CardForm subscriptionId={intent.subscriptionId} onSuccess={onStripeSuccess} />
            </Elements>
          )}

          <CouponSection onCouponApplied={setAppliedCoupon} />

          <p className="text-center text-xs text-gray-400 leading-relaxed">
            {t('register.stripeDisclaimer')}
          </p>
        </>
      )}
    </motion.div>
  );
}

export function Register() {
  if (Capacitor.isNativePlatform()) {
    return <NativeRegisterScreen />;
  }

  return <WebRegister />;
}

function WebRegister() {
  const navigate = useNavigate();
  const { register } = useAuth();
  const { t } = useTranslation();
  const [step, setStep] = useState<1 | 2>(1);
  const [geoBlocked, setGeoBlocked] = useState(false);
  const [geoChecking, setGeoChecking] = useState(true);
  const [formData, setFormData] = useState<FormData>({
    email: '',
    password: '',
    confirmPassword: '',
    firstName: '',
    lastName: '',
    dietaryPreference: 'no_restrictions',
  });

  useEffect(() => {
    fetch('https://ipapi.co/country/')
      .then((r) => r.text())
      .then((country) => {
        const allowed = ['US', 'HN'];
        if (!allowed.includes(country.trim())) setGeoBlocked(true);
      })
      .catch(() => {})
      .finally(() => setGeoChecking(false));
  }, []);

  const handleChange = (patch: Partial<FormData>) =>
    setFormData((prev) => ({ ...prev, ...patch }));

  const handleStripeSuccess = async (stripeSubscriptionId: string) => {
    await register({
      email: formData.email,
      password: formData.password,
      firstName: formData.firstName || undefined,
      lastName: formData.lastName || undefined,
      stripeSubscriptionId,
      dietaryPreference: formData.dietaryPreference,
    });
    toast.success(t('register.success'));
    navigate('/onboarding');
  };

  const handleCouponSuccess = async (couponCode: string) => {
    await register({
      email: formData.email,
      password: formData.password,
      firstName: formData.firstName || undefined,
      lastName: formData.lastName || undefined,
      couponCode,
      dietaryPreference: formData.dietaryPreference,
    });
    toast.success(t('register.success'));
    navigate('/onboarding');
  };

  if (geoChecking) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="w-8 h-8 border-4 border-[#2F5D50] border-t-transparent rounded-full animate-spin"
        />
      </div>
    );
  }

  if (geoBlocked) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={spring.snappy}
        className="min-h-screen bg-white flex items-center justify-center px-6"
      >
        <div className="max-w-sm w-full text-center space-y-6">
          <div className="bg-[#2F5D50] rounded-full p-4 w-20 h-20 flex items-center justify-center mx-auto shadow-[0_12px_24px_rgba(47,93,80,0.20)]">
            <span className="text-4xl">🌎</span>
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900 mb-2">Not Available in Your Region</h1>
            <p className="text-gray-600 leading-relaxed">
              Nutra Vida is currently only available to users in the{' '}
              <strong>United States</strong> and <strong>Honduras</strong>. We're
              working on expanding to more countries — check back soon!
            </p>
          </div>
          <div className="bg-white rounded-[16px] border border-[#EDE6DF] p-4 text-sm text-gray-500 shadow-[0_8px_20px_rgba(26,26,26,0.05)]">
            If you believe this is an error, please contact us at{' '}
            <a href="mailto:support@getsparkd.life" className="text-[#2F5D50] font-semibold">
              support@getsparkd.life
            </a>
          </div>
          <Link to="/login" className="block text-[#2F5D50] font-semibold hover:underline text-sm">
            Already have an account? Sign in
          </Link>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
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
        <motion.div variants={staggerContainer} initial="hidden" animate="visible">
          <motion.div variants={fadeUp} className="mb-8 text-center">
            <div className="flex items-center justify-center gap-2 mb-4">
              <motion.img
                src={logo}
                alt="Nutra Vida"
                className="w-20 h-20 rounded-2xl shadow-[0_12px_28px_rgba(26,26,26,0.10)]"
                whileHover={{ y: -2, scale: 1.01 }}
                transition={spring.snappy}
              />
            </div>
            <h1 className="text-3xl font-bold mb-1">{t('common.appName')}</h1>
            <p className="text-gray-500">
              {step === 1 ? t('register.subtitle') : t('register.step2Title')}
            </p>
          </motion.div>

          <motion.div variants={fadeUp} className="mb-8">
            <div className="relative h-2 rounded-full bg-[#EDE6DF] overflow-hidden mb-3">
              <motion.div
                initial={{ width: '50%' }}
                animate={{ width: step === 2 ? '100%' : '50%' }}
                transition={{ duration: 0.4 }}
                className="absolute inset-y-0 left-0 bg-[#2F5D50] rounded-full"
              />
            </div>

            <div className="flex items-center gap-2">
              {([1, 2] as const).map((s) => (
                <div key={s} className="flex-1 flex items-center gap-2">
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 transition-colors ${
                      step >= s ? 'bg-[#2F5D50] text-white' : 'bg-[#EDE6DF] text-gray-400'
                    }`}
                  >
                    {s}
                  </div>
                  {s < 2 && (
                    <div
                      className={`flex-1 h-0.5 rounded-full transition-colors ${
                        step > s ? 'bg-[#2F5D50]' : 'bg-[#EDE6DF]'
                      }`}
                    />
                  )}
                </div>
              ))}
            </div>
          </motion.div>

          <AnimatePresence mode="wait">
            {step === 1 ? (
              <motion.div
                key="account-step"
                initial={{ opacity: 0, x: 40 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -40 }}
                transition={{ duration: 0.35 }}
              >
                <AccountStep formData={formData} onChange={handleChange} onNext={() => setStep(2)} />
              </motion.div>
            ) : (
              <PaymentStep
                email={formData.email}
                onBack={() => setStep(1)}
                onStripeSuccess={handleStripeSuccess}
                onCouponSuccess={handleCouponSuccess}
              />
            )}
          </AnimatePresence>

          {step === 1 && (
            <motion.div variants={fadeUp} className="mt-6 text-center">
              <p className="text-gray-600">
                {t('register.alreadyHaveAccount').split('?')[0]}?{' '}
                <Link to="/login" className="text-[#2F5D50] font-semibold hover:underline">
                  {t('login.signIn')}
                </Link>
              </p>
            </motion.div>
          )}
        </motion.div>
      </div>
    </motion.div>
  );
}
