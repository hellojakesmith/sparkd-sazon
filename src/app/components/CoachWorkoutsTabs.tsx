import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { spring } from '../lib/motion';

const SPRING = spring.snappy;

export function CoachWorkoutsTabs() {
  return (
    <div className="px-4 pt-4 pb-3 bg-white border-b border-[#EDE6DF]">
      <div className="relative p-1 rounded-full bg-[#F5F5F5] border border-[#EDE6DF] shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]">
        <motion.div
          layoutId="coach-tabs-active-pill"
          transition={SPRING}
          className="absolute inset-1 rounded-full bg-[#2F5D50] shadow-[0_8px_20px_rgba(47,93,80,0.28)]"
        />

        <Link to="/ai" className="relative z-10 block">
          <motion.div
            whileTap={{ scale: 0.97 }}
            transition={SPRING}
            className="text-center text-[14px] font-black py-2.5 rounded-full text-white transition-colors"
          >
            AI Coach
          </motion.div>
        </Link>
      </div>
    </div>
  );
}
