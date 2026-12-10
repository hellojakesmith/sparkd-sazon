import { FoodItem } from '../types';
import { motion } from 'motion/react';

interface FoodListItemProps {
  food: FoodItem;
  onClick?: () => void;
}

const SPRING = { type: 'spring', damping: 24, stiffness: 340 } as const;

export function FoodListItem({ food, onClick }: FoodListItemProps) {
  return (
    <motion.button
      onClick={onClick}
      whileTap={{ scale: 0.985 }}
      transition={SPRING}
      className="w-full bg-white rounded-[20px] p-4 transition-all text-left border border-[var(--sazon-border)] shadow-[0_10px_22px_rgba(0,0,0,0.06)] relative overflow-hidden"
    >
      <div className="absolute inset-x-0 top-0 h-16 bg-[radial-gradient(circle_at_top_left,rgb(var(--sazon-burgundy-rgb)/0.05),transparent_45%)] pointer-events-none" />

      <div className="relative flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <h3 className="font-bold text-[var(--sazon-espresso)] text-[14px] leading-snug mb-0.5 truncate">
            {food.name}
          </h3>

          {food.brand && (
            <p className="text-[11px] text-[var(--sazon-muted)] mb-1.5 font-medium">
              {food.brand}
            </p>
          )}

          <div className="flex items-center gap-2 text-[12px] text-[var(--sazon-muted)]">
            <span>
              {food.servingSize}
              {food.servingUnit}
            </span>
            <span className="w-1 h-1 rounded-full bg-[#D1C9C0]" />
            <span className="font-semibold text-[var(--sazon-espresso)]">{food.calories} cal</span>
          </div>
        </div>

        <div className="flex flex-col gap-1.5 flex-shrink-0">
          <div className="flex items-center gap-1.5 bg-[var(--sazon-taupe-soft)] rounded-full px-2.5 py-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.55)]">
            <span className="text-[10px] font-black text-[var(--sazon-burgundy)]">{food.protein}g</span>
            <span className="text-[9px] text-[var(--sazon-burgundy)]/70 font-semibold">P</span>
          </div>

          <div className="flex items-center gap-1.5 bg-[var(--sazon-blush)] rounded-full px-2.5 py-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.55)]">
            <span className="text-[10px] font-black text-[var(--sazon-gold)]">{food.carbs}g</span>
            <span className="text-[9px] text-[var(--sazon-gold)]/70 font-semibold">C</span>
          </div>

          <div className="flex items-center gap-1.5 bg-[#F4F6EC] rounded-full px-2.5 py-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.55)]">
            <span className="text-[10px] font-black text-[var(--sazon-tan)]">{food.fat}g</span>
            <span className="text-[9px] text-[var(--sazon-tan)]/70 font-semibold">F</span>
          </div>

          <div className="flex items-center gap-1.5 bg-[var(--sazon-blush)] rounded-full px-2.5 py-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.55)]">
            <span className="text-[10px] font-black text-[var(--sazon-gold-deep)]">{food.fiber ?? 0}g</span>
            <span className="text-[9px] text-[var(--sazon-gold-deep)]/70 font-semibold">Fi</span>
          </div>
        </div>
      </div>
    </motion.button>
  );
}
