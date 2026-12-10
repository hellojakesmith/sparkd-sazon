import { ArrowLeft, ChefHat } from 'lucide-react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';

interface LogFoodHeaderProps {
  title: string;
  subtitle: string;
  userFirstName?: string;
  userLastName?: string;
  onBack: () => void;
  settingsHref: string;
}

const SPRING = { type: 'spring', damping: 24, stiffness: 340 } as const;

export function LogFoodHeader({
  title,
  subtitle,
  userFirstName,
  userLastName,
  onBack,
  settingsHref,
}: LogFoodHeaderProps) {
  const initials = userFirstName
    ? (userFirstName[0] + (userLastName?.[0] ?? '')).toUpperCase()
    : null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={SPRING}
      className="flex items-center gap-3"
    >
      <motion.button
        type="button"
        onClick={onBack}
        whileTap={{ scale: 0.92 }}
        transition={SPRING}
        className="w-10 h-10 rounded-full bg-white border border-[var(--sazon-border)] shadow-[0_8px_18px_rgba(26,26,26,0.06)] text-[var(--sazon-espresso)] flex items-center justify-center flex-shrink-0"
      >
        <ArrowLeft className="w-5 h-5" />
      </motion.button>

      <div className="flex-1 min-w-0">
        <motion.h1
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...SPRING, delay: 0.03 }}
          className="text-[26px] font-black text-[var(--sazon-espresso)] leading-tight tracking-tight"
        >
          {title}
        </motion.h1>
        <motion.p
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...SPRING, delay: 0.06 }}
          className="text-[var(--sazon-muted)] text-[12px] font-medium"
        >
          {subtitle}
        </motion.p>
      </div>

      <Link to={settingsHref} aria-label="Profile">
        <motion.div
          whileTap={{ scale: 0.92 }}
          transition={SPRING}
          className="flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center shadow-[0_10px_22px_rgb(var(--sazon-burgundy-rgb)/0.30)] relative overflow-hidden"
          style={{
            background: 'linear-gradient(135deg, var(--sazon-burgundy) 0%, #456E61 55%, var(--sazon-taupe) 100%)',
          }}
        >
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.18),transparent_48%)]" />
          {initials ? (
            <span className="relative z-10 text-white font-black text-[13px]">{initials}</span>
          ) : (
            <ChefHat className="relative z-10 w-4 h-4 text-white" />
          )}
        </motion.div>
      </Link>
    </motion.div>
  );
}