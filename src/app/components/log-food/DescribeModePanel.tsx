import { type MutableRefObject, type RefObject } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Camera, CheckCheck, Loader2, Pencil, Upload, Sparkles, X } from 'lucide-react';
import type { ParsedMealItem } from '../../services/aiService';
import { spring, tap } from '../../lib/motion';

interface Totals {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

interface DescribeModePanelProps {
  chatMessages: Array<{ role: 'user' | 'assistant'; content: string; imagePreviews?: string[] }>;
  chatInput: string;
  aiThinking: boolean;
  logItems: ParsedMealItem[] | null;
  loggingAll: boolean;
  editingIdx: number | null;
  recording: boolean;
  canUseSpeechRecognition: boolean;
  totals: Totals;
  chatBottomRef: RefObject<HTMLDivElement | null>;
  perUnitRef: MutableRefObject<{ cal: number; pro: number; car: number; fat: number }[]>;
  onChatInputChange: (value: string) => void;
  onSend: (attachments?: File[]) => void;
  onToggleRecording: () => void;
  onStartOver: () => void;
  onLogAll: () => void;
  onSetEditingIdx: (value: number | null) => void;
  onUpdateLogItems: (updater: (items: ParsedMealItem[]) => ParsedMealItem[]) => void;
  onRemoveLogItem: (index: number) => void;
  onTakePhoto: () => void;
  onChooseExisting: () => void;
}

export function DescribeModePanel({
  aiThinking,
  logItems,
  loggingAll,
  editingIdx,
  totals,
  perUnitRef,
  onStartOver,
  onLogAll,
  onSetEditingIdx,
  onUpdateLogItems,
  onRemoveLogItem,
  onTakePhoto,
  onChooseExisting,
}: DescribeModePanelProps) {
  return (
    <motion.div
      key="describe"
      initial={{ opacity: 0, x: 12 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 12 }}
      transition={spring.smooth}
      className="space-y-4"
    >
      <motion.div
        layout
        className="bg-white rounded-[22px] border border-[var(--sazon-border)] overflow-hidden shadow-[0_12px_28px_rgba(0,0,0,0.06)]"
      >
        <div className="px-4 pt-4 pb-4 border-b border-[var(--sazon-border)] bg-[radial-gradient(circle_at_top_left,rgb(var(--sazon-burgundy-rgb)/0.08),transparent_42%),linear-gradient(180deg,var(--sazon-bone),rgba(245,245,245,0.55))]">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--sazon-taupe-soft)] px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.22em] text-[var(--sazon-burgundy)]">
            <Sparkles className="w-3 h-3" />
            Photo only
          </div>
          <div className="mt-3 flex items-start justify-between gap-3">
            <div>
              <h3 className="text-[18px] font-black text-[var(--sazon-espresso)] tracking-tight">
                Snap your meal.
              </h3>
              <p className="mt-1 text-[12px] leading-5 text-[var(--sazon-muted)]">
                Take a photo or choose one from your library. Sparkd will estimate the macros from the image.
              </p>
            </div>
            <div className="w-10 h-10 rounded-full bg-[var(--sazon-burgundy)] flex items-center justify-center flex-shrink-0 shadow-[0_10px_22px_rgb(var(--sazon-burgundy-rgb)/0.2)]">
              <Camera className="w-4 h-4 text-white" />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onTakePhoto}
              className="flex items-center justify-center gap-2 rounded-[14px] bg-[var(--sazon-burgundy)] px-3 py-3 text-[12px] font-bold text-white shadow-[0_10px_22px_rgb(var(--sazon-burgundy-rgb)/0.2)]"
            >
              <Camera className="w-4 h-4" />
              Take photo
            </button>
            <button
              type="button"
              onClick={onChooseExisting}
              className="flex items-center justify-center gap-2 rounded-[14px] bg-[var(--sazon-surface)] px-3 py-3 text-[12px] font-bold text-[var(--sazon-espresso)] border border-[var(--sazon-border)]"
            >
              <Upload className="w-4 h-4 text-[var(--sazon-burgundy)]" />
              Choose existing
            </button>
          </div>
        </div>

        <div className="px-4 py-4 space-y-3 bg-[radial-gradient(circle_at_top_left,rgb(var(--sazon-burgundy-rgb)/0.05),transparent_38%)]">
          {aiThinking && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={spring.snappy}
              className="flex items-start gap-2"
            >
              <div className="w-7 h-7 rounded-full bg-[var(--sazon-burgundy)]/15 flex items-center justify-center flex-shrink-0 mt-0.5">
                <Sparkles className="w-3.5 h-3.5 text-[var(--sazon-burgundy)]" />
              </div>
              <div className="bg-[var(--sazon-surface)] rounded-[16px] rounded-tl-[4px] px-3.5 py-3 shadow-[0_4px_12px_rgba(26,26,26,0.04)]">
                <Loader2 className="w-4 h-4 text-[var(--sazon-burgundy)] animate-spin" />
              </div>
            </motion.div>
          )}

          {!logItems && !aiThinking && (
            <div className="rounded-[18px] border border-[var(--sazon-border)] bg-[var(--sazon-cream)] px-4 py-5 text-center">
              <p className="text-sm font-semibold text-[var(--sazon-espresso)]">Photo logging is ready</p>
              <p className="mt-1 text-[12px] text-[var(--sazon-muted)]">
                Capture a meal and Sparkd will break down the calories and macros for you.
              </p>
            </div>
          )}
        </div>
      </motion.div>

      <AnimatePresence>
        {logItems && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={spring.smooth}
            className="space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--sazon-cocoa)] uppercase tracking-wide">
                {logItems.length} item{logItems.length > 1 ? 's' : ''} found
              </h3>
              <motion.button
                whileTap={tap.button}
                transition={spring.snappy}
                onClick={onStartOver}
                className="text-xs text-[var(--sazon-faint)] hover:text-[var(--sazon-muted)]"
              >
                Start over
              </motion.button>
            </div>

            {logItems.map((item, i) => {
              const isEditing = editingIdx === i;

              return (
                <motion.div
                  key={i}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ ...spring.smooth, delay: i * 0.04 }}
                  className={`bg-white rounded-[18px] border overflow-hidden shadow-[0_10px_20px_rgba(26,26,26,0.05)] transition-colors ${
                    isEditing ? 'border-[var(--sazon-burgundy)]/40 shadow-[0_12px_24px_rgb(var(--sazon-burgundy-rgb)/0.12)]' : 'border-[var(--sazon-border)]'
                  }`}
                >
                  {isEditing ? (
                    <div className="p-4 space-y-3">
                      <input
                        value={item.name}
                        onChange={(e) =>
                          onUpdateLogItems((items) =>
                            items.map((it, idx) => (idx === i ? { ...it, name: e.target.value } : it)),
                          )
                        }
                        className="w-full bg-[var(--sazon-surface)] border border-[var(--sazon-border)] rounded-[12px] px-3 py-2 text-sm font-semibold text-[var(--sazon-espresso)] focus:outline-none focus:ring-2 focus:ring-[var(--sazon-burgundy)]/30"
                        placeholder="Food name"
                      />

                      <div className="flex gap-2">
                        <input
                          type="number"
                          min={0}
                          value={item.quantity}
                          onChange={(e) => {
                            const newQty = parseFloat(e.target.value) || 0;
                            const pu = perUnitRef.current[i];
                            onUpdateLogItems((items) =>
                              items.map((it, idx) =>
                                idx !== i
                                  ? it
                                  : {
                                      ...it,
                                      quantity: newQty,
                                      calories: Math.round(pu.cal * newQty),
                                      protein: Math.round(pu.pro * newQty * 10) / 10,
                                      carbs: Math.round(pu.car * newQty * 10) / 10,
                                      fat: Math.round(pu.fat * newQty * 10) / 10,
                                    },
                              ),
                            );
                          }}
                          className="w-24 bg-[var(--sazon-surface)] border border-[var(--sazon-border)] rounded-[12px] px-3 py-2 text-sm text-[var(--sazon-espresso)] focus:outline-none focus:ring-2 focus:ring-[var(--sazon-burgundy)]/30"
                          placeholder="Qty"
                        />

                        <input
                          value={item.unit}
                          onChange={(e) =>
                            onUpdateLogItems((items) =>
                              items.map((it, idx) => (idx === i ? { ...it, unit: e.target.value } : it)),
                            )
                          }
                          className="w-16 bg-[var(--sazon-surface)] border border-[var(--sazon-border)] rounded-[12px] px-3 py-2 text-sm text-[var(--sazon-espresso)] focus:outline-none focus:ring-2 focus:ring-[var(--sazon-burgundy)]/30"
                          placeholder="unit"
                        />

                        <div className="flex-1 flex items-center justify-end">
                          <span className="text-sm font-bold text-[var(--sazon-espresso)]">{Math.round(item.calories)} cal</span>
                        </div>
                      </div>

                      <div className="flex gap-3 flex-wrap">
                        <span className="text-xs text-[var(--sazon-burgundy)] font-medium">P: {Math.round(item.protein)}g</span>
                        <span className="text-xs text-[var(--sazon-gold)] font-medium">C: {Math.round(item.carbs)}g</span>
                        <span className="text-xs text-[var(--sazon-tan)] font-medium">F: {Math.round(item.fat)}g</span>
                      </div>

                      <motion.button
                        whileTap={tap.card}
                        transition={spring.snappy}
                        onClick={() => onSetEditingIdx(null)}
                        className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-[12px] bg-[var(--sazon-burgundy)] text-white text-sm font-semibold shadow-[0_10px_22px_rgb(var(--sazon-burgundy-rgb)/0.24)]"
                      >
                        <CheckCheck className="w-3.5 h-3.5" /> Done
                      </motion.button>
                    </div>
                  ) : (
                    <div className="p-4">
                      <div className="flex items-start justify-between mb-1.5">
                        <div className="flex-1 min-w-0 pr-2">
                          <p className="text-[var(--sazon-espresso)] font-semibold text-sm truncate">{item.name}</p>
                          <p className="text-[var(--sazon-faint)] text-xs mt-0.5">
                            {item.quantity}
                            {item.unit}
                          </p>
                        </div>

                        <div className="flex items-center gap-1 flex-shrink-0">
                          <span className="text-sm font-bold text-[var(--sazon-espresso)]">{Math.round(item.calories)} cal</span>

                          <motion.button
                            whileTap={tap.icon}
                            transition={spring.snappy}
                            onClick={() => onSetEditingIdx(i)}
                            className="p-1.5 text-[var(--sazon-faint)] hover:text-[var(--sazon-burgundy)] transition-colors rounded-full hover:bg-[var(--sazon-burgundy)]/10"
                            title="Edit item"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </motion.button>

                          <motion.button
                            whileTap={tap.icon}
                            transition={spring.snappy}
                            onClick={() => onRemoveLogItem(i)}
                            className="p-1.5 text-gray-300 hover:text-red-500 transition-colors rounded-full hover:bg-red-50"
                            title="Remove item"
                          >
                            <X className="w-3.5 h-3.5" />
                          </motion.button>
                        </div>
                      </div>

                      <div className="flex gap-3 flex-wrap">
                        <span className="text-xs text-[var(--sazon-burgundy)] font-medium">P: {Math.round(item.protein)}g</span>
                        <span className="text-xs text-[var(--sazon-gold)] font-medium">C: {Math.round(item.carbs)}g</span>
                        <span className="text-xs text-[var(--sazon-tan)] font-medium">F: {Math.round(item.fat)}g</span>
                      </div>
                    </div>
                  )}
                </motion.div>
              );
            })}

            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={spring.smooth}
              className="bg-[var(--sazon-taupe-soft)] rounded-[18px] border border-[var(--sazon-burgundy)]/20 p-4 shadow-[0_8px_20px_rgb(var(--sazon-burgundy-rgb)/0.08)]"
            >
              <p className="text-[10px] font-black text-[var(--sazon-burgundy)]/70 uppercase tracking-widest mb-3">Total</p>

              <div className="grid grid-cols-4 gap-2 text-center">
                {[
                  { label: 'Cal', value: Math.round(totals.calories), color: 'text-[var(--sazon-espresso)]' },
                  { label: 'Prot', value: `${Math.round(totals.protein)}g`, color: 'text-[var(--sazon-burgundy)]' },
                  { label: 'Carbs', value: `${Math.round(totals.carbs)}g`, color: 'text-[var(--sazon-gold)]' },
                  { label: 'Fat', value: `${Math.round(totals.fat)}g`, color: 'text-[var(--sazon-tan)]' },
                ].map(({ label, value, color }, idx) => (
                  <motion.div
                    key={label}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ ...spring.smooth, delay: idx * 0.03 }}
                  >
                    <div className={`text-base font-bold ${color}`}>{value}</div>
                    <div className="text-xs text-[var(--sazon-muted)] mt-0.5">{label}</div>
                  </motion.div>
                ))}
              </div>
            </motion.div>

            <motion.button
              whileTap={tap.card}
              transition={spring.snappy}
              onClick={onLogAll}
              disabled={loggingAll || logItems.length === 0}
              className="w-full flex items-center justify-center gap-2 bg-[var(--sazon-burgundy)] disabled:opacity-50 text-white font-black text-[15px] py-4 rounded-[20px] transition-all shadow-[0_10px_24px_rgb(var(--sazon-burgundy-rgb)/0.28)]"
            >
              {loggingAll ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Logging…
                </>
              ) : (
                <>
                  <CheckCheck className="w-4 h-4" /> Log Items
                </>
              )}
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
