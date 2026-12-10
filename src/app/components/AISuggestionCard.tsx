import { Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import { spring, tap, useMotionPreferences } from '../lib/motion';

interface AISuggestionCardProps {
  suggestion: string;
  onClick?: () => void;
}

export function AISuggestionCard({ suggestion, onClick }: AISuggestionCardProps) {
  const { reduceMotion, initial, whileTap, spring: springPref } = useMotionPreferences();

  return (
    <motion.button
      onClick={onClick}
      initial={initial({ opacity: 0, y: 10, scale: 0.985 })}
      animate={reduceMotion ? undefined : { opacity: 1, y: 0, scale: 1 }}
      whileTap={whileTap(tap.card)}
      transition={springPref(spring.snappy)}
      className="w-full bg-white rounded-[22px] p-4 border border-[#EDE6DF] shadow-[0_10px_24px_rgba(26,26,26,0.06)] text-left transition-colors relative overflow-hidden"
    >
      <div className="absolute inset-x-0 top-0 h-16 bg-[radial-gradient(circle_at_top_left,rgba(47,93,80,0.06),transparent_48%)] pointer-events-none" />

      <div className="relative flex items-start gap-3">
        <motion.div
          animate={
            reduceMotion ? undefined : { scale: [1, 1.03, 1] }
          }
          transition={
            reduceMotion ? undefined : { duration: 2.2, repeat: Infinity, ease: 'easeInOut' }
          }
          className="w-9 h-9 rounded-full bg-[#EDF4F2] flex items-center justify-center flex-shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]"
        >
          <Sparkles className="w-4 h-4 text-[#2F5D50]" />
        </motion.div>

        <p className="text-[14px] text-[#1A1A1A] leading-relaxed font-medium flex-1">
          {suggestion}
        </p>
      </div>
    </motion.button>
  );
}