import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Apple, ArrowRight, Check, ChevronLeft, ChevronRight, Moon, PenLine, Plus, RefreshCw,
  Soup, Sparkles, Sun, X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/button';
import { PlanMyDay } from '../components/PlanMyDay';
import {
  AdjustedReveal, BrandLockup, CARD, CoachAvatar, EmptyCard, ErrorState, GUIDANCE_TONE, LoadingState,
  MacroLine, ProfileAvatar, RecipePhoto, prettyDate, r0, rememberDayBefore, tabForSlotType,
  takeAdjustment, type AdjustmentRow,
} from '../components/sazon';
import {
  addDays, localDateString, sazonService, sazonPhotoUrl,
  type DaySlot, type Macros, type SazonGuidance, type SazonToday, type SlotType, type SuggestedRecipe,
} from '../services/sazonService';

const SLOT_ICONS: Record<SlotType, { icon: typeof Sun; tone: string }> = {
  breakfast: { icon: Sun, tone: 'bg-[#F3E6E9] text-[var(--sazon-burgundy)]' },
  lunch: { icon: Soup, tone: 'bg-[#ECE7E0] text-[#6A5643]' },
  dinner: { icon: Moon, tone: 'bg-[#EAE5E8] text-[#625160]' },
  snack: { icon: Apple, tone: 'bg-[#E7E9E0] text-[#505B46]' },
};

function unassignedMacros(today: SazonToday): Macros | null {
  const u = today.unassigned;
  if (!u) return null;
  const m = 'macros' in u ? u.macros : u;
  return m && (m.calories || m.protein || m.carbs || m.fat) ? m : null;
}

function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

/** Daily balance (Figma blend): big black kcal, slim gold rings showing GRAMS left. */
function DailyBalance({ today, allChosen }: { today: SazonToday; allChosen: boolean }) {
  const navigate = useNavigate();
  const macros: Array<{ label: string; value: number; target: number }> = [
    { label: 'Protein', value: today.remaining.protein, target: today.targets.protein },
    { label: 'Carbs', value: today.remaining.carbs, target: today.targets.carbs },
    { label: 'Fat', value: today.remaining.fat, target: today.targets.fat },
  ];
  return (
    <section className={`${CARD} p-5`} aria-label="Remaining today">
      <div className="flex items-center justify-between gap-2">
        <h2 className="sazon-eyebrow flex items-center gap-1.5 text-[var(--sazon-gold-deep)]">
          <Sparkles className="w-4 h-4" /> {allChosen ? 'Where your day landed' : 'Remaining today'}
        </h2>
        <button onClick={() => navigate('/onboarding?edit=1')}
          className="inline-flex items-center gap-1.5 rounded-xl px-2 py-1 text-[13px] font-bold text-[var(--sazon-muted)]">
          <PenLine className="w-3.5 h-3.5" /> Edit targets
        </button>
      </div>
      <div className="text-center mt-2">
        <p className="text-[48px] font-extrabold tracking-[-0.05em] leading-none tabular-nums text-[var(--sazon-espresso)]">
          {r0(today.remaining.calories).toLocaleString()}
        </p>
        <p className="text-sm font-bold text-[var(--sazon-espresso)] mt-1.5">calories remaining</p>
        <p className="text-[13px] text-[var(--sazon-muted)]">of {r0(today.targets.calories).toLocaleString()} kcal target</p>
      </div>
      <div className="grid grid-cols-3 divide-x divide-[var(--sazon-border-soft)] mt-4">
        {macros.map(({ label, value, target }) => {
          const ratio = target > 0 ? Math.max(0, Math.min(100, (value / target) * 100)) : 0;
          return (
            <div key={label} className="min-w-0 text-center px-1">
              <div className="relative mx-auto w-[62px] h-[62px] grid place-items-center">
                <svg aria-hidden="true" className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 96 96">
                  <circle cx="48" cy="48" r="44" fill="none" stroke="#ECE8E0" strokeWidth="4" />
                  {ratio > 0 && (
                    <circle cx="48" cy="48" r="44" pathLength="100"
                      strokeDasharray={`${ratio} ${100 - ratio}`} strokeLinecap="round"
                      fill="none" stroke="#A78642" strokeWidth="4" />
                  )}
                </svg>
                <span className="relative text-[20px] leading-none font-extrabold tracking-tight tabular-nums text-[var(--sazon-espresso)]">
                  {r0(value)}<span className="text-[12px] font-bold">g</span>
                </span>
              </div>
              <p className="text-sm font-bold text-[var(--sazon-espresso)] mt-1.5">{label}</p>
              <p className="text-[12px] text-[var(--sazon-muted)]">of {r0(target)}g</p>
            </div>
          );
        })}
      </div>
      {/* Guidance below says this properly when the server sent it. */}
      {!today.guidance && today.remaining.calories < 0 && (
        <p className="text-sm text-[var(--sazon-muted)] mt-3">
          A little over your target — no problem. Anything you still choose will be portioned gently around it.
        </p>
      )}
    </section>
  );
}

/**
 * Warnings only — the server sends guidance when the day is at risk (or as
 * the complete-day summary), never on a blank or on-track day. Headline,
 * detail and notes; the recipes themselves sit in each meal's quick add.
 */
function GuidanceBox({ guidance }: { guidance: SazonGuidance }) {
  const tone = GUIDANCE_TONE[guidance.tone] ?? GUIDANCE_TONE.calm;
  const complete = guidance.state === 'complete';
  return (
    <section className={`${CARD} overflow-hidden`} aria-label={complete ? 'Your day' : 'For the rest of your day'}>
      <div className={`${tone} px-5 py-5`}>
        <div className="flex items-start gap-3">
          <CoachAvatar className="w-11 h-11 text-[20px]" />
          <div className="min-w-0">
            <p className="sazon-eyebrow text-[var(--sazon-gold-deep)]">{complete ? 'Your day' : 'For the rest of your day'}</p>
            <h2 className="sazon-display text-[24px] leading-tight text-[var(--sazon-espresso)] mt-1">{guidance.headline}</h2>
            {guidance.detail && (
              <p className="text-sm text-[var(--sazon-muted)] leading-relaxed mt-1">{guidance.detail}</p>
            )}
          </div>
        </div>
        {guidance.notes.length > 0 && (
          <ul className="mt-4 space-y-1.5">
            {guidance.notes.map((note) => (
              <li key={note} className="flex gap-2.5 text-[13px] text-[var(--sazon-cocoa)] leading-snug">
                <span className="mt-[7px] w-1.5 h-1.5 rounded-full bg-[var(--sazon-gold)] flex-shrink-0" aria-hidden="true" />
                <span>{note}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

/**
 * Diana's suggestion for one empty meal: one recipe, already portioned for
 * this slot, one tap to add. Photo and name open the full recipe; browsing
 * the whole menu stays right underneath.
 */
function QuickAddRow({ suggestion, date, busy, disabled, onAdd }: {
  suggestion: SuggestedRecipe; date: string; busy: boolean; disabled: boolean;
  onAdd: (s: SuggestedRecipe) => void;
}) {
  const href = `/menu/${encodeURIComponent(suggestion.recipeId)}?slotId=${encodeURIComponent(suggestion.slotId)}&date=${date}`;
  return (
    <div className="rounded-[18px] border border-[var(--sazon-border-soft)] bg-[var(--sazon-taupe-soft)] p-3">
      <div className="flex items-center gap-2">
        <CoachAvatar className="w-6 h-6 text-[12px]" />
        <p className="sazon-eyebrow text-[var(--sazon-burgundy)]">Diana's suggestion</p>
      </div>
      <div className="flex items-center gap-3 mt-2.5">
        <Link to={href} aria-label={suggestion.name}
          className="w-[60px] h-[60px] rounded-[16px] overflow-hidden flex-shrink-0 border border-[var(--sazon-border-soft)]">
          <RecipePhoto photoUrl={suggestion.photoUrl} name={suggestion.name} className="w-full h-full" />
        </Link>
        <div className="flex-1 min-w-0">
          <Link to={href} className="sazon-display text-[17px] leading-tight text-[var(--sazon-espresso)]">
            {suggestion.name}
          </Link>
          {suggestion.why && (
            <p className="text-[12.5px] text-[var(--sazon-muted)] leading-snug mt-0.5">{suggestion.why}</p>
          )}
        </div>
      </div>
      <div className="flex items-center gap-3 mt-2.5">
        <p className="flex-1 min-w-0 leading-snug"><MacroLine macros={suggestion.macros} /></p>
        <Button size="sm" className="h-10 px-4 text-[13px] font-extrabold" disabled={disabled}
          onClick={() => onAdd(suggestion)}>
          {busy ? 'Adding…' : <><Plus className="w-4 h-4" /> Quick add</>}
        </Button>
      </div>
    </div>
  );
}

export function Today() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const date = params.get('date') || localDateString();
  const [today, setToday] = useState<SazonToday | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [adjusted, setAdjusted] = useState(params.get('adjusted') === '1');
  const [adjRows, setAdjRows] = useState<AdjustmentRow[]>([]);
  const [busySlot, setBusySlot] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const d = await sazonService.getToday(date);
      setToday(d);
      setAdjRows((rows) => (rows.length ? rows : takeAdjustment(d)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your day');
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (params.get('adjusted')) {
      const next = new URLSearchParams(params);
      next.delete('adjusted');
      setParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const slots = today?.slots ?? [];
  const nextEmpty = slots.find((s) => s.status === 'empty');
  const allChosen = slots.length > 0 && !nextEmpty;
  const unassigned = today ? unassignedMacros(today) : null;
  const completed = slots.filter((s) => s.status !== 'empty').length;

  const guidance = today?.guidance ?? null;
  const quickAdds = today?.quickAdds ?? [];
  // Up-next hero photo is Diana's suggestion for that meal — it rides along
  // with the day, so Today needs no menu call at all.
  const heroPhoto = quickAdds.find((q) => q.slotId === nextEmpty?.id)?.photoUrl ?? null;

  const goDate = (d: string) => {
    const next = new URLSearchParams(params);
    if (d === localDateString()) next.delete('date'); else next.set('date', d);
    setAdjusted(false); setAdjRows([]);
    setParams(next);
  };

  const clearSlot = async (slot: DaySlot) => {
    setBusySlot(slot.id);
    try {
      rememberDayBefore(today, slot.id);
      const d = await sazonService.clearSlot(slot.id, date);
      setToday(d);
      setAdjRows(takeAdjustment(d));
      setAdjusted(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not clear that meal');
    } finally {
      setBusySlot(null);
    }
  };

  /** One tap, in place: the response is the whole rebalanced day, quick
   *  adds included, so every meal below is already recalculated. */
  const quickAdd = async (suggestion: SuggestedRecipe) => {
    if (busySlot) return;
    setBusySlot(suggestion.slotId);
    try {
      rememberDayBefore(today, suggestion.slotId);
      const d = await sazonService.chooseRecipe(suggestion.slotId, date, suggestion.recipeId);
      setToday(d);
      setAdjRows(takeAdjustment(d));
      setAdjusted(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add that meal');
    } finally {
      setBusySlot(null);
    }
  };

  const menuHref = (s: DaySlot) => `/menu?tab=${tabForSlotType(s.type)}&slotId=${encodeURIComponent(s.id)}&date=${date}`;
  const logHref = (s: DaySlot) => `/log?slotId=${encodeURIComponent(s.id)}&date=${date}&mealType=${s.type}&label=${encodeURIComponent(s.label)}`;
  const heroSrc = sazonPhotoUrl(heroPhoto);

  return (
    <div className="min-h-screen bg-[var(--sazon-cream)] px-5 pt-3 pb-32">
      <div className="max-w-sm md:max-w-[640px] mx-auto space-y-4">
        <div className="relative flex justify-center"><BrandLockup className="w-[66px] h-auto" /><span className="absolute right-0 top-0"><ProfileAvatar /></span></div>
        <div>
          <div className="flex items-center justify-between gap-3">
            <p className="sazon-eyebrow text-[var(--sazon-gold-deep)]">{prettyDate(date)}</p>
            <div className="flex items-center gap-1.5 flex-shrink-0">
              <button onClick={() => goDate(addDays(date, -1))} aria-label="Previous day"
                className="w-9 h-9 rounded-full bg-white border border-[var(--sazon-border)] flex items-center justify-center">
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button onClick={() => goDate(addDays(date, 1))} aria-label="Next day"
                className="w-9 h-9 rounded-full bg-white border border-[var(--sazon-border)] flex items-center justify-center">
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
          <h1 className="sazon-display text-[29px] leading-[1.05] text-[var(--sazon-espresso)] mt-1">
            {date === localDateString()
              ? <>{greeting()}{user?.firstName ? `, ${user.firstName}` : ''}<span className="text-[var(--sazon-gold)]">.</span></>
              : 'Your day'}
          </h1>
          <div className="flex items-center justify-between gap-3 mt-1">
            <p className="text-sm text-[var(--sazon-muted)]">Pick what sounds good. We'll handle portions.</p>
            <button onClick={() => navigate('/onboarding?edit=1')}
              className="shrink-0 rounded-full border border-[var(--sazon-border)] bg-white px-3 py-1.5 text-[12px] font-extrabold text-[var(--sazon-espresso)]">
              Set up my day
            </button>
          </div>
        </div>

        {loading ? (
          <LoadingState label="Setting your table…" />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void load()} />
        ) : !today ? null : (
          <>
            <DailyBalance today={today} allChosen={allChosen} />

            {(adjusted || adjRows.length > 0) && (
              <AdjustedReveal rows={adjRows} date={date} quickAdds={quickAdds}
                onDismiss={() => { setAdjusted(false); setAdjRows([]); }} />
            )}

            {guidance && <GuidanceBox guidance={guidance} />}

            {/* The whole-day alternative to choosing meal by meal below.
                Keyed by date so a plan can never follow the client to
                another day; applying replaces the day with the server's
                response and drops any stale adjustment reveal. */}
            {nextEmpty && (
              <PlanMyDay key={date} date={date} slots={slots} disabled={busySlot !== null}
                onApplied={(d) => { setToday(d); setAdjusted(false); setAdjRows([]); }} />
            )}

            {nextEmpty ? (
              <section className="relative isolate overflow-hidden rounded-[24px] bg-[#2B1712] min-h-[196px] flex items-end shadow-[0_18px_38px_rgba(17,17,16,0.14)]"
                aria-label={`Next meal: ${nextEmpty.label}`}>
                {heroSrc && <img src={heroSrc} alt="" decoding="async" className="absolute inset-0 -z-20 w-full h-full object-cover" />}
                <div className="absolute inset-0 -z-10" style={{ background: heroSrc
                  ? 'linear-gradient(90deg, rgba(30,16,12,0.94), rgba(30,16,12,0.62) 58%, rgba(30,16,12,0.08))'
                  : 'linear-gradient(135deg, #3A1D16, #5C1120)' }} />
                <div className="px-5 py-5 text-white">
                  <p className="sazon-eyebrow flex items-center gap-1.5 text-[#F4DFB4]">
                    <Sparkles className="w-4 h-4" /> Up next · {nextEmpty.label}
                  </p>
                  <h2 className="sazon-display text-[34px] leading-[1.02] mt-1.5">
                    Make {nextEmpty.label.toLowerCase()}<br />yours.
                  </h2>
                  {nextEmpty.budget && (
                    <p className="text-sm text-[#FFF3EA] mt-2">{r0(nextEmpty.budget.calories)} kcal reserved for this meal.</p>
                  )}
                  <div className="flex flex-wrap items-center gap-3 mt-3.5">
                    <Button variant="exotic" onClick={() => navigate(menuHref(nextEmpty))}>
                      Choose {nextEmpty.label.toLowerCase()} <ArrowRight className="w-4 h-4" />
                    </Button>
                    <button onClick={() => navigate(logHref(nextEmpty))}
                      className="inline-flex items-center gap-1.5 text-sm font-bold text-white/90 py-2">
                      <PenLine className="w-4 h-4" /> Log something else
                    </button>
                  </div>
                </div>
              </section>
            ) : allChosen && !guidance ? (
              // Guidance's complete summary replaces this when the server sends it.
              <section className={`${CARD} p-6`} style={{ background: '#EEF1E9' }}>
                <Check className="w-7 h-7 text-[#3F5834]" />
                <h2 className="sazon-display text-[27px] text-[var(--sazon-espresso)] mt-2">Your day is all set.</h2>
                <p className="text-sm text-[var(--sazon-muted)] mt-1">Every meal is chosen. Swap anything below and the rest will rebalance.</p>
              </section>
            ) : null}

            {slots.length === 0 ? (
              <EmptyCard title="No meals set up yet"
                body="Tell us how many breakfasts, lunches, dinners and snacks you eat, and your day will appear here." />
            ) : (
              <section>
                <div className="mb-3 flex items-center justify-between gap-3 px-1">
                  <div>
                    <h2 className="sazon-display text-[26px] text-[var(--sazon-espresso)]">Today's meals</h2>
                    <p className="text-[13px] text-[var(--sazon-muted)]">Your plan, one meal at a time.</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#F5F4F1] px-3 py-1 text-xs font-extrabold text-[var(--sazon-muted)]">
                    {completed} of {slots.length} chosen
                  </span>
                </div>
                <div className="space-y-3">
                  {slots.map((slot) => {
                    const isNext = nextEmpty?.id === slot.id;
                    const suggestion = slot.selection ? undefined : quickAdds.find((q) => q.slotId === slot.id);
                    const { icon: SlotIcon, tone } = SLOT_ICONS[slot.type];
                    const pill = slot.selection
                      ? <span className="rounded-full bg-[#EDF1E9] px-2.5 py-1 text-[11px] font-bold text-[#435437] flex-shrink-0">{slot.status === 'logged' ? 'Logged' : 'Selected'}</span>
                      : isNext
                        ? <span className="rounded-full bg-[#F5EDDB] px-2.5 py-1 text-[11px] font-extrabold text-[var(--sazon-gold-deep)] flex-shrink-0">Up next</span>
                        : <span className="rounded-full bg-[#F5F4F1] px-2.5 py-1 text-[11px] font-bold text-[var(--sazon-muted)] flex-shrink-0">Reserved</span>;
                    return (
                      <section key={slot.id} className={`${CARD} overflow-hidden`}>
                        <div className="p-4 space-y-2.5">
                          <div className="flex items-center gap-3.5 cursor-pointer" role="button" tabIndex={0}
                            onClick={() => navigate(slot.selection?.recipeId
                              ? `/menu/${encodeURIComponent(slot.selection.recipeId)}?slotId=${encodeURIComponent(slot.id)}&date=${date}`
                              : slot.selection ? logHref(slot) : menuHref(slot))}
                            onKeyDown={(e) => { if (e.key === 'Enter') (e.currentTarget as HTMLDivElement).click(); }}>
                            {slot.selection ? (
                              <div className="w-[58px] h-[58px] rounded-[18px] overflow-hidden flex-shrink-0 border border-[var(--sazon-border-soft)]">
                                <RecipePhoto photoUrl={slot.selection.photoUrl} name={slot.selection.name} className="w-full h-full" />
                              </div>
                            ) : (
                              <span className={`w-[58px] h-[58px] rounded-[18px] grid place-items-center flex-shrink-0 ${tone}`}>
                                <SlotIcon className="w-6 h-6" />
                              </span>
                            )}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <h3 className="flex-1 text-[17px] font-extrabold tracking-tight text-[var(--sazon-espresso)]">{slot.label}</h3>
                                {pill}
                                {!slot.selection && <ChevronRight className="w-5 h-5 text-[var(--sazon-faint)] flex-shrink-0" />}
                              </div>
                              {slot.selection && (
                                <p className="text-[14px] font-semibold text-[var(--sazon-cocoa)] leading-snug mt-0.5">{slot.selection.name}</p>
                              )}
                              <p className="mt-0.5">
                                {slot.selection ? <MacroLine macros={slot.selection.macros} />
                                  : slot.budget ? <MacroLine macros={slot.budget} />
                                  : <span className="text-sm text-[var(--sazon-muted)]">Pick something you like.</span>}
                              </p>
                            </div>
                          </div>
                          {suggestion && (
                            <QuickAddRow suggestion={suggestion} date={date}
                              busy={busySlot === slot.id} disabled={busySlot !== null}
                              onAdd={(s) => void quickAdd(s)} />
                          )}
                          {slot.selection ? (
                            <div className="flex items-center gap-4 pt-0.5">
                              <button onClick={() => navigate(menuHref(slot))} className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--sazon-espresso)]">
                                <RefreshCw className="w-4 h-4" /> Swap
                              </button>
                              <button disabled={busySlot === slot.id} onClick={() => void clearSlot(slot)}
                                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--sazon-muted)]">
                                <X className="w-4 h-4" /> {busySlot === slot.id ? 'Removing…' : 'Remove'}
                              </button>
                              {slot.selection.recipeId && (
                                <Link to={`/menu/${encodeURIComponent(slot.selection.recipeId)}?slotId=${encodeURIComponent(slot.id)}&date=${date}`}
                                  className="ml-auto text-sm font-bold text-[var(--sazon-burgundy)]">Your portion</Link>
                              )}
                            </div>
                          ) : (
                            <div className="flex items-center gap-4 pt-0.5">
                              <button onClick={() => navigate(menuHref(slot))}
                                className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[var(--sazon-burgundy)]">
                                Choose meal <ArrowRight className="w-4 h-4" />
                              </button>
                              <button onClick={() => navigate(logHref(slot))}
                                className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[var(--sazon-muted)]">
                                <PenLine className="w-3.5 h-3.5" /> Log something else
                              </button>
                            </div>
                          )}
                        </div>
                      </section>
                    );
                  })}
                </div>
                <div className="flex items-center gap-3 rounded-[20px] border border-[var(--sazon-border-soft)] bg-[#F5F4F1] px-4 py-3.5 text-sm text-[var(--sazon-muted)] mt-4">
                  <Sparkles className="w-5 h-5 text-[var(--sazon-gold-deep)] flex-shrink-0" />
                  <span>Each meal has its own budget. <span className="font-bold text-[var(--sazon-espresso)]">The rest of your day is covered.</span></span>
                </div>
              </section>
            )}

          </>
        )}
      </div>
    </div>
  );
}
