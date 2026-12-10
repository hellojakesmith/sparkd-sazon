import { ChefHat, Plus, ScanLine, Search, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import { spring, tap } from '../../lib/motion';

type Mode = 'search' | 'describe' | 'scan' | 'quick-add';

interface LogFoodModeTabsProps {
  mode: Mode;
  onSearchClick: () => void;
  onDescribeClick: () => void;
  onScanClick: () => void;
  onRecipesClick: () => void;
  onQuickAddClick: () => void;
  className?: string;
}

const TABS = [
  { key: 'search', icon: Search, label: 'Search' },
  { key: 'describe', icon: Sparkles, label: 'AI' },
  { key: 'scan', icon: ScanLine, label: 'Scan' },
  { key: 'recipes', icon: ChefHat, label: 'Menu' },
  { key: 'quick-add', icon: Plus, label: 'Quick Add' },
] as const;

export function LogFoodModeTabs({
  mode,
  onSearchClick,
  onDescribeClick,
  onScanClick,
  onRecipesClick,
  onQuickAddClick,
  className,
}: LogFoodModeTabsProps) {
  const handlers: Record<string, () => void> = {
    search: onSearchClick,
    describe: onDescribeClick,
    scan: onScanClick,
    recipes: onRecipesClick,
    'quick-add': onQuickAddClick,
  };

  return (
    <div
      className={`${className ?? ''} rounded-[22px] border border-[var(--sazon-border)] bg-white shadow-[0_10px_24px_rgba(26,26,26,0.06)] px-1.5 py-1.5`}
    >
      <div className="grid grid-cols-5 relative">
        {TABS.map(({ key, icon: Icon, label }) => {
          const active = key !== 'recipes' && mode === key;

          return (
            <motion.button
              key={key}
              type="button"
              onClick={handlers[key]}
              whileTap={tap.button}
              transition={spring.snappy}
              className="relative z-10 flex flex-col items-center justify-center gap-1.5 pt-3 pb-2.5 rounded-[18px]"
            >
              {active && (
                <motion.div
                  layoutId="log-food-mode-pill"
                  className="absolute inset-0 rounded-[18px] bg-[var(--sazon-taupe-soft)] shadow-[0_8px_20px_rgb(var(--sazon-burgundy-rgb)/0.10)]"
                  transition={spring.snappy}
                />
              )}

              <motion.div
                className="relative z-10"
                animate={
                  active
                    ? { scale: 1, color: '#6E1423', y: 0 }
                    : { scale: 1, color: '#9A8D7D', y: 0 }
                }
                transition={spring.snappy}
              >
                <Icon className="w-5 h-5" strokeWidth={active ? 2.5 : 1.9} />
              </motion.div>

              <span
                className={`relative z-10 text-[11px] leading-none font-bold transition-colors ${
                  active ? 'text-[var(--sazon-burgundy)]' : 'text-[var(--sazon-faint)]'
                }`}
              >
                {label}
              </span>

              {active && (
                <motion.span
                  layoutId="log-food-tab-indicator"
                  className="absolute bottom-0.5 left-1/2 -translate-x-1/2 h-[2.5px] w-8 rounded-full bg-[var(--sazon-burgundy)]"
                  transition={spring.snappy}
                />
              )}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
