import { FoodItem } from '../data/mockData';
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
      className="w-full bg-white rounded-[20px] p-4 transition-all text-left border border-[#EDE6DF] shadow-[0_10px_22px_rgba(0,0,0,0.06)] relative overflow-hidden"
    >
      <div className="absolute inset-x-0 top-0 h-16 bg-[radial-gradient(circle_at_top_left,rgba(47,93,80,0.05),transparent_45%)] pointer-events-none" />

      <div className="relative flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <h3 className="font-bold text-[#1A1A1A] text-[14px] leading-snug mb-0.5 truncate">
            {food.name}
          </h3>

          {food.brand && (
            <p className="text-[11px] text-[#6B7280] mb-1.5 font-medium">
              {food.brand}
            </p>
          )}

          <div className="flex items-center gap-2 text-[12px] text-[#6B7280]">
            <span>
              {food.servingSize}
              {food.servingUnit}
            </span>
            <span className="w-1 h-1 rounded-full bg-[#D1C9C0]" />
            <span className="font-semibold text-[#1A1A1A]">{food.calories} cal</span>
          </div>
        </div>

        <div className="flex flex-col gap-1.5 flex-shrink-0">
          <div className="flex items-center gap-1.5 bg-[#EDF4F2] rounded-full px-2.5 py-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.55)]">
            <span className="text-[10px] font-black text-[#2F5D50]">{food.protein}g</span>
            <span className="text-[9px] text-[#2F5D50]/70 font-semibold">P</span>
          </div>

          <div className="flex items-center gap-1.5 bg-[#FDF1EC] rounded-full px-2.5 py-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.55)]">
            <span className="text-[10px] font-black text-[#B06A4E]">{food.carbs}g</span>
            <span className="text-[9px] text-[#B06A4E]/70 font-semibold">C</span>
          </div>

          <div className="flex items-center gap-1.5 bg-[#F4F6EC] rounded-full px-2.5 py-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.55)]">
            <span className="text-[10px] font-black text-[#8A9A5B]">{food.fat}g</span>
            <span className="text-[9px] text-[#8A9A5B]/70 font-semibold">F</span>
          </div>

          <div className="flex items-center gap-1.5 bg-[#F3EDE1] rounded-full px-2.5 py-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.55)]">
            <span className="text-[10px] font-black text-[#8A6B3F]">{food.fiber ?? 0}g</span>
            <span className="text-[9px] text-[#8A6B3F]/70 font-semibold">Fi</span>
          </div>
        </div>
      </div>
    </motion.button>
  );
}
