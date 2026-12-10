import { motion } from 'motion/react';

interface PlannedMealCardProps {
  section: {
    key: string;
    label: string;
    emoji: string;
    mealType: string;
    meal: {
      name: string;
      nutrition: {
        calories: number;
        protein: number;
        carbs: number;
        fat: number;
        fiber: number;
      };
    };
    accent: string;
  };
  onOpen: () => void;
}

const SPRING = { type: 'spring', damping: 24, stiffness: 340 } as const;

export function PlannedMealCard({ section, onOpen }: PlannedMealCardProps) {
  return (
    <motion.button
      type="button"
      onClick={onOpen}
      whileTap={{ scale: 0.985 }}
      transition={SPRING}
      className="w-full text-left bg-white border border-[#EDE6DF] rounded-[22px] overflow-hidden shadow-[0_12px_26px_rgba(26,26,26,0.06)] relative"
    >
      <div
        className="h-1.5 w-full opacity-90"
        style={{ backgroundColor: section.accent || '#2F5D50' }}
      />

      <div className="absolute inset-x-0 top-0 h-20 bg-[radial-gradient(circle_at_top_left,rgba(47,93,80,0.06),transparent_45%)] pointer-events-none" />

      <div className="p-4 relative">
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-[10px] font-black uppercase tracking-widest text-[#6B7280]">
            {section.emoji} {section.label}
          </span>
          <span className="text-[12px] font-black text-[#1A1A1A]">
            {Math.round(section.meal.nutrition.calories)}{' '}
            <span className="text-[10px] font-bold text-[#6B7280]">cal</span>
          </span>
        </div>

        <p className="text-[15px] font-bold text-[#1A1A1A] leading-snug mb-2.5">
          {section.meal.name}
        </p>

        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="flex items-center gap-1 bg-[#EDF4F2] rounded-full px-2.5 py-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]">
            <span className="text-[11px] font-black text-[#2F5D50]">
              {Math.round(section.meal.nutrition.protein)}g
            </span>
            <span className="text-[9px] font-bold text-[#2F5D50]/60">P</span>
          </span>

          <span className="flex items-center gap-1 bg-[#FDF1EC] rounded-full px-2.5 py-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]">
            <span className="text-[11px] font-black text-[#B06A4E]">
              {Math.round(section.meal.nutrition.carbs)}g
            </span>
            <span className="text-[9px] font-bold text-[#B06A4E]/60">C</span>
          </span>

          <span className="flex items-center gap-1 bg-[#EEF4E8] rounded-full px-2.5 py-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]">
            <span className="text-[11px] font-black text-[#8A9A5B]">
              {Math.round(section.meal.nutrition.fat)}g
            </span>
            <span className="text-[9px] font-bold text-[#8A9A5B]/60">F</span>
          </span>

          <span className="flex items-center gap-1 bg-[#F3EDE1] rounded-full px-2.5 py-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]">
            <span className="text-[11px] font-black text-[#8A6B3F]">
              {Math.round(section.meal.nutrition.fiber)}g
            </span>
            <span className="text-[9px] font-bold text-[#8A6B3F]/60">Fi</span>
          </span>
        </div>
      </div>
    </motion.button>
  );
}
