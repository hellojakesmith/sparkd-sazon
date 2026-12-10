import { useState } from 'react';
import { Eye, Loader2, Pencil, Trash2 } from 'lucide-react';
import { Meal } from '../../types';
import { motion } from 'motion/react';
import { ConfirmDialog } from '../../components/ui/confirm-dialog';

interface LoggedMealRowProps {
  meal: Meal;
  isSelected: boolean;
  isRemoving: boolean;
  isUpdating: boolean;
  onToggleSelected: (checked: boolean) => void;
  onView: () => void;
  onEdit: () => void;
  onRemove: () => void;
}

const SPRING = { type: 'spring', damping: 24, stiffness: 340 } as const;

export function LoggedMealRow({
  meal,
  isSelected,
  isRemoving,
  isUpdating,
  onToggleSelected,
  onView,
  onEdit,
  onRemove,
}: LoggedMealRowProps) {
  const [confirmRemove, setConfirmRemove] = useState(false);

  const mealServingSize = meal.foodItem.servingSize > 0 ? meal.foodItem.servingSize : 1;
  const mealMultiplier = meal.quantity / mealServingSize;
  const mealCalories = Math.round(meal.foodItem.calories * mealMultiplier);
  const mealProtein = Math.round(meal.foodItem.protein * mealMultiplier);
  const mealCarbs = Math.round(meal.foodItem.carbs * mealMultiplier);
  const mealFat = Math.round(meal.foodItem.fat * mealMultiplier);
  const quantityLabel = `${meal.quantity}${meal.foodItem.servingUnit}`;

  return (
    <motion.div
      layout
      animate={{
        backgroundColor: isSelected ? 'rgba(237,244,242,0.75)' : 'rgba(255,255,255,1)',
      }}
      transition={SPRING}
      className="px-4 py-3.5 flex items-start gap-3"
    >
      <motion.input
        whileTap={{ scale: 0.92 }}
        transition={SPRING}
        type="checkbox"
        checked={isSelected}
        onChange={(e) => onToggleSelected(e.target.checked)}
        className="w-4 h-4 mt-1 rounded-[4px] border-[var(--sazon-border)] text-[var(--sazon-burgundy)] focus:ring-[var(--sazon-burgundy)]/30 flex-shrink-0 accent-[var(--sazon-burgundy)]"
      />

      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-bold text-[var(--sazon-espresso)] leading-tight line-clamp-1">
              {meal.foodItem.name}
            </p>
            {meal.foodItem.brand && (
              <p className="text-[11px] text-[var(--sazon-muted)] mt-0.5 font-medium truncate">
                {meal.foodItem.brand}
              </p>
            )}
          </div>

          <motion.div
            animate={isSelected ? { scale: [1, 1.05, 1] } : { scale: 1 }}
            transition={{ duration: 0.28 }}
            className="flex-shrink-0 text-right"
          >
            <p className="text-[17px] font-black text-[var(--sazon-espresso)] leading-none">{mealCalories}</p>
            <p className="text-[9px] uppercase tracking-widest text-[var(--sazon-muted)] mt-0.5 font-bold">cal</p>
          </motion.div>
        </div>

        <div className="flex items-center gap-1.5 mt-2 flex-wrap">
          <span className="text-[11px] font-semibold text-[var(--sazon-muted)] bg-[#F0EDE9] rounded-full px-2.5 py-0.5">
            {quantityLabel}
          </span>

          <span className="flex items-center gap-1 bg-[var(--sazon-taupe-soft)] rounded-full px-2.5 py-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]">
            <span className="text-[11px] font-black text-[var(--sazon-burgundy)]">{mealProtein}g</span>
            <span className="text-[9px] font-bold text-[var(--sazon-burgundy)]/60">P</span>
          </span>

          <span className="flex items-center gap-1 bg-[var(--sazon-blush)] rounded-full px-2.5 py-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]">
            <span className="text-[11px] font-black text-[var(--sazon-gold)]">{mealCarbs}g</span>
            <span className="text-[9px] font-bold text-[var(--sazon-gold)]/60">C</span>
          </span>

          <span className="flex items-center gap-1 bg-[var(--sazon-taupe-soft)] rounded-full px-2.5 py-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]">
            <span className="text-[11px] font-black text-[var(--sazon-tan)]">{mealFat}g</span>
            <span className="text-[9px] font-bold text-[var(--sazon-tan)]/60">F</span>
          </span>
        </div>

        <div className="flex items-center gap-1 mt-2.5">
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            transition={SPRING}
            onClick={onView}
            disabled={isRemoving || isUpdating}
            className="flex items-center gap-1 h-7 px-2.5 rounded-full bg-[var(--sazon-surface)] text-[var(--sazon-muted)] text-[11px] font-semibold disabled:opacity-40 shadow-[0_2px_6px_rgba(26,26,26,0.04)]"
            title="View"
          >
            <Eye className="w-3 h-3" />
            <span>View</span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            transition={SPRING}
            onClick={onEdit}
            disabled={isRemoving || isUpdating}
            className="flex items-center gap-1 h-7 px-2.5 rounded-full bg-[var(--sazon-surface)] text-[var(--sazon-muted)] text-[11px] font-semibold disabled:opacity-40 shadow-[0_2px_6px_rgba(26,26,26,0.04)]"
            title="Edit"
          >
            {isUpdating ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Pencil className="w-3 h-3" />
            )}
            <span>Edit</span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            transition={SPRING}
            onClick={() => setConfirmRemove(true)}
            disabled={isRemoving || isUpdating}
            className="flex items-center gap-1 h-7 px-2.5 rounded-full bg-[var(--sazon-blush)] text-[var(--sazon-gold)] text-[11px] font-semibold disabled:opacity-40 shadow-[0_2px_6px_rgb(var(--sazon-gold-rgb)/0.08)]"
            title="Remove"
          >
            {isRemoving ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Trash2 className="w-3 h-3" />
            )}
            <span>Remove</span>
          </motion.button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmRemove}
        onConfirm={() => { setConfirmRemove(false); onRemove(); }}
        onCancel={() => setConfirmRemove(false)}
        title="Remove this meal?"
        description="It will be removed from today's log."
        confirmLabel="Remove"
        variant="danger"
      />
    </motion.div>
  );
}