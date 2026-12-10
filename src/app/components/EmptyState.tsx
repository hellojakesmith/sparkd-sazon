import type { LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { spring } from '../lib/motion';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  actionLabel?: string;
  actionTo?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon: Icon,
  title,
  subtitle,
  actionLabel,
  actionTo,
  onAction,
}: EmptyStateProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={spring.smooth}
      className="flex flex-col items-center justify-center py-16 px-6 text-center"
    >
      <div className="w-14 h-14 rounded-full bg-[var(--sazon-surface)] flex items-center justify-center mb-4">
        <Icon className="w-7 h-7 text-[var(--sazon-faint)]" strokeWidth={1.5} />
      </div>
      <p className="text-[16px] font-semibold text-[var(--sazon-muted)]">{title}</p>
      {subtitle && (
        <p className="text-[13px] text-[var(--sazon-faint)] mt-1 max-w-[240px]">{subtitle}</p>
      )}
      {actionLabel && (actionTo || onAction) && (
        actionTo ? (
          <Link
            to={actionTo}
            className="mt-5 h-11 px-6 rounded-full bg-[var(--sazon-burgundy)] text-white text-[14px] font-bold flex items-center justify-center shadow-[0_4px_14px_rgb(var(--sazon-burgundy-rgb)/0.25)] active:scale-[0.97] transition-transform"
          >
            {actionLabel}
          </Link>
        ) : (
          <button
            type="button"
            onClick={onAction}
            className="mt-5 h-11 px-6 rounded-full bg-[var(--sazon-burgundy)] text-white text-[14px] font-bold flex items-center justify-center shadow-[0_4px_14px_rgb(var(--sazon-burgundy-rgb)/0.25)] active:scale-[0.97] transition-transform"
          >
            {actionLabel}
          </button>
        )
      )}
    </motion.div>
  );
}
