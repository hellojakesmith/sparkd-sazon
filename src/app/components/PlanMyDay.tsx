import { useState } from 'react';
import { Check, Loader2, Shuffle, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog';
import { CARD, CoachAvatar, MacroLine, MacroTiles, RecipePhoto } from './sazon';
import {
  sazonService,
  type DaySlot, type SazonDayPlan, type SazonDayPlanItem, type SazonDayPlanKeptMeal,
  type SazonPlanPick, type SazonToday,
} from '../services/sazonService';

/**
 * Plan My Day — Diana fills only the empty meals, portioned by the server.
 * The plan is a preview first: nothing is saved until "Use this day", and
 * meals the client already chose ride along marked Kept, never touched.
 * Shuffle sends the plan on screen plus the few before it, so the server
 * excludes those dishes and rotates through the menu — a fresh nonce
 * alone just re-rolled the same best fits. A failed shuffle (including
 * the server's 429) keeps the preview on screen and toasts the server's
 * own message. Keyed by date in Today, so changing days can never
 * surface another day's plan.
 */

type PlanAction = 'plan' | 'shuffle' | 'apply';

type PreviewRow =
  | { kind: 'planned'; item: SazonDayPlanItem }
  | { kind: 'kept'; kept: SazonDayPlanKeptMeal; photoUrl: string | null };

function freshNonce(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

const picksOf = (plan: SazonDayPlan): SazonPlanPick[] =>
  plan.items.map(({ slotId, recipeId }) => ({ slotId, recipeId }));

/** Planned and kept meals in the day's own slot order, not two separate lists. */
function previewRows(plan: SazonDayPlan, slots: DaySlot[]): PreviewRow[] {
  const planned = new Map(plan.items.map((item) => [item.slotId, item]));
  const kept = new Map(plan.kept.map((meal) => [meal.slotId, meal]));
  const rows: PreviewRow[] = [];
  for (const slot of slots) {
    const item = planned.get(slot.id);
    const meal = kept.get(slot.id);
    if (item) { rows.push({ kind: 'planned', item }); planned.delete(slot.id); }
    else if (meal) {
      rows.push({ kind: 'kept', kept: meal, photoUrl: slot.selection?.photoUrl ?? null });
      kept.delete(slot.id);
    }
  }
  // Anything the server sent that this day no longer lists still shows.
  planned.forEach((item) => rows.push({ kind: 'planned', item }));
  kept.forEach((meal) => rows.push({ kind: 'kept', kept: meal, photoUrl: null }));
  return rows;
}

export function PlanMyDay({ date, slots, disabled = false, onApplied }: {
  date: string;
  slots: DaySlot[];
  /** Another day mutation (quick add / remove) is in flight. */
  disabled?: boolean;
  onApplied: (today: SazonToday) => void;
}) {
  const [plan, setPlan] = useState<SazonDayPlan | null>(null);
  // Every preview seen this round, most recent first (current included),
  // capped at the six the server rotates against.
  const [seenPlans, setSeenPlans] = useState<SazonPlanPick[][]>([]);
  const [busy, setBusy] = useState<PlanAction | null>(null);
  const [photoFailed, setPhotoFailed] = useState(false);

  const emptyCount = slots.filter((s) => s.status === 'empty').length;
  if (emptyCount === 0) return null;
  const hasKept = emptyCount < slots.length;

  const requestPlan = async (action: 'plan' | 'shuffle') => {
    if (busy || disabled) return;
    setBusy(action);
    try {
      const current = action === 'shuffle' ? plan : null;
      const seen = current ? (seenPlans.length ? seenPlans : [picksOf(current)]) : [];
      const next = await sazonService.planDay(date, current ? {
        nonce: freshNonce(),
        previousPlan: picksOf(current),
        shuffleHistory: seen.slice(1),
      } : undefined);
      setSeenPlans([picksOf(next), ...seen].slice(0, 6));
      setPlan(next);
    } catch (err) {
      // The server's wording, 429 included; a shuffle that fails leaves
      // the preview already on screen exactly as it was.
      toast.error(err instanceof Error ? err.message : 'Could not plan your day');
    } finally {
      setBusy(null);
    }
  };

  const apply = async () => {
    if (!plan || busy) return;
    setBusy('apply');
    try {
      const today = await sazonService.applyPlan(
        plan.date,
        plan.items.map(({ slotId, recipeId }) => ({ slotId, recipeId })),
      );
      setPlan(null);
      onApplied(today);
      toast.success(today.slots.some((s) => s.status === 'empty')
        ? 'Your plan is in — anything already chosen stayed put.'
        : 'Your day is planned.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add that plan');
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <section className={`${CARD} overflow-hidden flex`} aria-label="Plan My Day">
        <div className="flex-1 min-w-0 p-5 pr-4">
          <p className="sazon-eyebrow text-[var(--sazon-gold-deep)]">With Diana</p>
          <h2 className="sazon-display text-[27px] leading-tight text-[var(--sazon-espresso)] mt-1">Plan My Day</h2>
          <p className="text-sm text-[var(--sazon-muted)] leading-relaxed mt-1">
            {hasKept
              ? "Fills only your empty meals — what you've chosen stays put."
              : "A full day from Diana's menu, portioned to your targets."}
          </p>
          <Button size="sm" className="h-11 px-5 mt-4 font-extrabold" aria-busy={busy === 'plan'}
            disabled={disabled || busy !== null} onClick={() => void requestPlan('plan')}>
            {busy === 'plan'
              ? <><Loader2 className="w-4 h-4 animate-spin" /> Diana is planning…</>
              : <><Sparkles className="w-4 h-4" /> Plan my day</>}
          </Button>
        </div>
        {/* Diana's real cookbook photo, full-bleed: the tall crop keeps her
            face and the plate, trimming only the kitchen at the sides. */}
        <div className="relative w-[118px] sm:w-[148px] shrink-0 bg-[#F3E6E9]">
          {photoFailed ? (
            <span className="absolute inset-0 grid place-items-center">
              <CoachAvatar className="w-16 h-16 text-[26px]" />
            </span>
          ) : (
            <img src="/diana-coach.webp" alt="Diana holding a plate from her cookbook" decoding="async"
              onError={() => setPhotoFailed(true)}
              className="absolute inset-0 w-full h-full object-cover object-[50%_18%]" />
          )}
        </div>
      </section>

      <Dialog open={plan !== null}
        onOpenChange={(open) => { if (!open && !busy) setPlan(null); }}>
        <DialogContent className="bg-white border-[var(--sazon-border)] text-[var(--sazon-espresso)] sm:max-w-[520px] sm:rounded-[28px]">
          {plan && (
            <div className="space-y-4">
              <div className="flex items-start gap-3 pr-8">
                <CoachAvatar className="w-12 h-12 text-[20px]" />
                <div className="min-w-0">
                  <p className="sazon-eyebrow text-[var(--sazon-gold-deep)]">Plan My Day</p>
                  <DialogTitle className="sazon-display text-[26px] leading-tight text-[var(--sazon-espresso)] mt-0.5">
                    Here's your day.
                  </DialogTitle>
                  <DialogDescription className="text-sm text-[var(--sazon-muted)] leading-relaxed mt-1">
                    {plan.kept.length > 0
                      ? 'Portioned around the meals you already chose. Nothing is saved until you use it.'
                      : 'Every meal portioned to your targets. Nothing is saved until you use it.'}
                  </DialogDescription>
                </div>
              </div>

              {plan.note && (
                <p className="rounded-[18px] bg-[#FAF3E3] px-4 py-3 text-[13px] text-[var(--sazon-cocoa)] leading-relaxed">
                  {plan.note}
                </p>
              )}

              <ul className="space-y-2.5">
                {previewRows(plan, slots).map((row) => {
                  const meal = row.kind === 'planned' ? row.item : row.kept;
                  return (
                    <li key={meal.slotId}
                      className={`flex items-center gap-3 rounded-[20px] border p-3 ${row.kind === 'kept'
                        ? 'border-[var(--sazon-border-soft)] bg-[var(--sazon-taupe-soft)]'
                        : 'border-[var(--sazon-border-soft)] bg-white'}`}>
                      <div className="w-16 h-16 rounded-[18px] overflow-hidden flex-shrink-0 border border-[var(--sazon-border-soft)]">
                        <RecipePhoto name={meal.name} className="w-full h-full"
                          photoUrl={row.kind === 'planned' ? row.item.photoUrl : row.photoUrl} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="sazon-eyebrow text-[var(--sazon-burgundy)]">{meal.slotLabel}</p>
                          {row.kind === 'kept' ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#EDF1E9] px-2 py-0.5 text-[11px] font-extrabold text-[#435437]">
                              <Check className="w-3 h-3" /> Kept
                            </span>
                          ) : row.item.why && (
                            <span className="text-[11.5px] font-semibold text-[var(--sazon-faint)] truncate">{row.item.why}</span>
                          )}
                        </div>
                        <p className="sazon-display text-[17px] leading-tight text-[var(--sazon-espresso)] mt-0.5">{meal.name}</p>
                        <p className="leading-snug mt-0.5"><MacroLine macros={meal.macros} /></p>
                      </div>
                    </li>
                  );
                })}
              </ul>

              <div>
                <div className="flex items-baseline justify-between gap-3 mb-2 px-0.5">
                  <h3 className="sazon-display text-[19px] text-[var(--sazon-espresso)]">Your full day</h3>
                  <span className="text-[12px] font-semibold text-[var(--sazon-muted)]">totals vs. your targets</span>
                </div>
                <MacroTiles macros={plan.totals} targets={plan.targets} />
              </div>

              <div className="space-y-2.5 pt-1">
                <Button variant="exotic" className="w-full font-extrabold" aria-busy={busy === 'apply'}
                  disabled={busy !== null} onClick={() => void apply()}>
                  {busy === 'apply'
                    ? <><Loader2 className="w-4 h-4 animate-spin" /> Setting your day…</>
                    : <><Check className="w-4 h-4" /> Use this day</>}
                </Button>
                <div className="flex gap-2.5">
                  <Button variant="outline" size="sm" className="flex-1 font-extrabold" aria-busy={busy === 'shuffle'}
                    disabled={busy !== null} onClick={() => void requestPlan('shuffle')}>
                    {busy === 'shuffle'
                      ? <><Loader2 className="w-4 h-4 animate-spin" /> Shuffling…</>
                      : <><Shuffle className="w-4 h-4" /> Shuffle</>}
                  </Button>
                  <Button variant="ghost" size="sm" className="flex-1 font-bold text-[var(--sazon-muted)]"
                    disabled={busy !== null} onClick={() => setPlan(null)}>
                    Dismiss
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
