import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, AlertCircle } from 'lucide-react';
import { motion } from 'motion/react';
import logo from '../../assets/sparkd-sazon-logo.png';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/button';
import { CoachAvatar } from '../components/sazon';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { spring, tap, fadeUp as fadeUpFactory, staggerContainer as staggerContainerFactory } from '../lib/motion';

const staggerContainer = staggerContainerFactory(0.08);

const fadeUp = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: spring.snappy,
  },
};

export function Login() {
  const navigate = useNavigate();
  const { login, isLoading } = useAuth();
  const { t } = useTranslation();
  const [showPassword, setShowPassword] = useState(false);
  const [formData, setFormData] = useState({
    email: '',
    password: '',
  });
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [loginError, setLoginError] = useState<string | null>(null);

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
      toast.success(t('login.welcomeBack'));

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

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={spring.snappy}
      className="min-h-screen bg-[var(--sazon-cream)] text-gray-900 flex flex-col"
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
                alt="Spark'd Sazon"
                className="w-48 h-auto"
                whileHover={{ y: -2, scale: 1.01 }}
                transition={spring.snappy}
              />
            </motion.div>
            <motion.h1 variants={fadeUp} className="sr-only">Spark'd Sazon</motion.h1>
            <motion.p variants={fadeUp} className="text-gray-500">
              {t('login.subtitle')}
            </motion.p>
            <motion.div variants={fadeUp} className="mt-5 flex items-center justify-center gap-2.5">
              <CoachAvatar className="w-9 h-9 text-[16px]" />
              <p className="text-sm font-semibold text-[var(--sazon-cocoa)]">Diana's recipes, portioned for your day.</p>
            </motion.div>
          </motion.div>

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
                  className={`bg-white border-[var(--sazon-border)] text-gray-900 text-lg h-14 rounded-[16px] focus:border-[var(--sazon-burgundy)] focus:ring-2 focus:ring-[var(--sazon-burgundy)]/20 transition-all${errors.email ? ' border-red-400 ring-red-400/20' : ''}`}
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
                    className={`bg-white border-[var(--sazon-border)] text-gray-900 text-lg h-14 rounded-[16px] pr-12 focus:border-[var(--sazon-burgundy)] focus:ring-2 focus:ring-[var(--sazon-burgundy)]/20 transition-all${errors.password ? ' border-red-400 ring-red-400/20' : ''}`}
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
                  className="text-sm text-[var(--sazon-burgundy)] font-semibold hover:underline"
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
                  className="w-full h-14 bg-[var(--sazon-burgundy)] hover:bg-[var(--sazon-burgundy-deep)] text-white font-bold text-lg rounded-[20px] disabled:opacity-50 shadow-[0_12px_24px_rgb(var(--sazon-burgundy-rgb)/0.24)]"
                >
                  {isLoading ? t('login.signingIn') : t('login.signIn')}
                </Button>
              </motion.div>
            </motion.div>
          </motion.form>

          <motion.div variants={fadeUp} className="mt-8 text-center">
            <p className="text-gray-600">
              {t('login.noAccount').split('?')[0]}?{' '}
              <Link to="/register" className="text-[var(--sazon-burgundy)] font-semibold hover:underline">
                {t('login.noAccount').split('? ')[1] ?? 'Create one'}
              </Link>
            </p>
          </motion.div>
        </motion.div>
      </div>

    </motion.div>
  );
}