import { motion } from 'motion/react';
import { MacroTileGrid } from './MacroTileGrid';

const SURFACE_CARD_CLASS =
  'bg-white rounded-[22px] border border-[var(--sazon-border)] shadow-[0_12px_26px_rgba(26,26,26,0.06)] p-4';

type RemainingMacrosCardProps = {
  remaining: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber: number;
  };
  targets?: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber: number;
  };
  emphasizeMacroKey?: 'calories' | 'protein' | 'carbs' | 'fat' | 'fiber' | null;
};

const SPRING = { type: 'spring', damping: 24, stiffness: 320 } as const;

export function RemainingMacrosCard({
  remaining,
  targets,
  emphasizeMacroKey,
}: RemainingMacrosCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={SPRING}
      className={`${SURFACE_CARD_CLASS} relative overflow-hidden`}
    >
      <div className="absolute inset-x-0 top-0 h-16 bg-[radial-gradient(circle_at_top_left,rgb(var(--sazon-burgundy-rgb)/0.06),transparent_45%)] pointer-events-none" />
      <p className="relative text-[10px] font-black text-[var(--sazon-muted)] uppercase tracking-widest mb-3">
        Remaining today
      </p>
      <MacroTileGrid values={remaining} targets={targets} emphasizeMacroKey={emphasizeMacroKey} />
    </motion.div>
  );
}
