import { MacroTileGrid } from './MacroTileGrid';
import { LoggedMealRow } from './LoggedMealRow';
import { motion } from 'motion/react';

const SURFACE_CARD_CLASS =
  'bg-white rounded-[22px] border border-[var(--sazon-border)] shadow-[0_10px_24px_rgba(26,26,26,0.06)]';

const SPRING = { type: 'spring', damping: 24, stiffness: 320 } as const;

interface LoggedMealGroupCardProps {
  label: string;
  items: any[];
  totals: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber: number;
  };
  selectedLogMealIds: string[];
  removingMealId: string | null;
  updatingMealId: string | null;
  onToggleLoggedMealSelection: (mealId: string, checked: boolean) => void;
  onOpenMealView: (mealId: string) => void;
  onStartMealEdit: (mealId: string) => void;
  onRemoveMeal: (mealId: string) => void;
  /** When true, renders without outer container (border/shadow/rounded) — parent provides the wrapper. */
  bare?: boolean;
}

export function LoggedMealGroupCard({
  label,
  items,
  totals,
  selectedLogMealIds,
  removingMealId,
  updatingMealId,
  onToggleLoggedMealSelection,
  onOpenMealView,
  onStartMealEdit,
  onRemoveMeal,
  bare = false,
}: LoggedMealGroupCardProps) {
  const hasItems = items.length > 0;
  const macroTotal = totals.protein + totals.carbs + totals.fat + totals.fiber;
  const proteinRatio = macroTotal > 0 ? totals.protein / macroTotal : 0;
  const carbRatio = macroTotal > 0 ? totals.carbs / macroTotal : 0;

  const status = !hasItems
    ? { label: 'Nothing logged yet', hint: 'Start with a balanced protein + carb + fiber meal', tone: 'text-[var(--sazon-faint)]' }
    : proteinRatio >= 0.32 && carbRatio <= 0.5
      ? { label: 'Balanced meal', hint: 'Nice macro spread for this meal', tone: 'text-[var(--sazon-burgundy)]' }
      : proteinRatio < 0.22
        ? { label: 'Low protein', hint: 'Consider adding a lean protein source', tone: 'text-[var(--sazon-gold)]' }
        : carbRatio > 0.58
          ? { label: 'High carb', hint: 'Pair with protein or healthy fats', tone: 'text-[var(--sazon-gold)]' }
          : { label: 'On track', hint: 'Meal composition looks solid', tone: 'text-[var(--sazon-burgundy)]' };

  return (
    <motion.div
      initial={{ opacity: 0, y: 14, scale: 0.992 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={SPRING}
      whileTap={{ scale: 0.997 }}
      className={`${bare ? '' : SURFACE_CARD_CLASS} overflow-hidden transition-all ${
        hasItems
          ? 'opacity-100'
          : bare ? 'opacity-90' : 'opacity-90 bg-[var(--sazon-cream)] shadow-[0_6px_16px_rgba(26,26,26,0.04)]'
      }`}
    >
      <div className="relative px-4 pt-4 pb-3">
        <div className="absolute inset-x-0 top-0 h-14 bg-[radial-gradient(circle_at_top_left,rgb(var(--sazon-burgundy-rgb)/0.07),transparent_45%)] pointer-events-none" />
        <div className="relative flex items-start justify-between gap-3 mb-3">
          <p className="text-[10px] font-black uppercase tracking-widest text-[var(--sazon-muted)]">
            {label}
          </p>
          <div className="text-right">
            <p className={`text-[11px] font-bold ${status.tone}`}>{status.label}</p>
            <p className="text-[10px] text-[var(--sazon-faint)]">{status.hint}</p>
          </div>
        </div>

        <MacroTileGrid values={totals} />
      </div>

      <div className="divide-y divide-[var(--sazon-border)]">
        {!hasItems ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="px-4 py-5 flex flex-col items-center gap-1.5"
          >
            <p className="text-[13px] font-semibold text-[var(--sazon-faint)]">
              Nothing logged for {label.toLowerCase()} yet
            </p>
            <p className="text-[11px] text-[var(--sazon-faint)]">Search above to add foods</p>
          </motion.div>
        ) : (
          items.map((meal) => {
            const mealId = meal.id || meal._id;

            return (
              <LoggedMealRow
                key={mealId}
                meal={meal}
                isSelected={selectedLogMealIds.includes(mealId)}
                isRemoving={removingMealId === mealId}
                isUpdating={updatingMealId === mealId}
                onToggleSelected={(checked) => onToggleLoggedMealSelection(mealId, checked)}
                onView={() => onOpenMealView(mealId)}
                onEdit={() => onStartMealEdit(mealId)}
                onRemove={() => onRemoveMeal(mealId)}
              />
            );
          })
        )}
      </div>
    </motion.div>
  );
}
