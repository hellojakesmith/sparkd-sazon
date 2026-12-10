import { useState, useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { Eye, EyeOff, CheckCircle2, AlertCircle, ArrowLeft } from 'lucide-react';
import logo from '../../assets/sparkd-sazon-logo.png';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { authService } from '../services/authService';
import { spring, tap, staggerContainer as staggerContainerFactory } from '../lib/motion';

const staggerContainer = staggerContainerFactory(0.08);

const fadeUp = {
  hidden: { opacity: 0, y: 12 },
  visible: { opacity: 1, y: 0, transition: spring.snappy },
};

export function ResetPassword() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = useMemo(() => searchParams.get('token') ?? '', [searchParams]);

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!token) {
      setError('This reset link is missing its token. Request a new one.');
      return;
    }
    if (password.length < 6) {
      setError('Your new password must be at least 6 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await authService.resetPassword(token, password);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset your password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={spring.snappy}
      className="min-h-screen bg-[var(--sazon-cream)] text-gray-900 flex flex-col"
    >
      <div className="flex-1 max-w-sm md:max-w-[640px] mx-auto w-full px-6 py-8 flex flex-col justify-center">
        <motion.div variants={staggerContainer} initial="hidden" animate="visible">
          <motion.div variants={fadeUp} className="mb-10 text-center">
            <motion.img
              src={logo}
              alt="Spark'd Sazon"
              className="w-40 h-auto mx-auto mb-5"
            />
            <h1 className="text-3xl font-bold mb-2">
              {done ? 'Password updated' : 'Choose a new password'}
            </h1>
            <p className="text-gray-500 text-sm">
              {done
                ? 'You can sign in with your new password now.'
                : 'Pick something you can remember — at least 6 characters.'}
            </p>
          </motion.div>

          {done ? (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={spring.snappy}
              className="space-y-6"
            >
              <div className="rounded-[16px] border border-emerald-200 bg-emerald-50 p-4 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
                <div className="text-sm text-emerald-800 leading-relaxed">
                  Your password has been updated. For security, you've been
                  signed out of every device — please sign in again with your
                  new password.
                </div>
              </div>
              <motion.div whileTap={tap.button} transition={spring.snappy}>
                <Button
                  onClick={() => navigate('/login')}
                  className="w-full h-14 bg-[var(--sazon-burgundy)] hover:bg-[var(--sazon-burgundy-deep)] text-white font-bold text-lg rounded-[20px] shadow-[0_12px_24px_rgb(var(--sazon-burgundy-rgb)/0.24)]"
                >
                  Go to Sign In
                </Button>
              </motion.div>
            </motion.div>
          ) : (
            <motion.form onSubmit={handleSubmit} className="space-y-6">
              {error && (
                <motion.div
                  key={error}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={spring.snappy}
                  role="alert"
                  className="flex items-start gap-2 rounded-[14px] border border-red-200 bg-red-50 px-4 py-3"
                >
                  <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
                  <p className="text-sm text-red-700 leading-snug">{error}</p>
                </motion.div>
              )}

              <div>
                <Label htmlFor="new-password" className="text-gray-700 mb-2 block">
                  New password
                </Label>
                <div className="relative">
                  <Input
                    id="new-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    className="bg-white border-[var(--sazon-border)] text-gray-900 text-lg h-14 rounded-[16px] pr-12 focus:border-[var(--sazon-burgundy)] focus:ring-2 focus:ring-[var(--sazon-burgundy)]/20 transition-all"
                    placeholder="••••••••"
                    autoComplete="new-password"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              <div>
                <Label htmlFor="confirm-password" className="text-gray-700 mb-2 block">
                  Confirm new password
                </Label>
                <Input
                  id="confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  value={confirm}
                  onChange={(e) => {
                    setConfirm(e.target.value);
                    if (error) setError(null);
                  }}
                  className="bg-white border-[var(--sazon-border)] text-gray-900 text-lg h-14 rounded-[16px] focus:border-[var(--sazon-burgundy)] focus:ring-2 focus:ring-[var(--sazon-burgundy)]/20 transition-all"
                  placeholder="••••••••"
                  autoComplete="new-password"
                  required
                />
              </div>

              <motion.div whileHover={{ scale: 1.01 }} whileTap={tap.button} transition={spring.snappy}>
                <Button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-14 bg-[var(--sazon-burgundy)] hover:bg-[var(--sazon-burgundy-deep)] text-white font-bold text-lg rounded-[20px] disabled:opacity-50 shadow-[0_12px_24px_rgb(var(--sazon-burgundy-rgb)/0.24)]"
                >
                  {submitting ? 'Updating…' : 'Update password'}
                </Button>
              </motion.div>

              <div className="text-center">
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1 text-sm text-[var(--sazon-burgundy)] font-semibold hover:underline"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back to sign in
                </Link>
              </div>
            </motion.form>
          )}
        </motion.div>
      </div>
    </motion.div>
  );
}
