import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Apple, ArrowLeft, Minus, Moon, Plus, Soup, Sun } from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../context/AppContext';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { CARD, ErrorState, LoadingState, SLOT_LABELS, r0, rememberDayBefore } from '../components/sazon';
import {
  localDateString, sazonService,
  type Macros, type MealCounts, type SlotType, type SlotWeights,
} from '../services/sazonService';

/**
 * Setup, in two steps: the targets Diana gave the client, then how many
 * meals they eat. The app never calculates or recommends targets — it only
 * splits the ones entered here, using the weights the server returns.
 * Reused in edit mode (?edit=1) from Profile/Settings.
 */

const SLOT_ORDER: SlotType[] = ['breakfast', 'lunch', 'dinner', 'snack'];
const MAX_COUNTS: MealCounts = { breakfast: 3, lunch: 3, dinner: 3, snack: 4 };
const PLURAL: Record<SlotType, string> = {
  breakfast: 'Breakfasts', lunch: 'Lunches', dinner: 'Dinners', snack: 'Snacks',
};
const TARGET_FIELDS: Array<{ key: keyof Macros; label: string; unit: string; color: string }> = [
  { key: 'calories', label: 'Calories', unit: 'per day', color: 'var(--sazon-espresso)' },
  { key: 'protein', label: 'Protein', unit: 'grams', color: 'var(--sazon-espresso)' },
  { key: 'carbs', label: 'Carbs', unit: 'grams', color: 'var(--sazon-espresso)' },
  { key: 'fat', label: 'Fat', unit: 'grams', color: 'var(--sazon-espresso)' },
];

export function Onboarding() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const editMode = params.get('edit') === '1';
  const { refreshSazonSetup } = useApp();

  const [step, setStep] = useState<1 | 2>(params.get('step') === '2' ? 2 : 1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [weights, setWeights] = useState<SlotWeights | null>(null);
  const [targets, setTargets] = useState<Record<keyof Macros, string>>({
    calories: '', protein: '', carbs: '', fat: '',
  });
  const [counts, setCounts] = useState<MealCounts>({ breakfast: 1, lunch: 1, dinner: 1, snack: 2 });

  const load = async () => {
    setLoading(true); setError(null);
    try {
      // Weights come from the server — no second copy of the split in the client.
      const [config, setup] = await Promise.all([sazonService.getConfig(), sazonService.getSetup()]);
      setWeights(setup.weights ?? config.weights);
      if (setup.targets) {
        setTargets({
          calories: String(setup.targets.calories), protein: String(setup.targets.protein),
          carbs: String(setup.targets.carbs), fat: String(setup.targets.fat),
        });
      }
      if (setup.mealCounts) setCounts(setup.mealCounts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your setup');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { void load(); }, []);

  const parsed: Macros = {
    calories: Number(targets.calories) || 0, protein: Number(targets.protein) || 0,
    carbs: Number(targets.carbs) || 0, fat: Number(targets.fat) || 0,
  };
  const targetsValid = TARGET_FIELDS.every(({ key }) => parsed[key] > 0);
  const totalMeals = SLOT_ORDER.reduce((s, t) => s + counts[t], 0);

  // Live preview of the calorie split, from the fetched weights only.
  const preview = useMemo(() => {
    if (!weights || !parsed.calories) return null;
    const totalWeight = SLOT_ORDER.reduce((s, t) => s + counts[t] * weights[t], 0);
    if (!totalWeight) return null;
    return SLOT_ORDER.filter((t) => counts[t] > 0).map((t) => ({
      type: t,
      count: counts[t],
      each: (parsed.calories * weights[t]) / totalWeight,
    }));
  }, [weights, counts, parsed.calories]);

  const save = async () => {
    if (!targetsValid || totalMeals === 0) return;
    setSaving(true);
    try {
      if (editMode) rememberDayBefore(await sazonService.getToday(localDateString()).catch(() => null));
      await sazonService.saveSetup(parsed, counts);
      await refreshSazonSetup();
      toast.success(editMode ? 'Your targets and meals are updated.' : "You're all set.");
      navigate(editMode ? '/today?adjusted=1' : '/today', { replace: !editMode });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--sazon-cream)] px-5 pt-10 pb-16">
      <div className="max-w-sm md:max-w-[560px] mx-auto space-y-5">
        <div className="flex items-center gap-3">
          {(step === 2 || editMode) && (
            <button
              onClick={() => (step === 2 ? setStep(1) : navigate(-1))}
              className="w-10 h-10 rounded-full bg-white border border-[var(--sazon-border)] flex items-center justify-center flex-shrink-0"
              aria-label="Back"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <div>
            <p className="text-[11px] font-black uppercase tracking-widest text-[var(--sazon-muted)]">
              Spark'd Sazon · Step {step} of 2
            </p>
            <h1 className="sazon-display text-[32px] text-[var(--sazon-espresso)] leading-tight">
              {step === 1 ? 'Your daily targets' : 'Your meals'}
            </h1>
          </div>
        </div>

        <div className="h-2 rounded-full bg-[var(--sazon-border)] overflow-hidden">
          <div className="h-full bg-[var(--sazon-burgundy)] rounded-full transition-all" style={{ width: step === 1 ? '50%' : '100%' }} />
        </div>

        {loading ? (
          <LoadingState label="Loading your setup…" />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void load()} />
        ) : step === 1 ? (
          <>
            <div className={`${CARD} p-6 space-y-5`}>
              <p className="text-sm text-[var(--sazon-muted)] leading-relaxed">
                Enter the targets we set together. Spark'd Sazon never recommends targets — it only
                portions your meals to fit the ones you enter. You can change these any time.
              </p>
              <p className="text-[13px] text-[var(--sazon-muted)] leading-relaxed rounded-[16px] bg-[var(--sazon-cream)] p-3.5">
                Diana, your coach, can view your app activity — the meals you
                choose and log, your targets, and how your days are going — so she can coach you.
                Your data is never used for advertising.
              </p>
              {TARGET_FIELDS.map(({ key, label, unit, color }) => (
                <div key={key} className="flex items-center gap-4">
                  <div className="flex-1">
                    <label htmlFor={`target-${key}`} className="text-[15px] font-bold" style={{ color }}>{label}</label>
                    <p className="text-xs text-[var(--sazon-faint)]">{unit}</p>
                  </div>
                  <Input
                    id={`target-${key}`}
                    type="number" inputMode="decimal" min={0}
                    value={targets[key]}
                    onChange={(e) => setTargets((t) => ({ ...t, [key]: e.target.value }))}
                    placeholder="0"
                    className="w-32 h-14 text-center text-[22px] font-black rounded-[18px] bg-[var(--sazon-cream)] border-[var(--sazon-border)]"
                  />
                </div>
              ))}
            </div>
            <Button variant="exotic" className="w-full" size="lg" disabled={!targetsValid} onClick={() => setStep(2)}>
              Continue
            </Button>
            {!targetsValid && (
              <p className="text-center text-xs text-[var(--sazon-faint)]">Add all four numbers from Diana to continue.</p>
            )}
          </>
        ) : (
          <>
            <div className={`${CARD} p-6 space-y-2`}>
              <p className="text-sm text-[var(--sazon-muted)] leading-relaxed pb-2">
                How many of each do you eat in a day? We'll split your targets across them,
                and rebalance what's left whenever you choose or log something.
              </p>
              {SLOT_ORDER.map((type) => (
                <div key={type} className="flex items-center gap-3 py-2.5 border-t border-[var(--sazon-border-soft)] first:border-0">
                  <span className="w-10 h-10 rounded-[14px] bg-[#F5F4F1] grid place-items-center text-[var(--sazon-burgundy)]">
                    {type === 'breakfast' ? <Sun className="w-5 h-5" /> : type === 'lunch' ? <Soup className="w-5 h-5" /> : type === 'dinner' ? <Moon className="w-5 h-5" /> : <Apple className="w-5 h-5" />}
                  </span>
                  <p className="flex-1 text-[15px] font-bold text-[var(--sazon-espresso)]">{PLURAL[type]}</p>
                  <button
                    onClick={() => setCounts((c) => ({ ...c, [type]: Math.max(0, c[type] - 1) }))}
                    disabled={counts[type] === 0}
                    className="w-11 h-11 rounded-full bg-[var(--sazon-border)] flex items-center justify-center disabled:opacity-35"
                    aria-label={`One fewer ${SLOT_LABELS[type]}`}
                  >
                    <Minus className="w-5 h-5" />
                  </button>
                  <span className="w-8 text-center text-[22px] font-black text-[var(--sazon-espresso)]">{counts[type]}</span>
                  <button
                    onClick={() => setCounts((c) => ({ ...c, [type]: Math.min(MAX_COUNTS[type], c[type] + 1) }))}
                    disabled={counts[type] >= MAX_COUNTS[type]}
                    className="w-11 h-11 rounded-full bg-[var(--sazon-burgundy)] text-white flex items-center justify-center disabled:opacity-35"
                    aria-label={`One more ${SLOT_LABELS[type]}`}
                  >
                    <Plus className="w-5 h-5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="rounded-[24px] bg-[var(--sazon-taupe-soft)] border border-[var(--sazon-border)] p-6">
              <p className="text-[11px] font-black uppercase tracking-widest text-[var(--sazon-burgundy)]">How your calories are reserved</p>
              {preview && preview.length > 0 ? (
                <div className="mt-3 space-y-2">
                  {preview.map(({ type, count, each }) => (
                    <div key={type} className="flex items-baseline justify-between">
                      <span className="text-sm font-semibold text-[var(--sazon-burgundy-deep)]">
                        {count > 1 ? `${count} × ${SLOT_LABELS[type]}` : SLOT_LABELS[type]}
                      </span>
                      <span className="text-[18px] font-black text-[var(--sazon-espresso)]">
                        {r0(each)} <span className="text-xs font-bold text-[var(--sazon-muted)]">cal{count > 1 ? ' each' : ''}</span>
                      </span>
                    </div>
                  ))}
                  <p className="text-xs text-[var(--sazon-muted)] pt-1">
                    Starting points only — as you choose meals, the rest of the day adjusts around them.
                  </p>
                </div>
              ) : (
                <p className="text-sm text-[var(--sazon-muted)] mt-2">Add at least one meal to see the split.</p>
              )}
            </div>

            <Button variant="exotic" className="w-full" size="lg" disabled={saving || totalMeals === 0} onClick={() => void save()}>
              {saving ? 'Saving…' : editMode ? 'Save changes' : 'See my day'}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
