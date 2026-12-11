import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Apple, ArrowLeft, Minus, Moon, Plus, Soup, Sun } from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../context/AppContext';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { CARD, ErrorState, LoadingState, SLOT_LABELS, r0, rememberDayBefore } from '../components/sazon';
import {
  localDateString, sazonService,
  type CalculatedMacros, type CalculatorInputs, type Macros, type MealCounts,
  type SlotType, type SlotWeights, type TargetsSource,
} from '../services/sazonService';

/**
 * Setup, in two steps: daily targets, then how many meals they eat.
 * Macros assigned by the coach are the main path; underneath, quietly, a
 * client who doesn't know theirs can calculate a starting point (Nutra
 * Vida's math, on the server) and apply it explicitly. Either way the app
 * splits the confirmed targets using the weights the server returns, and
 * the source is stored so Diana can tell hers from calculated ones.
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

type Gender = CalculatorInputs['gender'];
type Activity = CalculatorInputs['activityLevel'];
type Goal = CalculatorInputs['goal'];

// Labels/descriptions from Nutra Vida's onboarding (i18n en.onboarding).
const ACTIVITY_OPTIONS: Array<{ value: Activity; label: string; desc: string }> = [
  { value: 'sedentary', label: 'Sedentary', desc: 'Little to no exercise' },
  { value: 'light', label: 'Light', desc: 'Exercise 1-3 days/week' },
  { value: 'moderate', label: 'Moderate', desc: 'Exercise 3-5 days/week' },
  { value: 'active', label: 'Active', desc: 'Exercise 6-7 days/week' },
  { value: 'very-active', label: 'Very Active', desc: 'Intense exercise daily' },
];
const GOAL_OPTIONS: Array<{ value: Goal; label: string }> = [
  { value: 'lose', label: 'Lose Fat' },
  { value: 'maintain', label: 'Maintain' },
  { value: 'build', label: 'Build Muscle' },
];
const GENDER_OPTIONS: Array<{ value: Gender; label: string }> = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: 'other', label: 'Other' },
];

const choiceClass = (selected: boolean) =>
  `rounded-[16px] border px-3.5 py-3 text-left transition-colors ${selected
    ? 'border-[var(--sazon-burgundy)] bg-[var(--sazon-taupe-soft)]'
    : 'border-[var(--sazon-border)] bg-white'}`;

/**
 * The quiet second path: Nutra Vida's calculator, math on the server.
 * Imperial by default; conversions are unrounded (inches x 2.54,
 * lbs x 0.453592) so the server sees exactly what was typed. Preview
 * only — applying fills the setup fields, saving is still the client's
 * explicit step, and filled fields are never replaced silently.
 */
function MacroCalculator({ hasTargets, onApply, onBack }: {
  hasTargets: boolean;
  onApply: (result: CalculatedMacros) => void;
  onBack: () => void;
}) {
  const [unit, setUnit] = useState<'imperial' | 'metric'>('imperial');
  const [fields, setFields] = useState({ ft: '', inches: '', lbs: '', cm: '', kg: '', age: '' });
  const [gender, setGender] = useState<Gender | ''>('');
  const [activityLevel, setActivityLevel] = useState<Activity | ''>('');
  const [goal, setGoal] = useState<Goal | ''>('');
  const [result, setResult] = useState<CalculatedMacros | null>(null);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [calcError, setCalcError] = useState<string | null>(null);

  // Any input change makes a shown result stale — drop it rather than let
  // the client apply numbers for inputs they no longer see.
  const changed = () => { setResult(null); setConfirmReplace(false); setCalcError(null); };
  const setField = (key: keyof typeof fields, value: string) => {
    changed(); setFields((f) => ({ ...f, [key]: value }));
  };

  const switchUnit = (next: 'imperial' | 'metric') => {
    if (next === unit) return;
    changed();
    setFields((f) => {
      if (next === 'metric') {
        const totalInches = (Number(f.ft) || 0) * 12 + (Number(f.inches) || 0);
        return {
          ...f,
          cm: totalInches ? String(Number((totalInches * 2.54).toFixed(4))) : f.cm,
          kg: Number(f.lbs) ? String(Number((Number(f.lbs) * 0.453592).toFixed(4))) : f.kg,
        };
      }
      const totalInches = Number(f.cm) ? Number(f.cm) / 2.54 : 0;
      return {
        ...f,
        ft: totalInches ? String(Math.floor(totalInches / 12)) : f.ft,
        inches: totalInches ? String(Number((totalInches % 12).toFixed(2))) : f.inches,
        lbs: Number(f.kg) ? String(Number((Number(f.kg) / 0.453592).toFixed(2))) : f.lbs,
      };
    });
    setUnit(next);
  };

  const inputs = (): CalculatorInputs | null => {
    if (!gender || !activityLevel || !goal) return null;
    const heightCm = unit === 'imperial'
      ? ((Number(fields.ft) || 0) * 12 + (Number(fields.inches) || 0)) * 2.54
      : Number(fields.cm);
    const weightKg = unit === 'imperial' ? Number(fields.lbs) * 0.453592 : Number(fields.kg);
    const age = Number(fields.age);
    if (!heightCm || !weightKg || !age) return null;
    return { heightCm, weightKg, age, gender, activityLevel, goal };
  };

  const calculate = async () => {
    const clean = inputs();
    if (!clean) { setCalcError('Fill in every field first.'); return; }
    setCalculating(true); setCalcError(null); setConfirmReplace(false);
    try {
      setResult(await sazonService.calculateMacros(clean));
    } catch (err) {
      setResult(null);
      setCalcError(err instanceof Error ? err.message : 'Could not calculate your macros. Please try again.');
    } finally {
      setCalculating(false);
    }
  };

  const numberInput = (key: keyof typeof fields, label: string, props: Record<string, string | number> = {}) => (
    <div className="flex-1">
      <label htmlFor={`calc-${key}`} className="text-[11px] font-black uppercase tracking-widest text-[var(--sazon-muted)]">{label}</label>
      <Input
        id={`calc-${key}`} type="number" inputMode="decimal" min={0}
        value={fields[key]} onChange={(e) => setField(key, e.target.value)}
        className="mt-1.5 h-13 w-full text-center text-[18px] font-black rounded-[16px] bg-[var(--sazon-cream)] border-[var(--sazon-border)]"
        {...props}
      />
    </div>
  );

  return (
    <>
      <div className={`${CARD} p-6 space-y-5`}>
        <div>
          <h2 className="text-[19px] font-black text-[var(--sazon-espresso)]">Calculate my macros</h2>
          <p className="text-sm text-[var(--sazon-muted)] leading-relaxed mt-1">
            A starting point from your height, weight, age, activity and goal.
            This is a preview — nothing is saved unless you apply it and save your setup.
            Your coach's numbers always win if they give you some.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Units">
          {(['imperial', 'metric'] as const).map((u) => (
            <button key={u} type="button" onClick={() => switchUnit(u)} aria-pressed={unit === u}
              className={`${choiceClass(unit === u)} text-center text-sm font-bold capitalize`}>
              {u}
            </button>
          ))}
        </div>

        {unit === 'imperial' ? (
          <>
            <div className="flex gap-3">
              {numberInput('ft', 'Height (feet)')}
              {numberInput('inches', 'Height (inches)')}
            </div>
            <div className="flex gap-3">
              {numberInput('lbs', 'Weight (lbs)')}
              {numberInput('age', 'Age', { min: 18, max: 120 })}
            </div>
          </>
        ) : (
          <>
            <div className="flex gap-3">
              {numberInput('cm', 'Height (cm)')}
              {numberInput('kg', 'Weight (kg)')}
            </div>
            <div className="flex gap-3">{numberInput('age', 'Age', { min: 18, max: 120 })}<div className="flex-1" /></div>
          </>
        )}

        <div>
          <p className="text-[11px] font-black uppercase tracking-widest text-[var(--sazon-muted)] mb-2">Gender</p>
          <div className="grid grid-cols-3 gap-2">
            {GENDER_OPTIONS.map(({ value, label }) => (
              <button key={value} type="button" aria-pressed={gender === value}
                onClick={() => { changed(); setGender(value); }}
                className={`${choiceClass(gender === value)} text-center text-sm font-bold`}>{label}</button>
            ))}
          </div>
        </div>

        <div>
          <p className="text-[11px] font-black uppercase tracking-widest text-[var(--sazon-muted)] mb-2">Activity level</p>
          <div className="space-y-2">
            {ACTIVITY_OPTIONS.map(({ value, label, desc }) => (
              <button key={value} type="button" aria-pressed={activityLevel === value}
                onClick={() => { changed(); setActivityLevel(value); }}
                className={`${choiceClass(activityLevel === value)} w-full flex items-baseline justify-between gap-3`}>
                <span className="text-sm font-bold text-[var(--sazon-espresso)]">{label}</span>
                <span className="text-xs text-[var(--sazon-muted)] text-right">{desc}</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="text-[11px] font-black uppercase tracking-widest text-[var(--sazon-muted)] mb-2">Goal</p>
          <div className="grid grid-cols-3 gap-2">
            {GOAL_OPTIONS.map(({ value, label }) => (
              <button key={value} type="button" aria-pressed={goal === value}
                onClick={() => { changed(); setGoal(value); }}
                className={`${choiceClass(goal === value)} text-center text-sm font-bold`}>{label}</button>
            ))}
          </div>
        </div>

        {calcError && <p role="alert" className="text-sm font-semibold text-[var(--sazon-burgundy)]">{calcError}</p>}
        <Button variant="exotic" className="w-full" size="lg" disabled={calculating} onClick={() => void calculate()}>
          {calculating ? 'Calculating…' : 'Calculate'}
        </Button>
      </div>

      {result && (
        <div className="rounded-[24px] bg-[var(--sazon-taupe-soft)] border border-[var(--sazon-border)] p-6 space-y-4">
          <p className="text-[11px] font-black uppercase tracking-widest text-[var(--sazon-burgundy)]">Your calculated targets</p>
          <div className="grid grid-cols-4 gap-2 text-center">
            {TARGET_FIELDS.map(({ key, label }) => (
              <div key={key}>
                <p className="text-[22px] font-black text-[var(--sazon-espresso)]">{result.targets[key]}</p>
                <p className="text-[11px] font-bold text-[var(--sazon-muted)]">{key === 'calories' ? 'calories' : `${label.toLowerCase()} g`}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-[var(--sazon-muted)] leading-relaxed">
            Plus a {result.fiber}g fiber goal. {result.explanation} You can edit any number after applying.
          </p>
          {result.targets.carbs === 0 && (
            <p className="text-xs font-semibold text-[var(--sazon-burgundy)]">
              Carbs came out at 0g for these inputs — apply it and add carbs, or check the numbers above.
            </p>
          )}
          {confirmReplace ? (
            <div className="space-y-2">
              <p className="text-sm font-bold text-[var(--sazon-espresso)]">Replace the numbers already entered?</p>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" onClick={() => setConfirmReplace(false)}>Keep mine</Button>
                <Button variant="exotic" onClick={() => onApply(result)}>Replace them</Button>
              </div>
            </div>
          ) : (
            <Button variant="exotic" className="w-full" size="lg"
              onClick={() => (hasTargets ? setConfirmReplace(true) : onApply(result))}>
              Use these targets
            </Button>
          )}
        </div>
      )}

      <button type="button" onClick={onBack}
        className="w-full text-center text-sm font-bold text-[var(--sazon-muted)] underline underline-offset-4 py-2">
        Back to macros assigned by your coach
      </button>
    </>
  );
}

export function Onboarding() {
  const navigate = useNavigate();
  const location = useLocation();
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
  const [source, setSource] = useState<TargetsSource>('coach');
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  // Inputs behind an applied result this session; sent only on save.
  const [appliedInputs, setAppliedInputs] = useState<CalculatorInputs | null>(null);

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
      if (setup.targetsSource) setSource(setup.targetsSource);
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
      await sazonService.saveSetup(parsed, counts, localDateString(), {
        targetsSource: source,
        ...(source === 'calculated' && appliedInputs ? { calculatorInputs: appliedInputs } : {}),
      });
      await refreshSazonSetup();
      toast.success(editMode ? 'Your targets and meals are updated.' : "You're all set.");
      navigate(editMode ? '/today?adjusted=1' : '/today', { replace: !editMode });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const applyCalculated = (result: CalculatedMacros) => {
    setTargets({
      calories: String(result.targets.calories), protein: String(result.targets.protein),
      carbs: String(result.targets.carbs), fat: String(result.targets.fat),
    });
    setSource('calculated');
    setAppliedInputs(result.inputs);
    setCalculatorOpen(false);
  };
  // A deep link / refresh has no in-app history to go back to.
  const goBack = () => (location.key === 'default' ? navigate('/today') : navigate(-1));

  return (
    <div className="min-h-screen bg-[var(--sazon-cream)] px-5 pt-10 pb-16">
      <div className="max-w-sm md:max-w-[560px] mx-auto space-y-5">
        <div className="flex items-center gap-3">
          {(step === 2 || editMode || calculatorOpen) && (
            <button
              onClick={() => (calculatorOpen ? setCalculatorOpen(false) : step === 2 ? setStep(1) : goBack())}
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
        ) : step === 1 && calculatorOpen ? (
          <MacroCalculator
            hasTargets={TARGET_FIELDS.some(({ key }) => targets[key].trim() !== '')}
            onApply={applyCalculated}
            onBack={() => setCalculatorOpen(false)}
          />
        ) : step === 1 ? (
          <>
            <div className={`${CARD} p-6 space-y-5`}>
              <div>
                <h2 className="text-[19px] font-black text-[var(--sazon-espresso)]">Macros assigned by your coach</h2>
                <p className="text-sm text-[var(--sazon-muted)] leading-relaxed mt-1">
                  Enter the targets your coach assigned you. Spark'd Sazon portions your meals
                  to fit them, and you can change these any time.
                </p>
                {source === 'calculated' && (
                  <p className="text-[13px] text-[var(--sazon-muted)] leading-relaxed mt-2">
                    These are calculated targets — edit any number, or{' '}
                    <button type="button" className="font-bold underline underline-offset-2"
                      onClick={() => { setSource('coach'); setAppliedInputs(null); }}>
                      mark them as your coach's
                    </button>{' '}if your coach gave you these.
                  </p>
                )}
              </div>
              <p className="text-[13px] text-[var(--sazon-muted)] leading-relaxed rounded-[16px] bg-[var(--sazon-cream)] p-3.5">
                Your coach can view your app activity — the meals you
                choose and log, your targets, and how your days are going — so they can coach you.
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
              <p className="text-center text-xs text-[var(--sazon-faint)]">Add all four numbers to continue.</p>
            )}
            <button type="button" onClick={() => setCalculatorOpen(true)}
              className="w-full text-center text-sm font-semibold text-[var(--sazon-muted)] underline underline-offset-4 py-2">
              Don't know your macros? Calculate them here
            </button>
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
