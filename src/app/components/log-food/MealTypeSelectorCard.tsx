import { motion } from 'motion/react';
import { spring, tap } from '../../lib/motion';

type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';

interface MealTypeOption {
  value: MealType;
  label: string;
  emoji: string;
}

interface MealTypeSelectorCardProps {
  mealType: MealType;
  options: MealTypeOption[];
  onMealTypeChange: (value: MealType) => void;
}

export function MealTypeSelectorCard({
  mealType,
  options,
  onMealTypeChange,
}: MealTypeSelectorCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={spring.snappy}
      className="bg-white rounded-[22px] border border-[var(--sazon-border)] shadow-[0_10px_24px_rgba(26,26,26,0.06)] p-3"
    >
      <p className="text-[10px] font-black uppercase tracking-widest text-[var(--sazon-muted)] mb-3">
        Log to
      </p>

      <div className="grid grid-cols-4 gap-2">
        {options.map((option) => {
          const isActive = mealType === option.value;

          return (
            <motion.button
              key={option.value}
              type="button"
              onClick={() => onMealTypeChange(option.value)}
              whileTap={tap.button}
              transition={spring.snappy}
              className={`relative overflow-hidden flex flex-col items-center gap-1.5 py-2.5 px-1 rounded-[16px] border transition-all ${
                isActive
                  ? 'bg-[var(--sazon-burgundy)] border-[var(--sazon-burgundy)] text-white shadow-[0_10px_22px_rgb(var(--sazon-burgundy-rgb)/0.26)]'
                  : 'bg-white border-[var(--sazon-border)] text-[var(--sazon-muted)] shadow-[0_2px_8px_rgba(26,26,26,0.04)]'
              }`}
            >
              {isActive && (
                <motion.div
                  layoutId="meal-type-active-sheen"
                  className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.16),transparent_52%)]"
                  transition={spring.snappy}
                />
              )}

              <span className="relative z-10 text-[18px] leading-none" aria-hidden>
                {option.emoji}
              </span>
              <span
                className={`relative z-10 text-[10px] font-bold leading-none ${
                  isActive ? 'text-white' : 'text-[var(--sazon-muted)]'
                }`}
              >
                {option.label}
              </span>
            </motion.button>
          );
        })}
      </div>
    </motion.div>
  );
}