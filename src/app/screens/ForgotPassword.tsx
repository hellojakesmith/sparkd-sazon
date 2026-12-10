import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowLeft, Mail, CheckCircle2, AlertCircle } from 'lucide-react';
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

export function ForgotPassword() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = email.trim();
    if (!trimmed) {
      setError('Please enter the email for your account.');
      return;
    }
    setSubmitting(true);
    try {
      await authService.forgotPassword(trimmed);
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Try again.');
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
            <h1 className="text-3xl font-bold mb-2">Reset your password</h1>
            <p className="text-gray-500 text-sm">
              {sent
                ? 'Check your inbox for a reset link.'
                : "Enter your email and we'll send you a reset link."}
            </p>
          </motion.div>

          {sent ? (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={spring.snappy}
              className="space-y-6"
            >
              <div className="rounded-[16px] border border-emerald-200 bg-emerald-50 p-4 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
                <div className="text-sm text-emerald-800 leading-relaxed">
                  If <strong>{email}</strong> is registered, a password reset
                  link is on its way. The link expires in 1 hour.
                </div>
              </div>
              <p className="text-sm text-gray-500 leading-relaxed text-center">
                Didn't get it? Check your spam folder, or{' '}
                <button
                  onClick={() => setSent(false)}
                  className="text-[var(--sazon-burgundy)] font-semibold underline"
                >
                  try a different email
                </button>
                .
              </p>
              <motion.div whileTap={tap.button} transition={spring.snappy}>
                <Button
                  onClick={() => navigate('/login')}
                  className="w-full h-14 bg-[var(--sazon-burgundy)] hover:bg-[var(--sazon-burgundy-deep)] text-white font-bold text-lg rounded-[20px] shadow-[0_12px_24px_rgb(var(--sazon-burgundy-rgb)/0.24)]"
                >
                  Back to Sign In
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
                <Label htmlFor="email" className="text-gray-700 mb-2 block">
                  Email
                </Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError(null);
                  }}
                  className="bg-white border-[var(--sazon-border)] text-gray-900 text-lg h-14 rounded-[16px] focus:border-[var(--sazon-burgundy)] focus:ring-2 focus:ring-[var(--sazon-burgundy)]/20 transition-all"
                  placeholder="you@example.com"
                  autoComplete="email"
                  required
                />
              </div>

              <motion.div whileHover={{ scale: 1.01 }} whileTap={tap.button} transition={spring.snappy}>
                <Button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-14 bg-[var(--sazon-burgundy)] hover:bg-[var(--sazon-burgundy-deep)] text-white font-bold text-lg rounded-[20px] disabled:opacity-50 shadow-[0_12px_24px_rgb(var(--sazon-burgundy-rgb)/0.24)] flex items-center justify-center gap-2"
                >
                  <Mail className="w-5 h-5" />
                  {submitting ? 'Sending…' : 'Send reset link'}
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
