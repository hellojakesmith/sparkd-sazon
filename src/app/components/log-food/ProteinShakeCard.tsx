import { motion } from 'motion/react';

interface ProteinShakeCardProps {
  shake: {
    name: string;
    timing: string;
    calories: number;
    protein: number;
    fiber?: number;
  };
  onOpen: () => void;
}

const SPRING = { type: 'spring', damping: 24, stiffness: 340 } as const;

export function ProteinShakeCard({ shake, onOpen }: ProteinShakeCardProps) {
  return (
    <motion.button
      type="button"
      onClick={onOpen}
      whileTap={{ scale: 0.985 }}
      transition={SPRING}
      className="w-full text-left bg-white border border-[#EDE6DF] rounded-[20px] p-4 shadow-[0_10px_24px_rgba(26,26,26,0.06)] relative overflow-hidden"
    >
      <div className="absolute inset-x-0 top-0 h-14 bg-[radial-gradient(circle_at_top_left,rgba(47,93,80,0.06),transparent_50%)] pointer-events-none" />
      <p className="relative text-sm font-semibold text-[#1A1A1A]">{shake.name}</p>
      <p className="relative text-xs text-[#6B7280]">
        {shake.timing} · {Math.round(shake.calories)} cal · {Math.round(shake.protein)}g protein{shake.fiber != null ? ` · ${Math.round(shake.fiber)}g fiber` : ''}
      </p>
    </motion.button>
  );
}
