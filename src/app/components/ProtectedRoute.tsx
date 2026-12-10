import { Navigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';

interface ProtectedRouteProps {
  children: React.ReactNode;
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[var(--sazon-surface)] flex items-center justify-center px-6">
        <motion.div
          initial={{ opacity: 0, y: 14, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: 'spring', damping: 24, stiffness: 320 }}
          className="text-center bg-white border border-[var(--sazon-border)] rounded-[24px] px-8 py-8 shadow-[0_14px_32px_rgba(26,26,26,0.07)] max-w-[320px] w-full"
        >
          <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-[var(--sazon-taupe-soft)] flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]">
            <div className="w-9 h-9 border-4 border-[var(--sazon-burgundy)] border-t-transparent rounded-full animate-spin" />
          </div>
          <p className="text-[16px] font-bold text-[var(--sazon-espresso)]">Loading your experience</p>
          <p className="text-sm text-gray-500 mt-1">Preparing your dashboard and saved progress</p>
        </motion.div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}