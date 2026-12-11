import { useState } from 'react';
import { Loader2, Shuffle, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from './ui/button';
import { CARD, CoachAvatar } from './sazon';
import { sazonService, type DaySlot, type SazonToday } from '../services/sazonService';

/**
 * Plan My Day — the whole-day tap. A blank day suggests nothing by default
 * (post-actuals cards live on the empty slots); tapping this has Diana auto-select the meals
 * and apply them in the same call (no preview, no "Use this day" sheet),
 * and the server returns the full day to swap into state. Planning fills
 * only empty slots; Shuffle replaces only the meals Diana planned
 * (selection.source === 'plan') — manual choices and logged meals are
 * never touched. When there is nothing to plan or shuffle the card hides
 * itself and Today's own "day is all set" state stands. Keyed by date in
 * Today, so a note can never follow the client to another day.
 */

type PlanAction = 'plan' | 'shuffle';

function freshNonce(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function PlanMyDay({ date, slots, disabled = false, onApplied }: {
  date: string;
  slots: DaySlot[];
  /** Another day mutation (remove) is in flight. */
  disabled?: boolean;
  onApplied: (today: SazonToday) => void;
}) {
  const [busy, setBusy] = useState<PlanAction | null>(null);
  // The server's calm wording from the last apply (e.g. the AI planner was
  // unavailable and the fallback built the day), shown under the card.
  const [note, setNote] = useState<string | null>(null);
  const [photoFailed, setPhotoFailed] = useState(false);

  const emptyCount = slots.filter((s) => s.status === 'empty').length;
  const plannedCount = slots.filter((s) => s.selection?.source === 'plan').length;
  // All manual/logged and filled: the day is set, so no card and no dead button.
  if (emptyCount === 0 && plannedCount === 0) return null;
  // Target already used up (empty budgets floor at 0 server-side): planning
  // every open meal at minimum portions would only dress up going further
  // over as a plan. The slot cards still offer the lightest option, honestly.
  const emptyCalories = slots.filter((x) => x.status === 'empty')
    .reduce((sum, x) => sum + (x.budget?.calories ?? 0), 0);
  if (emptyCount > 0 && emptyCalories <= 0 && plannedCount === 0) return null;
  const hasKept = emptyCount < slots.length;

  const run = async (action: PlanAction) => {
    if (busy || disabled) return;
    setBusy(action);
    setNote(null);
    try {
      const result = await sazonService.planDay(date, action === 'shuffle'
        ? { shuffle: true, nonce: freshNonce() }
        : { shuffle: false });
      // The whole rebalanced day, applied server-side — no reload needed.
      onApplied(result.day);
      setNote(result.note ?? null);
      toast.success(action === 'shuffle'
        ? 'Diana shuffled her planned meals.'
        : result.day.slots.some((s) => s.status === 'empty')
          ? 'Your plan is in — anything already chosen stayed put.'
          : 'Your day is planned.');
    } catch (err) {
      // The server's wording, 429 included; the day on screen is untouched.
      toast.error(err instanceof Error ? err.message
        : action === 'shuffle' ? 'Could not shuffle your planned meals' : 'Could not plan your day');
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className={`${CARD} overflow-hidden`} aria-label="Plan My Day">
      <div className="flex">
        <div className="flex-1 min-w-0 p-5 pr-4">
          <p className="sazon-eyebrow text-[var(--sazon-gold-deep)]">With Diana</p>
          <h2 className="sazon-display text-[27px] leading-tight text-[var(--sazon-espresso)] mt-1">Plan My Day</h2>
          <p className="text-sm text-[var(--sazon-muted)] leading-relaxed mt-1">
            {emptyCount > 0 && plannedCount > 0
              ? 'Fill your empty meals, or shuffle the ones Diana planned. Your own choices stay put.'
              : emptyCount > 0
                ? hasKept
                  ? "One tap fills only your empty meals — what you've chosen stays put."
                  : "One tap and Diana picks a full day from her menu, portioned toward your targets."
                : "Diana's picks are in. Shuffle swaps only her planned meals — your own choices and logged meals stay put."}
          </p>
          <div className="flex flex-wrap gap-2 mt-4">
            {emptyCount > 0 && (
              <Button size="sm" className="h-11 px-4 font-extrabold" aria-busy={busy === 'plan'}
                disabled={disabled || busy !== null} onClick={() => void run('plan')}>
                {busy === 'plan'
                  ? <><Loader2 className="w-4 h-4 animate-spin" /> Diana is planning…</>
                  : <><Sparkles className="w-4 h-4" /> Plan My Day</>}
              </Button>
            )}
            {plannedCount > 0 && (
              <Button variant={emptyCount > 0 ? 'outline' : 'default'} size="sm"
                className="h-11 px-4 font-extrabold" aria-busy={busy === 'shuffle'}
                disabled={disabled || busy !== null} onClick={() => void run('shuffle')}>
                {busy === 'shuffle'
                  ? <><Loader2 className="w-4 h-4 animate-spin" /> Shuffling…</>
                  : <><Shuffle className="w-4 h-4" /> Shuffle planned</>}
              </Button>
            )}
          </div>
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
      </div>
      {note && (
        <p className="border-t border-[var(--sazon-border-soft)] bg-[#FAF3E3] px-5 py-3 text-[13px] text-[var(--sazon-cocoa)] leading-relaxed">
          {note}
        </p>
      )}
    </section>
  );
}
