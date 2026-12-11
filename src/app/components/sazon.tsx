import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChefHat, Loader2, PenLine, Sparkles } from 'lucide-react';
import { Button } from './ui/button';
import { useAuth } from '../context/AuthContext';
import sparkdMark from '../../assets/sparkd-mark.png';
import sparkdSazonLogo from '../../assets/sparkd-sazon-logo.png';
import {
  localDateString,
  sazonPhotoUrl,
  type GuidanceTone,
  type Macros,
  type MenuTab,
  type SlotSelection,
  type SlotType,
  type SazonToday,
  type UnassignedMeal,
} from '../services/sazonService';

/** Shared Spark'd Sazon pieces — white, sleek, gold. */

/** Jake's real SPARK'D swoosh mark (derived from the supplied logo file, never redrawn). */
export function BrandMark({ className = 'h-9 w-auto' }: { className?: string }) {
  return <img src={sparkdMark} alt="Spark'd Sazon" className={`${className} object-contain flex-shrink-0`} />;
}

/** Full lockup: original black mark + SPARK'D wordmark, SAZON in gold serif capitals. */
export function BrandLockup({ className = 'w-32 h-auto' }: { className?: string }) {
  return <img src={sparkdSazonLogo} alt="Spark'd Sazon" className={`${className} object-contain`} />;
}

/**
 * Diana — her real cookbook photo (public/diana-coach.webp, holding a
 * plate), cropped toward her face. If it ever fails to load, a quiet
 * burgundy monogram, never a broken image or a stand-in face.
 */
export function CoachAvatar({ className = 'w-10 h-10 text-[18px]' }: { className?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span aria-label="Diana" role="img"
        className={`${className} sazon-display rounded-full grid place-items-center flex-shrink-0 border border-[var(--sazon-border)] bg-[#F3E6E9] text-[var(--sazon-burgundy)]`}>
        D
      </span>
    );
  }
  return (
    <img src="/diana-coach.webp" alt="Diana" decoding="async" onError={() => setFailed(true)}
      className={`${className} rounded-full object-cover object-[50%_12%] flex-shrink-0 border border-[var(--sazon-border)] bg-[#F3E6E9]`} />
  );
}

export const SLOT_PLURALS: Record<SlotType, string> = {
  breakfast: 'Breakfasts', lunch: 'Lunches', dinner: 'Dinners', snack: 'Snacks',
};

/** Server fit labels, in words a client would use. */
export function fitLabel(label: string): string {
  return ({ best: 'Fits beautifully', good: 'Fits well', fair: 'Close fit', poor: 'A stretch for this meal' } as Record<string, string>)[label] ?? label;
}

export const SLOT_LABELS: Record<SlotType, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snack',
};

export const MENU_TABS: Array<{ key: MenuTab; label: string }> = [
  { key: 'breakfasts', label: 'Breakfasts' },
  { key: 'lunch_dinners', label: 'Lunch / Dinners' },
  { key: 'snacks', label: 'Snacks' },
];

export function tabForSlotType(type: SlotType): MenuTab {
  if (type === 'breakfast') return 'breakfasts';
  if (type === 'snack') return 'snacks';
  return 'lunch_dinners';
}

/** Which slot types a recipe category can fill (lunch and dinner share a menu). */
export function slotTypesForCategory(category: SlotType): SlotType[] {
  if (category === 'lunch' || category === 'dinner') return ['lunch', 'dinner'];
  return [category];
}

export const r0 = (n: number) => Math.round(n ?? 0);
export const fmtAmount = (n: number) =>
  Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);

export function prettyDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: 'long', month: 'long', day: 'numeric',
  });
}

const MACRO_META: Array<{ key: keyof Macros; label: string; unit: string; color: string }> = [
  { key: 'calories', label: 'Calories', unit: '', color: 'var(--sazon-espresso)' },
  { key: 'protein', label: 'Protein', unit: 'g', color: 'var(--sazon-espresso)' },
  { key: 'carbs', label: 'Carbs', unit: 'g', color: 'var(--sazon-espresso)' },
  { key: 'fat', label: 'Fat', unit: 'g', color: 'var(--sazon-espresso)' },
];

/** Big, readable macro numbers. Negative remaining is stated plainly, never in red. */
export function MacroNumbers({ macros, size = 'md' }: { macros: Macros; size?: 'sm' | 'md' | 'lg' }) {
  const num = size === 'lg' ? 'text-[30px]' : size === 'sm' ? 'text-[16px]' : 'text-[21px]';
  return (
    <div className="grid grid-cols-4 gap-2">
      {MACRO_META.map(({ key, label, unit, color }) => (
        <div key={key} className="min-w-0">
          <p className={`${num} font-black leading-none tracking-tight`} style={{ color }}>
            {r0(macros[key])}
            {unit && <span className="text-[11px] font-bold text-[var(--sazon-faint)]"> {unit}</span>}
          </p>
          <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--sazon-faint)] mt-1">{label}</p>
        </div>
      ))}
    </div>
  );
}

export function MacroLine({ macros }: { macros: Macros }) {
  return (
    <span className="text-[12.5px] font-semibold text-[var(--sazon-muted)]">
      {r0(macros.calories)} cal · <span className="text-[var(--sazon-espresso)]">{r0(macros.protein)}g protein</span> ·{' '}
      <span className="text-[var(--sazon-espresso)]">{r0(macros.carbs)}g carbs</span> ·{' '}
      <span className="text-[var(--sazon-espresso)]">{r0(macros.fat)}g fat</span>
    </span>
  );
}

export function RecipePhoto({
  photoUrl, name, className = 'h-40 w-full',
}: { photoUrl: string | null; name: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  const src = sazonPhotoUrl(photoUrl);
  useEffect(() => { setFailed(false); }, [src]);
  // Warm bone-and-gold ground, never a blank white box: it is the skeleton
  // while the photo loads and the intentional placeholder when a recipe
  // has no photo (Tostones Rellenos, watermark withheld).
  const ground = {
    background: 'linear-gradient(135deg, var(--sazon-surface) 0%, #EFE7D8 55%, var(--sazon-surface) 100%)',
  };
  if (!src || failed) {
    return (
      <div className={`${className} flex flex-col items-center justify-center gap-1.5 overflow-hidden`} style={ground} aria-label={name}>
        <img src={sparkdMark} alt="" className="h-12 w-auto opacity-[0.22]" />
        <span className="text-[9px] font-extrabold uppercase tracking-[0.22em] text-[var(--sazon-muted)]">Spark'd Sazon</span>
      </div>
    );
  }
  return (
    <div className={`${className} relative overflow-hidden`} style={ground}>
      {/* Skeleton sits BEHIND the photo. Never gate the photo on onLoad /
          opacity: iOS Safari + lazy + cached images can miss that event
          and leave a loaded image invisible. */}
      <div className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
        <img src={sparkdMark} alt="" className="h-12 w-auto opacity-[0.18]" />
      </div>
      <img
        src={src}
        alt={name}
        loading="eager"
        decoding="async"
        onError={() => setFailed(true)}
        className="absolute inset-0 h-full w-full object-cover"
      />
    </div>
  );
}
export function BestFitBadge() {
  return (
    <span className="sazon-leopard-cta inline-flex items-center gap-1 rounded-full text-[11px] font-bold px-2.5 py-1">
      <Sparkles className="w-3 h-3" /> Best fit
    </span>
  );
}

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="bg-white rounded-[24px] border border-[var(--sazon-border)] p-10 text-center">
      <Loader2 className="w-7 h-7 mx-auto text-[var(--sazon-burgundy)] animate-spin" />
      <p className="text-sm text-[var(--sazon-muted)] mt-3">{label}</p>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="bg-white rounded-[24px] border border-[var(--sazon-border)] p-8 text-center space-y-4">
      <p className="text-[15px] font-semibold text-[var(--sazon-espresso)]">Something didn't load</p>
      <p className="text-sm text-[var(--sazon-muted)]">{message}</p>
      {onRetry && <Button onClick={onRetry} variant="outline">Try again</Button>}
    </div>
  );
}

export function EmptyCard({ title, body }: { title: string; body?: string }) {
  return (
    <div className="bg-white rounded-[24px] border border-[var(--sazon-border)] shadow-[0_10px_24px_rgba(17,17,16,0.05)] p-8 text-center">
      <ChefHat className="w-8 h-8 mx-auto text-[var(--sazon-espresso)]" />
      <p className="text-[15px] font-bold text-[var(--sazon-espresso)] mt-3">{title}</p>
      {body && <p className="text-sm text-[var(--sazon-muted)] mt-1 leading-relaxed">{body}</p>}
    </div>
  );
}

/** Calm confirmation after the day rebalances. */
export function AdjustedBanner({ onDismiss }: { onDismiss?: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-[20px] bg-[var(--sazon-taupe-soft)] border border-[var(--sazon-border)] px-4 py-3">
      <Sparkles className="w-5 h-5 text-[var(--sazon-burgundy)] flex-shrink-0" />
      <p className="flex-1 text-sm font-semibold text-[var(--sazon-burgundy-deep)]">
        We've adjusted the rest of your day.
      </p>
      {onDismiss && (
        <button onClick={onDismiss} className="text-xs font-bold text-[var(--sazon-burgundy)] px-2 py-1" aria-label="Dismiss">
          Got it
        </button>
      )}
    </div>
  );
}

export const CARD = 'bg-white rounded-[24px] border border-[var(--sazon-border)] shadow-[0_10px_24px_rgba(26,26,26,0.05)]';

/**
 * Guidance tones, shared by Today and the menu. Watch warms to taupe/gold
 * and over stays a calm blush — never red, never a warning colour.
 */
export const GUIDANCE_TONE: Record<GuidanceTone, string> = {
  calm: 'bg-white',
  watch: 'bg-[#FAF3E3]',
  over: 'bg-[#F7F0EC]',
  complete: 'bg-[#EEF1E9]',
};

/** Figma-style portion tiles: black grams, quiet sand, calories blush-tinted. */
export function MacroTiles({ macros, targets }: { macros: Macros; targets?: Macros | null }) {
  return (
    <div className="grid grid-cols-4 gap-2">
      {MACRO_META.map(({ key, label, unit }, i) => (
        <div key={key} className="min-w-0 rounded-[18px] px-2.5 py-3" style={{ background: i === 0 ? '#F3E6E9' : '#F5F4F1' }}>
          <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--sazon-muted)]">{label}</p>
          <p className="mt-1 text-[22px] leading-none font-extrabold tracking-tight tabular-nums text-[var(--sazon-espresso)]">
            {r0(macros[key]).toLocaleString()}{unit && <span className="text-[12px] font-bold">g</span>}
          </p>
          {targets && <p className="mt-1.5 text-[11px] text-[var(--sazon-muted)]">of {r0(targets[key])}{unit}</p>}
        </div>
      ))}
    </div>
  );
}

/**
 * What fills a slot, in words. A recipe (or a single logged food) is its
 * name; several off-menu foods logged into one slot list every food with
 * its calories — never a "+2 more" the client has to go hunting for. The
 * slot's total MacroLine stays the caller's, right underneath.
 */
export function SelectionName({ selection }: { selection: SlotSelection }) {
  const items = selection.items ?? [];
  if (items.length <= 1) {
    return (
      <p className="text-[14px] font-semibold text-[var(--sazon-cocoa)] leading-snug mt-0.5">
        {items[0]?.name ?? selection.name}
      </p>
    );
  }
  return (
    <ul className="mt-0.5 space-y-0.5">
      {items.map((item) => (
        <li key={item.mealId} className="flex items-baseline gap-2 text-[14px] leading-snug">
          <span className="flex-1 min-w-0 font-semibold text-[var(--sazon-cocoa)]">{item.name}</span>
          <span className="shrink-0 text-[12.5px] font-semibold tabular-nums text-[var(--sazon-muted)]">
            {r0(item.macros.calories)} cal
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Food logged outside every slot. Its macros already come off the day, so
 * it is always shown by name here (Today and My Day) — a deduction the
 * client cannot see reads as the app losing their food. Editing lives in
 * the Log, where the foods themselves are.
 */
export function AlsoLoggedToday({ meals, date, from = 'today' }: { meals: UnassignedMeal[]; date: string; from?: string }) {
  if (meals.length === 0) return null;
  return (
    <section className={`${CARD} p-4`} aria-label="Also logged">
      <div className="flex items-center gap-3">
        <h2 className="flex-1 text-[17px] font-extrabold tracking-tight text-[var(--sazon-espresso)]">
          {date === localDateString() ? 'Also logged today' : 'Also logged'}
        </h2>
        <Link to={`/log?date=${date}&from=${from}`}
          className="inline-flex shrink-0 items-center gap-1.5 text-[13px] font-bold text-[var(--sazon-burgundy)]">
          <PenLine className="w-3.5 h-3.5" /> Edit in Log
        </Link>
      </div>
      <p className="text-[13px] text-[var(--sazon-muted)] mt-0.5">
        Off menu and outside your meals — already counted in your day.
      </p>
      <ul className="mt-2 divide-y divide-[var(--sazon-border-soft)]">
        {meals.map((meal) => (
          <li key={meal.mealId} className="py-2.5 first:pt-1.5 last:pb-0">
            <div className="flex items-center gap-2">
              <p className="flex-1 min-w-0 text-[14px] font-semibold text-[var(--sazon-cocoa)] leading-snug">{meal.name}</p>
              <span className="shrink-0 rounded-full bg-[#F5F4F1] px-2.5 py-1 text-[11px] font-bold text-[var(--sazon-muted)]">
                {SLOT_LABELS[meal.type] ?? meal.type}
              </span>
            </div>
            <p className="mt-0.5"><MacroLine macros={meal.macros} /></p>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ── Adjustment reveal ────────────────────────────────────────────────────────
// The server engine does all the math; the client only remembers the day it
// saw before an action (choose / swap / log / remove) and diffs budgets on
// arrival, so "543 → 471 kcal" is real engine output on both sides.
const ADJ_KEY = 'sazon-day-before';
export interface AdjustmentRow {
  slotId: string; label: string; type: SlotType; before: number | null;
  macros: Macros; status: string; recipeId?: string | null; name?: string | null;
}

export function rememberDayBefore(today: SazonToday | null, changedSlotId?: string | null) {
  if (!today) return;
  try {
    sessionStorage.setItem(ADJ_KEY, JSON.stringify({
      date: today.date, changedSlotId: changedSlotId ?? null,
      slots: today.slots.map((s) => ({ id: s.id, kcal: s.budget?.calories ?? s.selection?.macros.calories ?? null })),
    }));
  } catch { /* private mode: banner just shows without numbers */ }
}

export function takeAdjustment(today: SazonToday): AdjustmentRow[] {
  let before: { date: string; changedSlotId?: string | null; slots: Array<{ id: string; kcal: number | null }> } | null = null;
  try {
    before = JSON.parse(sessionStorage.getItem(ADJ_KEY) || 'null');
    sessionStorage.removeItem(ADJ_KEY);
  } catch { before = null; }
  if (!before || before.date !== today.date) return [];
  const prior = new Map(before.slots.map((s) => [s.id, s.kcal]));
  return today.slots
    .filter((s) => s.id !== before!.changedSlotId && s.status !== 'logged' && (s.budget || s.selection))
    .map((s) => ({
      slotId: s.id, label: s.label, type: s.type, before: prior.get(s.id) ?? null,
      macros: (s.budget ?? s.selection!.macros) as Macros, status: s.status,
      recipeId: s.selection?.recipeId ?? null, name: s.selection?.name ?? null,
    }));
}

export function AdjustedReveal({ rows, date, onDismiss }: {
  rows: AdjustmentRow[]; date: string; onDismiss: () => void;
}) {
  // Budgets only for empty slots — no suggested recipe by default; a recipe
  // name appears solely for a meal the client already has selected.
  return (
    <section className={`${CARD} overflow-hidden`} aria-label="Updated meal budgets">
      <div className="flex items-start gap-3 bg-[#EEF1E9] px-5 py-4">
        <Sparkles className="w-5 h-5 mt-1 text-[var(--sazon-burgundy)] flex-shrink-0" />
        <div className="flex-1">
          <h2 className="sazon-display text-[22px] leading-tight text-[var(--sazon-espresso)]">We've adjusted the rest of your day.</h2>
          <p className="text-[13px] text-[var(--sazon-muted)] mt-0.5">Here are your updated budgets and the portions they allow.</p>
        </div>
        <button onClick={onDismiss} className="text-xs font-bold text-[var(--sazon-muted)] px-2 py-1" aria-label="Dismiss">Got it</button>
      </div>
      {rows.length > 0 && (
        <ul className="divide-y divide-[var(--sazon-border-soft)] px-5">
          {rows.map((r) => {
            const preview = r.status === 'recipe' && r.recipeId
              ? { id: r.recipeId, name: r.name || 'Your recipe' }
              : undefined;
            return (
              <li key={r.slotId} className="py-2.5 flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-[15px] font-extrabold text-[var(--sazon-espresso)]">
                    {r.label}
                    {r.before != null && r0(r.before) !== r0(r.macros.calories) && (
                      <span className="ml-2 text-[13px] font-semibold text-[var(--sazon-muted)] tabular-nums">{r0(r.before)} → {r0(r.macros.calories)} kcal</span>
                    )}
                  </p>
                  <p className="text-[13px]"><MacroLine macros={r.macros} /> <span className="text-[var(--sazon-faint)]">{r.status === 'recipe' ? 'portion' : 'budget'}</span></p>
                </div>
                {preview && (
                  <Link to={`/menu/${encodeURIComponent(preview.id)}?slotId=${encodeURIComponent(r.slotId)}&date=${date}`}
                    className="text-[13px] font-bold text-[var(--sazon-burgundy)] text-right max-w-[40%] leading-snug">
                    {preview.name}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
/** Header avatar → Profile/settings (not a bottom tab). */
export function ProfileAvatar() {
  const { user } = useAuth();
  const initial = (user?.firstName || user?.email || '?').trim().charAt(0).toUpperCase();
  return (
    <Link to="/profile" aria-label="Profile and settings"
      className="w-10 h-10 shrink-0 rounded-full bg-[var(--sazon-espresso)] text-white grid place-items-center text-[15px] font-extrabold">
      {initial}
    </Link>
  );
}
