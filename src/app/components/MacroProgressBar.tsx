import { motion } from 'motion/react';

interface MacroProgressBarProps {
  label: string;
  current: number;
  target: number;
  color: string;
  unit?: string;
}

export function MacroProgressBar({
  label,
  current,
  target,
  color,
  unit = 'g',
}: MacroProgressBarProps) {
  const percentage = Math.min((current / target) * 100, 100);
  const remaining = Math.max(target - current, 0);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-gray-700 uppercase tracking-wide">
          {label}
        </span>
        <div className="flex items-baseline gap-1">
          <span className="text-lg font-bold text-gray-900">{Math.round(current)}</span>
          <span className="text-sm text-gray-500">/ {target}{unit}</span>
        </div>
      </div>
      <div className="h-3 bg-gray-100 rounded-full overflow-hidden">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${percentage}%` }}
          transition={{ duration: 0.8, ease: 'easeOut' }}
          className="h-full rounded-full"
          style={{ backgroundColor: color }}
        />
      </div>
      <div className="text-xs text-gray-500">
        {remaining > 0 ? `${Math.round(remaining)}${unit} remaining` : 'Goal reached! 🎉'}
      </div>
    </div>
  );
}