import { useState } from 'react';
import { LoggedMealGroupCard } from './LoggedMealGroupCard';
import { AnimatePresence, motion } from 'motion/react';
import { UtensilsCrossed, ChevronDown } from 'lucide-react';
import { EmptyState } from '../EmptyState';

interface LogFeedbackBubble {
  id: number;
  text: string;
}

interface TodaysLogSectionProps {
  todaysMealsByType: any[];
  totalCalories: number;
  selectedLogMealIds: string[];
  onSelectAll: () => void;
  onClearSelection: () => void;
  onCreateRecipe: () => void;
  removingMealId: string | null;
  updatingMealId: string | null;
  onToggleLoggedMealSelection: (mealId: string, checked: boolean) => void;
  onOpenMealView: (mealId: string) => void;
  onStartMealEdit: (mealId: string) => void;
  onRemoveMeal: (mealId: string) => void;
  logFeedbacks?: LogFeedbackBubble[];
}

const SPRING = { type: 'spring', damping: 24, stiffness: 320 } as const;

export function TodaysLogSection({
  todaysMealsByType,
  totalCalories,
  selectedLogMealIds,
  onSelectAll,
  onClearSelection,
  onCreateRecipe,
  removingMealId,
  updatingMealId,
  onToggleLoggedMealSelection,
  onOpenMealView,
  onStartMealEdit,
  onRemoveMeal,
  logFeedbacks = [],
}: TodaysLogSectionProps) {
  const hasSelection = selectedLogMealIds.length > 0;
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set());

  const toggleSection = (key: string) =>
    setExpandedSections((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });

  return (
    <div className="space-y-3">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={SPRING}
        className="flex items-center justify-between px-0.5"
      >
        <h2 className="text-[18px] font-black text-[#1A1A1A] tracking-tight">Today's Log</h2>
        <div className="flex items-center gap-1.5">
          <motion.span
            animate={hasSelection ? { scale: [1, 1.04, 1] } : { scale: 1 }}
            transition={{ duration: 0.28 }}
            className="text-[15px] font-black text-[#1A1A1A]"
          >
            {totalCalories}
          </motion.span>
          <span className="text-[11px] font-bold text-[#6B7280]">cal total</span>
        </div>
      </motion.div>

      <motion.div
        layout
        className={`bg-white rounded-[22px] border border-[#EDE6DF] px-4 py-3 space-y-3 transition-all ${
          hasSelection
            ? 'shadow-[0_12px_28px_rgba(47,93,80,0.16)]'
            : 'shadow-[0_10px_24px_rgba(26,26,26,0.06)]'
        }`}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <motion.button
              whileTap={{ scale: 0.96 }}
              transition={SPRING}
              onClick={onSelectAll}
              className="text-[11px] font-bold px-3 py-1.5 rounded-full text-[#2F5D50] bg-[#EDF4F2] shadow-[0_4px_12px_rgba(47,93,80,0.08)]"
            >
              Select All
            </motion.button>

            <motion.button
              whileTap={{ scale: 0.96 }}
              transition={SPRING}
              onClick={onClearSelection}
              className="text-[11px] font-bold px-3 py-1.5 rounded-full text-[#6B7280] bg-[#F5F5F5] shadow-[0_2px_8px_rgba(26,26,26,0.04)]"
            >
              Clear
            </motion.button>
          </div>

          <AnimatePresence mode="popLayout">
            {selectedLogMealIds.length > 0 && (
              <motion.span
                key="selected-count"
                initial={{ opacity: 0, scale: 0.88, y: 4 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.88, y: -4 }}
                transition={SPRING}
                className="text-[11px] font-bold text-[#2F5D50] bg-[#EDF4F2] rounded-full px-2.5 py-0.5"
              >
                {selectedLogMealIds.length} selected
              </motion.span>
            )}
          </AnimatePresence>
        </div>

        <motion.button
          whileTap={{ scale: hasSelection ? 0.985 : 1 }}
          transition={SPRING}
          onClick={onCreateRecipe}
          disabled={!hasSelection}
          className={`w-full h-12 text-[14px] font-black rounded-full text-white disabled:cursor-not-allowed transition-all ${
            hasSelection
              ? 'bg-[#2F5D50] opacity-100 shadow-[0_12px_28px_rgba(47,93,80,0.30)]'
              : 'bg-[#2F5D50] opacity-45 shadow-[0_4px_12px_rgba(47,93,80,0.10)]'
          }`}
        >
          Create Recipe from Logged Items
        </motion.button>
      </motion.div>

      <div className="relative h-0">
        <AnimatePresence>
          {logFeedbacks.map((feedback, index) => (
            <motion.div
              key={feedback.id}
              initial={{ opacity: 0, y: 8, scale: 0.95 }}
              animate={{ opacity: 1, y: -18 - index * 4, scale: 1 }}
              exit={{ opacity: 0, y: -40, scale: 0.94 }}
              transition={{ duration: 0.45, ease: 'easeOut' }}
              className="absolute right-2 rounded-full px-3 py-1 text-[11px] font-bold bg-white border border-[#EDE6DF] text-[#2F5D50] shadow-[0_10px_22px_rgba(26,26,26,0.12)]"
            >
              {feedback.text}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <div className="space-y-3">
        {todaysMealsByType.length === 0 ? (
          <EmptyState
            icon={UtensilsCrossed}
            title="Nothing logged yet"
            subtitle="Tap + to add your first meal"
          />
        ) : (
          todaysMealsByType.map((section, index) => (
            <motion.div
              key={section.value}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...SPRING, delay: index * 0.04 }}
              className="rounded-[20px] border border-[#EDE6DF] bg-white overflow-hidden shadow-[0_2px_8px_rgba(0,0,0,0.04)]"
            >
              {/* Always-visible header — tap to toggle */}
              <button
                type="button"
                onClick={() => toggleSection(section.value)}
                className="w-full flex items-center justify-between px-4 py-3 text-left"
              >
                <span className="text-[13px] font-bold text-[#1A1A1A] uppercase tracking-wide">
                  {section.label}
                </span>
                <div className="flex items-center gap-3">
                  {section.items.length > 0 ? (
                    <span className="text-[12px] font-semibold text-[#6B7280]">
                      {Math.round(section.totals.calories)} cal &middot; {Math.round(section.totals.protein)}p &middot; {Math.round(section.totals.carbs)}c &middot; {Math.round(section.totals.fat)}f &middot; {Math.round(section.totals.fiber)}fi
                    </span>
                  ) : (
                    <span className="text-[12px] text-[#ADADAD]">No items</span>
                  )}
                  <ChevronDown
                    className={`w-4 h-4 text-[#ADADAD] transition-transform ${
                      expandedSections.has(section.value) ? 'rotate-180' : ''
                    }`}
                  />
                </div>
              </button>

              {/* Expandable content */}
              <AnimatePresence>
                {expandedSections.has(section.value) && section.items.length > 0 && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden"
                  >
                    <LoggedMealGroupCard
                      label={section.label}
                      items={section.items}
                      totals={section.totals}
                      selectedLogMealIds={selectedLogMealIds}
                      removingMealId={removingMealId}
                      updatingMealId={updatingMealId}
                      onToggleLoggedMealSelection={onToggleLoggedMealSelection}
                      onOpenMealView={onOpenMealView}
                      onStartMealEdit={onStartMealEdit}
                      onRemoveMeal={onRemoveMeal}
                      bare
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          ))
        )}
      </div>
    </div>
  );
}
