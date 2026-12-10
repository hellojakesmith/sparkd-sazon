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
      <div className="w-14 h-14 rounded-full bg-[#F5F5F5] flex items-center justify-center mb-4">
        <Icon className="w-7 h-7 text-[#ADADAD]" strokeWidth={1.5} />
      </div>
      <p className="text-[16px] font-semibold text-[#6B7280]">{title}</p>
      {subtitle && (
        <p className="text-[13px] text-[#ADADAD] mt-1 max-w-[240px]">{subtitle}</p>
      )}
      {actionLabel && (actionTo || onAction) && (
        actionTo ? (
          <Link
            to={actionTo}
            className="mt-5 h-11 px-6 rounded-full bg-[#2F5D50] text-white text-[14px] font-bold flex items-center justify-center shadow-[0_4px_14px_rgba(47,93,80,0.25)] active:scale-[0.97] transition-transform"
          >
            {actionLabel}
          </Link>
        ) : (
          <button
            type="button"
            onClick={onAction}
            className="mt-5 h-11 px-6 rounded-full bg-[#2F5D50] text-white text-[14px] font-bold flex items-center justify-center shadow-[0_4px_14px_rgba(47,93,80,0.25)] active:scale-[0.97] transition-transform"
          >
            {actionLabel}
          </button>
        )
      )}
    </motion.div>
  );
}
