import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search,
  Settings,
  SquarePen,
  Heart,
  Lock,
  Scale,
  Flame,
  Footprints,
  Dumbbell,
  Timer,
  TrendingDown,
  TrendingUp,
  Plus,
  Sparkles,
  Check,
  RefreshCw,
  Instagram,
  Music2,
  ExternalLink,
  AlertCircle,
  Calendar as CalendarIcon,
  Clock,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { spring, tap, staggerContainer as staggerContainerFactory } from '../lib/motion';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Switch } from '../components/ui/switch';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../components/ui/dialog';
import { EmptyState } from '../components/EmptyState';
import { useApp } from '../context/AppContext';
import { kgToLbs } from '../utils/units';

const SPRING_SMOOTH = spring.smooth;
const SPRING_SNAPPY = spring.snappy;
const staggerContainer = staggerContainerFactory(0.06);

// ─── Primitives ──────────────────────────────────────────────────────────────

function SectionLabel({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between mb-2.5 px-1">
      <p className="text-[10px] font-black uppercase tracking-widest text-[#6B7280]">{children}</p>
      {action}
    </div>
  );
}

function StreakBanner({ streak }: { streak: number }) {
  if (streak === 0) return null;
  const fireCount = streak >= 30 ? 4 : streak >= 14 ? 3 : streak >= 7 ? 2 : 1;
  const fires = '🔥'.repeat(fireCount);
  const glowColor =
    streak >= 30 ? '#FF4500' : streak >= 14 ? '#FF6B00' : streak >= 7 ? '#FF8C00' : '#FFA500';

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: 'spring', damping: 18, stiffness: 280 }}
      className="w-full max-w-[420px] mt-4 rounded-[20px] overflow-hidden relative"
      style={{
        background: 'linear-gradient(135deg, #111111 0%, #1a1a1a 100%)',
        boxShadow: `0 0 24px 2px ${glowColor}30, 0 2px 12px rgba(0,0,0,0.3)`,
      }}
    >
      <div className="flex items-center justify-between px-5 py-4">
        <div className="flex items-center gap-3">
          <span className="text-[28px] leading-none select-none">{fires}</span>
          <span className="text-[28px] font-black leading-none" style={{ color: glowColor }}>
            {streak}
          </span>
        </div>
        <div className="flex items-center gap-1">
          {Array.from({ length: 7 }).map((_, i) => (
            <span
              key={i}
              className="w-1.5 h-1.5 rounded-full"
              style={{ backgroundColor: i < Math.min(7, streak) ? glowColor : '#3A3A3A' }}
            />
          ))}
        </div>
      </div>
    </motion.div>
  );
}

// ─── Mock data ───────────────────────────────────────────────────────────────

const MOCK_WEIGHT_HISTORY = [
  { day: 'May 9',  weight: 78.4, source: 'healthkit' },
  { day: 'May 10', weight: 78.3, source: 'manual'    },
  { day: 'May 11', weight: 78.1, source: 'healthkit' },
  { day: 'May 12', weight: 78.0, source: 'healthkit' },
  { day: 'May 13', weight: 77.8, source: 'manual'    },
  { day: 'May 14', weight: 77.9, source: 'healthkit' },
  { day: 'May 15', weight: 77.6, source: 'healthkit' },
  { day: 'May 16', weight: 77.5, source: 'manual'    },
  { day: 'May 17', weight: 77.3, source: 'healthkit' },
  { day: 'May 18', weight: 77.2, source: 'healthkit' },
  { day: 'May 19', weight: 77.0, source: 'healthkit' },
  { day: 'May 20', weight: 76.9, source: 'manual'    },
  { day: 'May 21', weight: 76.7, source: 'healthkit' },
  { day: 'May 22', weight: 76.6, source: 'healthkit' },
];

// 7-day history for activity metrics — used for the focused-card chart
const MOCK_STEPS_HISTORY      = [7421, 9120, 6890, 11_240, 8730, 9540, 8412];
const MOCK_ACTIVE_CAL_HISTORY = [380, 510, 290, 620, 470, 530, 412];
const MOCK_EXERCISE_HISTORY   = [30, 45, 0, 60, 50, 40, 45];
const MOCK_SLEEP_HISTORY      = [420, 460, 380, 480, 410, 450, 444]; // minutes
const SHORT_DAYS = ['Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Mon'];

type MetricKey = 'weight' | 'steps' | 'activeCal' | 'exercise' | 'sleep';

const GOAL_OPTIONS = [
  { key: 'lose',     emoji: '⚖️', label: 'Lose Weight' },
  { key: 'maintain', emoji: '🌱', label: 'Maintain'    },
  { key: 'build',    emoji: '💪', label: 'Build Muscle' },
] as const;

const ACTIVITY_OPTIONS = [
  { key: 'sedentary',   label: 'Sedentary',   hint: 'Desk job, little exercise', stepDefault:  6_000, calDefault: 300, exerciseDefault: 20 },
  { key: 'light',       label: 'Light',       hint: '1–3 workouts/week',         stepDefault:  8_000, calDefault: 400, exerciseDefault: 30 },
  { key: 'moderate',    label: 'Moderate',    hint: '3–5 workouts/week',         stepDefault: 10_000, calDefault: 600, exerciseDefault: 45 },
  { key: 'active',      label: 'Active',      hint: '6–7 workouts/week',         stepDefault: 12_000, calDefault: 750, exerciseDefault: 60 },
  { key: 'very-active', label: 'Very Active', hint: 'Intense daily training',    stepDefault: 14_000, calDefault: 900, exerciseDefault: 75 },
] as const;

const DEFAULT_SLEEP_GOAL_MIN = 8 * 60; // 8 hours

const TABS = ['Posts', 'Recipes'] as const;
type Platform = 'ios' | 'web';
type ConnectionState = 'none' | 'partial' | 'full';

// ─── Screen ──────────────────────────────────────────────────────────────────

export function ProfileHealthMockup() {
  const navigate = useNavigate();
  const { units } = useApp();
  const isImperial = units === 'imperial';
  const weightUnit = isImperial ? 'lbs' : 'kg';
  const displayWeight = (kg: number): number =>
    isImperial ? kgToLbs(kg) : Math.round(kg * 10) / 10;

  // ── Preview mode (visible only in dev / mockup) ──
  const [platform, setPlatform] = useState<Platform>('ios');

  // ── Profile state ──
  const [goal, setGoal] = useState<typeof GOAL_OPTIONS[number]['key']>('lose');
  const [activity, setActivity] = useState<typeof ACTIVITY_OPTIONS[number]['key']>('moderate');
  const [targetWeight, setTargetWeight] = useState<string>(
    String(isImperial ? kgToLbs(72) : 72)
  );
  const [activeTab, setActiveTab] = useState<typeof TABS[number]>('Posts');

  // Card-swap: which metric is in the big hero card (default: weight)
  const [focusedMetric, setFocusedMetric] = useState<MetricKey>('weight');
  const [secondaryOrder, setSecondaryOrder] = useState<MetricKey[]>(['steps', 'activeCal', 'exercise', 'sleep']);
  const swapFocusTo = (next: MetricKey) => {
    if (next === focusedMetric) return;
    const idx = secondaryOrder.indexOf(next);
    if (idx === -1) return;
    const newOrder = [...secondaryOrder];
    newOrder[idx] = focusedMetric;
    setSecondaryOrder(newOrder);
    setFocusedMetric(next);
  };

  // ── Apple Health (iOS only) ──
  const [connectionState, setConnectionState] = useState<ConnectionState>('full');
  // per-data-type permissions when partial
  const [perms, setPerms] = useState({ weight: true, steps: true, activeEnergy: true });

  // ── Manual activity tracking (web users opt in; iOS users with HealthKit off also use this) ──
  const [manualActivityOn, setManualActivityOn] = useState(false);

  // ── Goals — editable targets ──
  const activityDefaults = ACTIVITY_OPTIONS.find((a) => a.key === activity)!;
  const [stepGoal, setStepGoal] = useState<number>(activityDefaults.stepDefault);
  const [activeCalGoal, setActiveCalGoal] = useState<number>(activityDefaults.calDefault);
  const [exerciseGoalMin, setExerciseGoalMin] = useState<number>(activityDefaults.exerciseDefault);
  const [sleepGoalMin, setSleepGoalMin] = useState<number>(DEFAULT_SLEEP_GOAL_MIN);

  // ── Mock current readings ──
  const [todaySteps, setTodaySteps] = useState(8_412);
  const [todayActiveCal, setTodayActiveCal] = useState(412);
  const [todayExerciseMin, setTodayExerciseMin] = useState(45);
  const [todayExerciseSessions, setTodayExerciseSessions] = useState(2);
  // Sleep is tagged with the wake-up date (so "last night" = waking today)
  const [lastNightSleepMin, setLastNightSleepMin] = useState(7 * 60 + 24); // 7h 24m

  // ── Dialog state ──
  const [logOpen, setLogOpen] = useState(false);
  const [weightInput, setWeightInput] = useState('');
  type LogDate = 'today' | 'yesterday' | 'other';
  const [logDate, setLogDate] = useState<LogDate>('today');
  const [customDate, setCustomDate] = useState<string>(''); // ISO yyyy-mm-dd

  const [stepsLogOpen, setStepsLogOpen] = useState(false);
  const [stepsInput, setStepsInput] = useState('');

  const [activeCalLogOpen, setActiveCalLogOpen] = useState(false);
  const [activeCalInput, setActiveCalInput] = useState('');

  const [exerciseLogOpen, setExerciseLogOpen] = useState(false);
  const [exerciseDurationInput, setExerciseDurationInput] = useState('');

  const [sleepLogOpen, setSleepLogOpen] = useState(false);
  const [sleepHoursInput, setSleepHoursInput] = useState('');
  const [sleepMinutesInput, setSleepMinutesInput] = useState('');

  const [editGoalsOpen, setEditGoalsOpen] = useState(false);
  const [stepGoalDraft, setStepGoalDraft] = useState(String(stepGoal));
  const [calGoalDraft, setCalGoalDraft] = useState(String(activeCalGoal));
  const [exerciseGoalDraft, setExerciseGoalDraft] = useState(String(exerciseGoalMin));
  const [sleepGoalHoursDraft, setSleepGoalHoursDraft] = useState(String(Math.floor(sleepGoalMin / 60)));

  // ── Profile basics (mocked) ──
  const username = 'getsparkd-jake';
  const memberSince = 'March 2026';
  const streak = 13;
  const consumed = { calories: 1239, protein: 103, carbs: 153, fat: 26 };
  const targets = { calories: 2150, protein: 165, carbs: 215, fat: 65 };

  // ── Derived weight numbers ──
  const currentWeightKg = MOCK_WEIGHT_HISTORY[MOCK_WEIGHT_HISTORY.length - 1].weight;
  const sevenDayAgoKg = MOCK_WEIGHT_HISTORY[MOCK_WEIGHT_HISTORY.length - 8].weight;
  const currentWeight = displayWeight(currentWeightKg);
  const weightDeltaKg = +(currentWeightKg - sevenDayAgoKg).toFixed(2);
  const weightDelta = isImperial
    ? Math.round(kgToLbs(Math.abs(weightDeltaKg)) * 10) / 10 * Math.sign(weightDeltaKg)
    : +weightDeltaKg.toFixed(1);
  const chartData = MOCK_WEIGHT_HISTORY.map((e) => ({
    day: e.day,
    weight: displayWeight(e.weight),
    source: e.source,
  }));
  const targetWeightNum = Number(targetWeight) || 0;
  const togoDisplay = (currentWeight - targetWeightNum).toFixed(1);

  // ── Derived activity numbers ──
  const stepPct = Math.min(100, Math.round((todaySteps / stepGoal) * 100));
  const activeCalPct = Math.min(100, Math.round((todayActiveCal / activeCalGoal) * 100));
  const exercisePct = Math.min(100, Math.round((todayExerciseMin / exerciseGoalMin) * 100));
  const sleepPct = Math.min(100, Math.round((lastNightSleepMin / sleepGoalMin) * 100));
  const sleepHoursDisplay = Math.floor(lastNightSleepMin / 60);
  const sleepMinutesDisplay = lastNightSleepMin % 60;

  // ── Visibility flags ──
  const isIOS = platform === 'ios';
  const showAppleHealthSection = isIOS;
  const healthConnected = isIOS && connectionState === 'full';
  const healthPartial = isIOS && connectionState === 'partial';
  const showActivitySection =
    (isIOS && (healthConnected || healthPartial || manualActivityOn)) ||
    (!isIOS && manualActivityOn);
  const stepsManual = !isIOS || !healthConnected || (healthPartial && !perms.steps);
  const calManual = !isIOS || !healthConnected || (healthPartial && !perms.activeEnergy);
  // Exercise + sleep aren't in perms yet (Phase 2 plugin scope) — always manual-friendly in this mockup
  const exerciseManual = !isIOS || !healthConnected;
  const sleepManual = !isIOS || !healthConnected;

  // Last-updated labels (mock — real impl will read from server timestamps)
  const weightLastUpdated = MOCK_WEIGHT_HISTORY[MOCK_WEIGHT_HISTORY.length - 1].day;
  const sleepLastUpdated = 'Last night';
  const activityLastUpdated = 'Today, ' + new Date().toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

  // Per-metric config used by both the focused (large) card and the grid (small) cards.
  const metricConfig: Record<MetricKey, {
    label: string;
    sectionLabel: string;
    icon: typeof Heart;
    color: string;
    bg: string;
    isManual: boolean;
    chartType: 'area' | 'bar';
    bigValue: React.ReactNode;
    smallValue: React.ReactNode;
    progressPct: number;
    goalLine: string;
    lastUpdated: string;
    history: { day: string; value: number; source: string }[];
    openLog: () => void;
    logLabel: string;
  }> = {
    weight: {
      label: 'Weight',
      sectionLabel: 'Current Weight',
      icon: Scale,
      color: '#2F5D50',
      bg: '#EDF4F2',
      isManual: false,
      chartType: 'area',
      bigValue: (<>{currentWeight}<span className="text-[18px] font-bold text-[#8E8E8E] ml-1">{weightUnit}</span></>),
      smallValue: (<>{currentWeight}<span className="text-[11px] text-[#8E8E8E] ml-0.5">{weightUnit}</span></>),
      progressPct: 0,
      goalLine: targetWeight ? `Target ${targetWeight} ${weightUnit}` : '',
      lastUpdated: `Updated ${weightLastUpdated}`,
      history: MOCK_WEIGHT_HISTORY.map((e) => ({ day: e.day, value: displayWeight(e.weight), source: e.source })),
      openLog: () => { setLogDate('today'); setWeightInput(''); setLogOpen(true); },
      logLabel: 'Log Weight',
    },
    steps: {
      label: 'Steps',
      sectionLabel: "Today's Steps",
      icon: Footprints,
      color: '#B06A4E',
      bg: '#FDF1EC',
      isManual: stepsManual,
      chartType: 'bar',
      bigValue: todaySteps.toLocaleString(),
      smallValue: todaySteps.toLocaleString(),
      progressPct: stepPct,
      goalLine: `${todaySteps.toLocaleString()} / ${stepGoal.toLocaleString()} steps`,
      lastUpdated: activityLastUpdated,
      history: MOCK_STEPS_HISTORY.map((value, i) => ({ day: SHORT_DAYS[i], value, source: stepsManual ? 'manual' : 'healthkit' })),
      openLog: () => { setStepsInput(String(todaySteps)); setStepsLogOpen(true); },
      logLabel: 'Log Steps',
    },
    activeCal: {
      label: 'Active Cal',
      sectionLabel: "Today's Active Calories",
      icon: Flame,
      color: '#8A9A5B',
      bg: '#EEF4E8',
      isManual: calManual,
      chartType: 'bar',
      bigValue: (<>{todayActiveCal}<span className="text-[18px] font-bold text-[#8E8E8E] ml-1">kcal</span></>),
      smallValue: todayActiveCal,
      progressPct: activeCalPct,
      goalLine: `${todayActiveCal} / ${activeCalGoal} kcal`,
      lastUpdated: activityLastUpdated,
      history: MOCK_ACTIVE_CAL_HISTORY.map((value, i) => ({ day: SHORT_DAYS[i], value, source: calManual ? 'manual' : 'healthkit' })),
      openLog: () => { setActiveCalInput(String(todayActiveCal)); setActiveCalLogOpen(true); },
      logLabel: 'Log Active Cal',
    },
    exercise: {
      label: 'Exercise',
      sectionLabel: "Today's Exercise",
      icon: Dumbbell,
      color: '#2F5D50',
      bg: '#EDF4F2',
      isManual: exerciseManual,
      chartType: 'bar',
      bigValue: (<>{todayExerciseMin}<span className="text-[18px] font-bold text-[#8E8E8E] ml-1">min</span></>),
      smallValue: (<>{todayExerciseMin}<span className="text-[11px] text-[#8E8E8E] ml-0.5">m</span></>),
      progressPct: exercisePct,
      goalLine: `${todayExerciseSessions} session${todayExerciseSessions === 1 ? '' : 's'} · ${exerciseGoalMin}m goal`,
      lastUpdated: activityLastUpdated,
      history: MOCK_EXERCISE_HISTORY.map((value, i) => ({ day: SHORT_DAYS[i], value, source: exerciseManual ? 'manual' : 'healthkit' })),
      openLog: () => { setExerciseDurationInput(''); setExerciseLogOpen(true); },
      logLabel: 'Log Exercise',
    },
    sleep: {
      label: 'Sleep',
      sectionLabel: "Last Night's Sleep",
      icon: Timer,
      color: '#6B4F9A',
      bg: '#EEEAF4',
      isManual: sleepManual,
      chartType: 'bar',
      bigValue: (<>{sleepHoursDisplay}<span className="text-[18px] font-bold text-[#8E8E8E] ml-1">h</span>{sleepMinutesDisplay > 0 && (<> {sleepMinutesDisplay}<span className="text-[18px] font-bold text-[#8E8E8E] ml-1">m</span></>)}</>),
      smallValue: (<>{sleepHoursDisplay}<span className="text-[11px] text-[#8E8E8E] ml-0.5">h</span></>),
      progressPct: sleepPct,
      goalLine: `${sleepLastUpdated} · ${Math.floor(sleepGoalMin / 60)}h goal`,
      lastUpdated: sleepLastUpdated,
      history: MOCK_SLEEP_HISTORY.map((value, i) => ({ day: SHORT_DAYS[i], value, source: sleepManual ? 'manual' : 'healthkit' })),
      openLog: () => {
        setSleepHoursInput(String(sleepHoursDisplay));
        setSleepMinutesInput(String(sleepMinutesDisplay));
        setSleepLogOpen(true);
      },
      logLabel: 'Log Sleep',
    },
  };

  const focused = metricConfig[focusedMetric];

  // ── Handlers ──
  const handleApplyActivity = (key: typeof ACTIVITY_OPTIONS[number]['key']) => {
    setActivity(key);
    // Seed goals to new defaults (user can still override)
    const def = ACTIVITY_OPTIONS.find((a) => a.key === key)!;
    setStepGoal(def.stepDefault);
    setActiveCalGoal(def.calDefault);
    setExerciseGoalMin(def.exerciseDefault);
  };

  const handleSaveExercise = () => {
    const parsedDuration = Number(exerciseDurationInput.replace(/[^0-9]/g, ''));
    if (!Number.isFinite(parsedDuration) || parsedDuration <= 0) return;
    setTodayExerciseMin((prev) => prev + parsedDuration);
    setTodayExerciseSessions((prev) => prev + 1);
    setExerciseDurationInput('');
    setExerciseLogOpen(false);
  };

  const handleSaveSleep = () => {
    const h = Number(sleepHoursInput.replace(/[^0-9]/g, '')) || 0;
    const m = Number(sleepMinutesInput.replace(/[^0-9]/g, '')) || 0;
    const total = h * 60 + m;
    if (total <= 0) return;
    setLastNightSleepMin(total);
    setSleepHoursInput('');
    setSleepMinutesInput('');
    setSleepLogOpen(false);
  };

  const handleSaveGoals = () => {
    setStepGoal(Number(stepGoalDraft) || stepGoal);
    setActiveCalGoal(Number(calGoalDraft) || activeCalGoal);
    setExerciseGoalMin(Number(exerciseGoalDraft) || exerciseGoalMin);
    const sleepHours = Number(sleepGoalHoursDraft) || Math.floor(sleepGoalMin / 60);
    setSleepGoalMin(sleepHours * 60);
    setEditGoalsOpen(false);
  };

  return (
    <div className="pb-32 bg-white min-h-screen">
      {/* ── Preview platform switcher (DEV-only visual) ── */}
      <div className="max-w-sm md:max-w-[640px] mx-auto px-4 pt-4">
        <div className="flex items-center justify-between rounded-full border border-dashed border-[#D1C9C0] bg-[#FBFAF8] px-3 py-1.5">
          <span className="text-[9px] font-black uppercase tracking-widest text-[#8E8E8E]">
            Preview as
          </span>
          <div className="flex items-center gap-1">
            {(['ios', 'web'] as Platform[]).map((p) => (
              <button
                key={p}
                onClick={() => setPlatform(p)}
                className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${
                  platform === p ? 'bg-[#111111] text-white' : 'text-[#6B7280]'
                }`}
              >
                {p === 'ios' ? 'iOS App' : 'Web'}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-sm md:max-w-[640px] mx-auto">
        {/* ── Header bar ── */}
        <div className="flex items-center justify-between px-4 pt-6 pb-2">
          <span className="text-[22px] font-black tracking-tight text-[#2F5D50]">
            nutra <span className="text-[#7BA05B]">vida</span>
          </span>
          <div className="flex items-center gap-1">
            <Link
              to="/people/search"
              className="w-9 h-9 rounded-full flex items-center justify-center text-gray-500 hover:bg-gray-100 active:scale-95 transition-transform"
            >
              <Search className="w-5 h-5" />
            </Link>
            <Link
              to="/settings"
              className="w-9 h-9 rounded-full flex items-center justify-center text-gray-500 hover:bg-gray-100 active:scale-95 transition-transform"
            >
              <Settings className="w-5 h-5" />
            </Link>
          </div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={SPRING_SMOOTH}
        >
          {/* ── Avatar + identity (matches existing Profile) ── */}
          <motion.div
            className="flex flex-col items-center px-4 pt-6 pb-5"
            initial="hidden"
            animate="show"
            variants={{ hidden: {}, show: { transition: { staggerChildren: 0.05 } } }}
          >
            <motion.div
              variants={{ hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0 } }}
              transition={SPRING_SMOOTH}
              className="relative"
            >
              <div
                className="w-[86px] h-[86px] rounded-full p-[3px]"
                style={{ background: 'linear-gradient(135deg, #2F5D50 0%, #7A8F6A 50%, #B06A4E 100%)' }}
              >
                <div
                  className="w-full h-full rounded-full flex items-center justify-center border-2 border-white"
                  style={{ backgroundColor: '#2F5D50' }}
                >
                  <span className="text-white font-black text-2xl">J</span>
                </div>
              </div>
            </motion.div>

            <motion.h1
              variants={{ hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0 } }}
              transition={SPRING_SMOOTH}
              className="mt-3 text-[21px] font-black text-[#1A1A1A] tracking-tight"
            >
              @{username}
            </motion.h1>

            <span className="text-[11px] text-[#6B7280] mt-0.5 font-medium">
              Member since {memberSince}
            </span>

            <div className="mt-3 flex items-center gap-2">
              <a
                href="#"
                onClick={(e) => e.preventDefault()}
                className="w-9 h-9 rounded-full bg-[#F5F5F5] border border-[#EDE6DF] flex items-center justify-center active:scale-[0.95] transition-transform"
              >
                <Instagram className="w-4 h-4" style={{ color: '#B06A4E' }} strokeWidth={2} />
              </a>
              <a
                href="#"
                onClick={(e) => e.preventDefault()}
                className="w-9 h-9 rounded-full bg-[#F5F5F5] border border-[#EDE6DF] flex items-center justify-center active:scale-[0.95] transition-transform"
              >
                <Music2 className="w-4 h-4" style={{ color: '#1A1A1A' }} strokeWidth={2} />
              </a>
            </div>

            <StreakBanner streak={streak} />

            <Link
              to="/settings"
              className="mt-4 w-full max-w-[260px] h-11 rounded-full border border-[#EDE6DF] bg-white flex items-center justify-center gap-2 text-[13px] font-bold text-[#1A1A1A] active:bg-[#F5F5F5] transition-colors shadow-sm"
            >
              <SquarePen className="w-4 h-4" />
              Edit profile settings
            </Link>

            {/* ── Today's Nutrition (preserved exactly) ── */}
            <div className="mt-5 w-full px-1">
              <p className="text-[10px] font-black text-[#6B7280] uppercase tracking-widest mb-2">
                Today&apos;s Nutrition
              </p>
              <div className="flex gap-1.5">
                {[
                  { label: 'Calories', current: consumed.calories, target: targets.calories, unit: 'cal', color: '#1A1A1A', bg: '#F5F5F5' },
                  { label: 'Protein',  current: consumed.protein,  target: targets.protein,  unit: 'g',   color: '#2F5D50', bg: '#EDF4F2' },
                  { label: 'Carbs',    current: consumed.carbs,    target: targets.carbs,    unit: 'g',   color: '#B06A4E', bg: '#FDF1EC' },
                  { label: 'Fat',      current: consumed.fat,      target: targets.fat,      unit: 'g',   color: '#8A9A5B', bg: '#EEF4E8' },
                ].map((m) => {
                  const remainingRaw = m.target - m.current;
                  const remaining = Math.max(0, Math.round(remainingRaw));
                  const over = remainingRaw < 0;
                  const pct = m.target > 0 ? Math.min(100, Math.round((m.current / m.target) * 100)) : 0;
                  return (
                    <div
                      key={m.label}
                      className="flex-1 rounded-[14px] px-2 py-3 flex flex-col items-center gap-1.5"
                      style={{ backgroundColor: m.bg }}
                    >
                      <span className="text-[9px] font-black uppercase tracking-widest" style={{ color: m.color, opacity: 0.7 }}>
                        {m.label}
                      </span>
                      <span className="text-[18px] font-black leading-none" style={{ color: m.color }}>
                        {over ? '0' : remaining}{m.unit}
                      </span>
                      <span className="text-[8px] font-black uppercase tracking-widest" style={{ color: m.color, opacity: 0.55 }}>
                        {over ? `${Math.round(Math.abs(remainingRaw))}${m.unit} over` : 'left'}
                      </span>
                      <div className="w-full h-1 rounded-full overflow-hidden" style={{ backgroundColor: m.color + '22' }}>
                        <div className="h-full rounded-full" style={{ backgroundColor: m.color, width: `${pct}%` }} />
                      </div>
                      <span className="text-[10px] font-bold" style={{ color: m.color, opacity: 0.6 }}>
                        {Math.round(m.current)} / {Math.round(m.target)}
                      </span>
                    </div>
                  );
                })}
              </div>
              <p className="mt-2 text-[10px] text-[#6B7280] flex items-center gap-1 px-0.5">
                <Sparkles className="w-3 h-3 text-[#B06A4E]" />
                <span>
                  Targets auto-tune as your weight changes —{' '}
                  <button
                    type="button"
                    onClick={() => document.getElementById('health-goals')?.scrollIntoView({ behavior: 'smooth' })}
                    className="font-bold text-[#2F5D50] active:opacity-60"
                  >
                    edit goals
                  </button>
                </span>
              </p>
            </div>

            {/* ── Apple Health pill (iOS only) ── */}
            {showAppleHealthSection && (
              <div className="mt-4 w-full">
                {connectionState === 'full' && (
                  <div className="w-full rounded-[18px] bg-[#F5F5F5] px-3.5 py-2.5 flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#FF6B6B] to-[#EF6A8A] flex items-center justify-center flex-shrink-0">
                      <Heart className="w-4 h-4 text-white" fill="white" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1">
                        <p className="text-[12px] font-bold text-[#1A1A1A]">Apple Health connected</p>
                        <Check className="w-3 h-3 text-[#2F5D50]" strokeWidth={3} />
                      </div>
                      <p className="text-[10px] text-[#6B7280] truncate">
                        Synced just now · weight, steps, active cal
                      </p>
                    </div>
                    <motion.button
                      whileTap={tap.icon}
                      transition={SPRING_SNAPPY}
                      className="w-8 h-8 rounded-full bg-white flex items-center justify-center flex-shrink-0"
                      aria-label="Sync now"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-[#3A3A3A]" />
                    </motion.button>
                    <Switch
                      checked={true}
                      onCheckedChange={() => setConnectionState('none')}
                      className="ml-1"
                      aria-label="Apple Health"
                    />
                  </div>
                )}

                {connectionState === 'partial' && (
                  <div className="w-full rounded-[18px] bg-[#FFF8E6] border border-[#F0DCA0] px-3.5 py-3">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#FF6B6B] to-[#EF6A8A] flex items-center justify-center flex-shrink-0">
                        <Heart className="w-4 h-4 text-white" fill="white" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1">
                          <p className="text-[12px] font-bold text-[#1A1A1A]">Apple Health · partial access</p>
                          <AlertCircle className="w-3 h-3 text-[#B08800]" />
                        </div>
                        <p className="text-[10px] text-[#6B7280]">
                          Manual entry kicks in for anything not shared
                        </p>
                      </div>
                      <Switch
                        checked={true}
                        onCheckedChange={() => setConnectionState('none')}
                        aria-label="Apple Health"
                      />
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {[
                        { k: 'weight', label: 'Weight', granted: perms.weight },
                        { k: 'steps', label: 'Steps', granted: perms.steps },
                        { k: 'activeEnergy', label: 'Active Cal', granted: perms.activeEnergy },
                      ].map((p) => (
                        <span
                          key={p.k}
                          className={`text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full ${
                            p.granted ? 'bg-[#E8F2EE] text-[#2F5D50]' : 'bg-[#F0EFEC] text-[#8E8E8E]'
                          }`}
                        >
                          {p.granted ? '✓ ' : '✗ '}
                          {p.label}
                        </span>
                      ))}
                    </div>
                    <a
                      href="#"
                      onClick={(e) => e.preventDefault()}
                      className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-[#2F5D50] active:opacity-60"
                    >
                      <ExternalLink className="w-3 h-3" />
                      Open iOS Settings → Health → Nutra Vida
                    </a>
                  </div>
                )}

                {connectionState === 'none' && (
                  <div className="w-full rounded-[18px] bg-[#111111] px-3.5 py-3 flex items-center gap-3 shadow-[0_8px_20px_rgba(0,0,0,0.18)]">
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#FF6B6B] to-[#EF6A8A] flex items-center justify-center flex-shrink-0">
                      <Heart className="w-4 h-4 text-white" fill="white" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[12px] font-bold text-white">Connect Apple Health</p>
                      <p className="text-[10px] text-white/60 truncate">
                        Auto-sync weight, steps & active calories
                      </p>
                    </div>
                    <Switch
                      checked={false}
                      onCheckedChange={() => {
                        setConnectionState('full');
                        setPerms({ weight: true, steps: true, activeEnergy: true });
                      }}
                      aria-label="Apple Health"
                    />
                  </div>
                )}

                <p className="mt-1.5 text-[9px] text-[#8E8E8E] px-1 flex items-center gap-1">
                  <Lock className="w-2.5 h-2.5" />
                  Apple Health values take precedence over manual entries while connected.
                </p>
              </div>
            )}

            {/* ── Web users: manual activity tracking opt-in ── */}
            {!isIOS && (
              <div className="mt-4 w-full rounded-[18px] bg-[#F5F5F5] px-4 py-3 flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center flex-shrink-0">
                  <Footprints className="w-4 h-4 text-[#2F5D50]" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[12px] font-bold text-[#1A1A1A]">Track activity manually</p>
                  <p className="text-[10px] text-[#6B7280] truncate">
                    Log daily steps & active calories yourself
                  </p>
                </div>
                <Switch
                  checked={manualActivityOn}
                  onCheckedChange={setManualActivityOn}
                  aria-label="Manual activity tracking"
                />
              </div>
            )}
          </motion.div>

          {/* ── Health sections ── */}
          <motion.div
            variants={staggerContainer}
            initial="hidden"
            animate="visible"
            className="px-4 space-y-6 pb-2"
          >
            {/* Focused metric hero — content rotates based on which secondary card was tapped */}
            <motion.div variants={{ hidden: { opacity: 0, y: 16 }, visible: { opacity: 1, y: 0, transition: SPRING_SNAPPY } }}>
              <SectionLabel>{focused.sectionLabel}</SectionLabel>
              <div className="rounded-[24px] bg-white border border-[#EDE6DF] shadow-[0_2px_12px_rgba(0,0,0,0.04)] px-5 pt-5 pb-4">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-baseline gap-1">
                      <p className="text-[44px] font-black text-[#1A1A1A] leading-none tracking-tight">
                        {focused.bigValue}
                      </p>
                    </div>
                    <p className="text-[11px] text-[#6B7280] mt-2 flex items-center gap-1">
                      <Clock className="w-2.5 h-2.5" />
                      {focused.lastUpdated}
                    </p>
                    {focused.goalLine && (
                      <p className="text-[11px] text-[#6B7280] mt-0.5">
                        {focusedMetric === 'weight' ? `${focused.goalLine} · ${togoDisplay} ${weightUnit} to go` : focused.goalLine}
                      </p>
                    )}
                  </div>

                  {/* Trend / progress pill */}
                  {focusedMetric === 'weight' ? (
                    <div className={`flex items-center gap-1 px-2.5 py-1 rounded-full ${weightDelta < 0 ? 'bg-[#EDF4F2]' : weightDelta > 0 ? 'bg-[#FDF1EC]' : 'bg-[#F5F5F5]'}`}>
                      {weightDelta < 0 ? <TrendingDown className="w-3 h-3 text-[#2F5D50]" strokeWidth={2.5} /> : weightDelta > 0 ? <TrendingUp className="w-3 h-3 text-[#B06A4E]" strokeWidth={2.5} /> : null}
                      <span className={`text-[10px] font-black ${weightDelta < 0 ? 'text-[#2F5D50]' : weightDelta > 0 ? 'text-[#B06A4E]' : 'text-[#6B7280]'}`}>
                        {weightDelta > 0 ? '+' : ''}{weightDelta} {weightUnit}/wk
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1 px-2.5 py-1 rounded-full" style={{ backgroundColor: focused.bg }}>
                      <span className="text-[10px] font-black" style={{ color: focused.color }}>
                        {focused.progressPct}% of goal
                      </span>
                    </div>
                  )}
                </div>

                {/* Chart — Area for weight, Bar for activity metrics */}
                <div className="mt-2 -mx-2" style={{ height: 100 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    {focused.chartType === 'area' ? (
                      <AreaChart data={chartData} margin={{ top: 6, right: 8, bottom: 0, left: 8 }}>
                        <defs>
                          <linearGradient id="weightGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={focused.color} stopOpacity={0.22} />
                            <stop offset="100%" stopColor={focused.color} stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <XAxis dataKey="day" hide />
                        <YAxis hide domain={['dataMin - 0.5', 'dataMax + 0.5']} />
                        <Tooltip
                          contentStyle={{ borderRadius: 12, border: '1px solid #EDE6DF', boxShadow: '0 8px 18px rgba(26,26,26,0.08)', fontSize: 12 }}
                          labelStyle={{ color: '#6B7280', fontWeight: 600 }}
                          formatter={(value: number) => [`${value} ${weightUnit}`, focused.label]}
                        />
                        <Area type="monotone" dataKey="weight" stroke={focused.color} strokeWidth={2.5} fill="url(#weightGrad)" dot={{ r: 0 }} activeDot={{ r: 5, fill: focused.color, stroke: 'white', strokeWidth: 2 }} />
                      </AreaChart>
                    ) : (
                      <BarChart data={focused.history} margin={{ top: 6, right: 8, bottom: 0, left: 8 }}>
                        <CartesianGrid strokeDasharray="2 4" stroke="#EDE6DF" vertical={false} />
                        <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#8E8E8E' }} />
                        <YAxis hide />
                        <Tooltip
                          contentStyle={{ borderRadius: 12, border: '1px solid #EDE6DF', boxShadow: '0 8px 18px rgba(26,26,26,0.08)', fontSize: 12 }}
                          labelStyle={{ color: '#6B7280', fontWeight: 600 }}
                          formatter={(value: number) => [value.toLocaleString(), focused.label]}
                        />
                        <Bar dataKey="value" radius={[6, 6, 0, 0]} fill={focused.color} />
                      </BarChart>
                    )}
                  </ResponsiveContainer>
                </div>

                {/* Prominent Log [Metric] CTA */}
                <motion.button
                  whileTap={tap.button}
                  transition={SPRING_SNAPPY}
                  onClick={focused.openLog}
                  className="w-full mt-2 h-[48px] rounded-full bg-[#111111] text-white text-[14px] font-bold flex items-center justify-center gap-2 shadow-[0_10px_24px_rgba(0,0,0,0.18)]"
                >
                  <Plus className="w-4 h-4" strokeWidth={3} />
                  {focused.logLabel}
                </motion.button>

                {/* Recent entries */}
                <div className="mt-3 pt-3 border-t border-[#F0EFEC] space-y-1.5">
                  {focused.history.slice(-3).reverse().map((entry, i) => (
                    <div key={i} className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-[12px] font-bold text-[#1A1A1A]">{entry.day}</span>
                        <span
                          className={`text-[8px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded ${
                            entry.source === 'healthkit'
                              ? 'bg-[#FFEEF1] text-[#EF6A8A]'
                              : 'bg-[#F0EFEC] text-[#8E8E8E]'
                          }`}
                        >
                          {entry.source === 'healthkit' ? 'Health' : 'Manual'}
                        </span>
                      </div>
                      <span className="text-[13px] font-bold text-[#1A1A1A]">
                        {entry.value.toLocaleString()}
                        {focusedMetric === 'weight' && <span className="text-[10px] font-semibold text-[#8E8E8E] ml-0.5">{weightUnit}</span>}
                        {focusedMetric === 'exercise' && <span className="text-[10px] font-semibold text-[#8E8E8E] ml-0.5">min</span>}
                        {focusedMetric === 'activeCal' && <span className="text-[10px] font-semibold text-[#8E8E8E] ml-0.5">kcal</span>}
                        {focusedMetric === 'sleep' && <span className="text-[10px] font-semibold text-[#8E8E8E] ml-0.5">min</span>}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Drill-in to the full analytics page for this metric */}
                <button
                  type="button"
                  onClick={() => navigate(`/metrics-preview?metric=${focusedMetric}`)}
                  className="w-full mt-3 pt-3 border-t border-[#F0EFEC] text-[11px] font-black uppercase tracking-widest text-[#2F5D50] active:opacity-60 flex items-center justify-center gap-1"
                >
                  View detailed metrics
                  <span className="text-[14px] leading-none">→</span>
                </button>
              </div>
            </motion.div>

            {/* Secondary metrics — the 4 metrics not currently focused. Tap any card to swap focus. */}
            {showActivitySection && (
              <motion.div variants={{ hidden: { opacity: 0, y: 16 }, visible: { opacity: 1, y: 0, transition: SPRING_SNAPPY } }}>
                <SectionLabel
                  action={
                    <button
                      type="button"
                      onClick={() => {
                        setStepGoalDraft(String(stepGoal));
                        setCalGoalDraft(String(activeCalGoal));
                        setEditGoalsOpen(true);
                      }}
                      className="text-[10px] font-black uppercase tracking-widest text-[#2F5D50] active:opacity-60"
                    >
                      Edit goals
                    </button>
                  }
                >
                  Today&apos;s Metrics
                </SectionLabel>
                <div className="grid grid-cols-2 gap-1.5">
                  {secondaryOrder.map((key) => {
                    const m = metricConfig[key];
                    const Icon = m.icon;
                    return (
                      <motion.div
                        key={key}
                        whileTap={tap.button}
                        transition={SPRING_SNAPPY}
                        onClick={() => swapFocusTo(key)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') swapFocusTo(key); }}
                        className="rounded-[14px] px-3 py-3 flex flex-col items-center gap-1.5 relative cursor-pointer active:opacity-90"
                        style={{ backgroundColor: m.bg }}
                      >
                        {m.isManual && (
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); m.openLog(); }}
                            className="absolute top-2 right-2 w-6 h-6 rounded-full bg-white/80 flex items-center justify-center active:scale-95 transition-transform"
                            aria-label={`Log ${m.label}`}
                          >
                            <SquarePen className="w-3 h-3" style={{ color: m.color }} />
                          </button>
                        )}
                        <div className="flex items-center gap-1">
                          <Icon className="w-3 h-3" style={{ color: m.color }} />
                          <span className="text-[9px] font-black uppercase tracking-widest opacity-70" style={{ color: m.color }}>
                            {m.label}
                          </span>
                        </div>
                        <span className="text-[20px] font-black leading-none" style={{ color: m.color }}>
                          {m.smallValue}
                        </span>
                        <div className="w-full h-1 rounded-full overflow-hidden" style={{ backgroundColor: `${m.color}22` }}>
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${m.progressPct}%` }}
                            transition={SPRING_SMOOTH}
                            className="h-full rounded-full"
                            style={{ backgroundColor: m.color }}
                          />
                        </div>
                        <span className="text-[10px] font-bold opacity-60" style={{ color: m.color }}>
                          {m.goalLine}
                        </span>
                        {m.isManual && (
                          <span className="text-[8px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded bg-white/70 text-[#8E8E8E]">
                            Manual
                          </span>
                        )}
                      </motion.div>
                    );
                  })}
                </div>
                <p className="mt-2 text-[10px] text-[#6B7280] flex items-center gap-1 px-1">
                  <Clock className="w-2.5 h-2.5" />
                  Tap any card to swap with the focused metric · Daily history preserved
                </p>
              </motion.div>
            )}

            {/* Goals */}
            <motion.div
              id="health-goals"
              variants={{ hidden: { opacity: 0, y: 16 }, visible: { opacity: 1, y: 0, transition: SPRING_SNAPPY } }}
            >
              <SectionLabel>Your Goal</SectionLabel>
              <div className="grid grid-cols-3 gap-2">
                {GOAL_OPTIONS.map(({ key, emoji, label }) => {
                  const selected = goal === key;
                  return (
                    <motion.button
                      key={key}
                      whileTap={tap.button}
                      transition={SPRING_SNAPPY}
                      onClick={() => setGoal(key)}
                      className={`rounded-[18px] px-2 py-3.5 transition-colors flex flex-col items-center text-center ${
                        selected ? 'bg-[#111111] shadow-[0_8px_20px_rgba(0,0,0,0.18)]' : 'bg-[#F5F5F5]'
                      }`}
                    >
                      <span className="text-[24px] leading-none">{emoji}</span>
                      <p className={`text-[11px] font-black leading-tight mt-1.5 ${selected ? 'text-white' : 'text-[#1A1A1A]'}`}>
                        {label}
                      </p>
                    </motion.button>
                  );
                })}
              </div>
            </motion.div>

            {/* Activity Level */}
            <motion.div variants={{ hidden: { opacity: 0, y: 16 }, visible: { opacity: 1, y: 0, transition: SPRING_SNAPPY } }}>
              <SectionLabel>Activity Level</SectionLabel>
              <div className="rounded-[18px] bg-[#F5F5F5] divide-y divide-white/80">
                {ACTIVITY_OPTIONS.map(({ key, label, hint }) => {
                  const selected = activity === key;
                  return (
                    <motion.button
                      key={key}
                      whileTap={tap.button}
                      transition={SPRING_SNAPPY}
                      onClick={() => handleApplyActivity(key)}
                      className="w-full flex items-center justify-between px-4 py-3 first:rounded-t-[18px] last:rounded-b-[18px]"
                    >
                      <div className="text-left">
                        <p className="text-[13px] font-bold text-[#1A1A1A]">{label}</p>
                        <p className="text-[10px] text-[#6B7280]">{hint}</p>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-full flex items-center justify-center transition-colors ${
                          selected ? 'bg-[#2F5D50] shadow-[0_4px_10px_rgba(47,93,80,0.30)]' : 'bg-white'
                        }`}
                      >
                        {selected && <Check className="w-3 h-3 text-white" strokeWidth={3} />}
                      </div>
                    </motion.button>
                  );
                })}
              </div>
              <p className="mt-1.5 text-[10px] text-[#6B7280] px-1">
                Changing this seeds default step & active calorie goals — you can still override them.
              </p>
            </motion.div>

            {/* Target weight */}
            <motion.div variants={{ hidden: { opacity: 0, y: 16 }, visible: { opacity: 1, y: 0, transition: SPRING_SNAPPY } }}>
              <SectionLabel>Target Weight</SectionLabel>
              <div className="rounded-[18px] bg-[#F5F5F5] px-4 py-3 flex items-center gap-2.5">
                <Scale className="w-4 h-4 text-[#2F5D50] flex-shrink-0" />
                <Input
                  value={targetWeight}
                  onChange={(e) => setTargetWeight(e.target.value)}
                  inputMode="decimal"
                  className="flex-1 border-0 bg-transparent text-[16px] font-bold text-[#1A1A1A] focus-visible:ring-0 focus-visible:ring-offset-0 p-0 h-auto"
                />
                <span className="text-[13px] font-bold text-[#8E8E8E]">{weightUnit}</span>
              </div>
            </motion.div>

            {/* Save button */}
            <motion.div variants={{ hidden: { opacity: 0, y: 16 }, visible: { opacity: 1, y: 0, transition: SPRING_SNAPPY } }}>
              <motion.button
                whileTap={tap.button}
                transition={SPRING_SNAPPY}
                className="w-full h-[50px] rounded-full bg-[#2F5D50] text-white text-[14px] font-bold shadow-[0_10px_24px_rgba(47,93,80,0.28)]"
              >
                Save goals
              </motion.button>
              <p className="mt-2 text-center text-[10px] text-[#6B7280] flex items-center justify-center gap-1">
                <Lock className="w-3 h-3" />
                Health data is private — never shown publicly.
              </p>
            </motion.div>
          </motion.div>

          {/* ── Tabs ── */}
          <div className="sticky top-0 z-10 bg-white border-b border-[#EDE6DF] mt-6">
            <div className="flex px-4 gap-1">
              {TABS.map((t) => (
                <motion.button
                  whileTap={{ scale: 0.98 }}
                  transition={SPRING_SNAPPY}
                  key={t}
                  type="button"
                  onClick={() => setActiveTab(t)}
                  className={`flex-1 py-3.5 text-[13px] font-bold transition-all relative ${
                    activeTab === t ? 'text-[#2F5D50]' : 'text-[#6B7280]'
                  }`}
                >
                  {t}
                  {activeTab === t && (
                    <motion.span
                      layoutId="health-mockup-tab-indicator"
                      transition={SPRING_SNAPPY}
                      className="absolute bottom-0 left-2 right-2 h-[2.5px] bg-[#2F5D50] rounded-full"
                    />
                  )}
                </motion.button>
              ))}
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={SPRING_SMOOTH}
              className="px-3 pt-6"
            >
              {activeTab === 'Posts' && <EmptyState label="No posts yet" icon="post" />}
              {activeTab === 'Recipes' && <EmptyState label="No recipes yet" icon="recipe" />}
            </motion.div>
          </AnimatePresence>
        </motion.div>
      </div>

      {/* ─── Log weight dialog ───────────────────────────────────────────── */}
      <Dialog open={logOpen} onOpenChange={setLogOpen}>
        <DialogContent className="rounded-[24px] border-0 max-w-sm p-6">
          <DialogHeader>
            <DialogTitle className="text-[22px] font-black text-[#1A1A1A] tracking-tight">
              Log Weight
            </DialogTitle>
            <DialogDescription className="text-[#6B7280] text-[12px]">
              Manual entries blend with Apple Health in your trend.
            </DialogDescription>
          </DialogHeader>

          {/* Date chips */}
          <div className="flex gap-1.5 mt-1">
            {(['today', 'yesterday', 'other'] as LogDate[]).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setLogDate(d)}
                className={`flex-1 px-3 py-2 rounded-full text-[11px] font-black uppercase tracking-widest transition-colors ${
                  logDate === d ? 'bg-[#111111] text-white' : 'bg-[#F5F5F5] text-[#6B7280]'
                }`}
              >
                {d === 'today' ? 'Today' : d === 'yesterday' ? 'Yesterday' : 'Other'}
              </button>
            ))}
          </div>
          {logDate === 'other' && (
            <div className="mt-2 rounded-[14px] bg-[#F5F5F5] px-3 py-2 flex items-center gap-2">
              <CalendarIcon className="w-4 h-4 text-[#6B7280]" />
              <input
                type="date"
                value={customDate}
                onChange={(e) => setCustomDate(e.target.value)}
                className="flex-1 bg-transparent text-[13px] font-bold text-[#1A1A1A] focus:outline-none"
              />
            </div>
          )}

          <div className="py-2">
            <div className="rounded-[18px] bg-[#F5F5F5] px-4 py-3.5 flex items-center gap-2.5">
              <Scale className="w-5 h-5 text-[#2F5D50] flex-shrink-0" />
              <Input
                value={weightInput}
                onChange={(e) => setWeightInput(e.target.value)}
                inputMode="decimal"
                placeholder={String(currentWeight)}
                autoFocus
                className="flex-1 border-0 bg-transparent text-[22px] font-black text-[#1A1A1A] focus-visible:ring-0 focus-visible:ring-offset-0 p-0 h-auto placeholder:text-[#C7C5C0]"
              />
              <span className="text-[14px] font-bold text-[#8E8E8E]">{weightUnit}</span>
            </div>
            <div className="mt-3 flex items-center gap-1.5">
              <Sparkles className="w-3 h-3 text-[#B06A4E]" />
              <p className="text-[10px] text-[#6B7280]">
                Calories and macros recalculate automatically.
              </p>
            </div>
          </div>
          <DialogFooter className="flex gap-2 mt-2">
            <Button
              variant="outline"
              onClick={() => setLogOpen(false)}
              className="flex-1 rounded-full h-[44px] border-[#EDE6DF] text-[#3A3A3A] font-bold"
            >
              Cancel
            </Button>
            <motion.div whileTap={tap.button} transition={SPRING_SNAPPY} className="flex-1">
              <Button
                onClick={() => setLogOpen(false)}
                className="w-full rounded-full h-[44px] bg-[#111111] hover:bg-[#000] text-white font-bold shadow-[0_10px_24px_rgba(0,0,0,0.18)]"
              >
                Save
              </Button>
            </motion.div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Log steps dialog ────────────────────────────────────────────── */}
      <Dialog open={stepsLogOpen} onOpenChange={setStepsLogOpen}>
        <DialogContent className="rounded-[24px] border-0 max-w-sm p-6">
          <DialogHeader>
            <DialogTitle className="text-[22px] font-black text-[#1A1A1A] tracking-tight">
              Today&apos;s Steps
            </DialogTitle>
            <DialogDescription className="text-[#6B7280] text-[12px]">
              Update your step count for today.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <div className="rounded-[18px] bg-[#FDF1EC] px-4 py-3.5 flex items-center gap-2.5">
              <Footprints className="w-5 h-5 text-[#B06A4E] flex-shrink-0" />
              <Input
                value={stepsInput}
                onChange={(e) => setStepsInput(e.target.value.replace(/[^0-9]/g, ''))}
                inputMode="numeric"
                placeholder="0"
                autoFocus
                className="flex-1 border-0 bg-transparent text-[22px] font-black text-[#B06A4E] focus-visible:ring-0 focus-visible:ring-offset-0 p-0 h-auto placeholder:text-[#C7C5C0]"
              />
              <span className="text-[14px] font-bold text-[#B06A4E] opacity-60">steps</span>
            </div>
            <p className="mt-2 text-[10px] text-[#6B7280]">
              Goal: {stepGoal.toLocaleString()} steps/day
            </p>
          </div>
          <DialogFooter className="flex gap-2 mt-2">
            <Button
              variant="outline"
              onClick={() => setStepsLogOpen(false)}
              className="flex-1 rounded-full h-[44px] border-[#EDE6DF] text-[#3A3A3A] font-bold"
            >
              Cancel
            </Button>
            <motion.div whileTap={tap.button} transition={SPRING_SNAPPY} className="flex-1">
              <Button
                onClick={() => {
                  setTodaySteps(Number(stepsInput) || 0);
                  setStepsLogOpen(false);
                }}
                className="w-full rounded-full h-[44px] bg-[#111111] hover:bg-[#000] text-white font-bold shadow-[0_10px_24px_rgba(0,0,0,0.18)]"
              >
                Save
              </Button>
            </motion.div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Log active cal dialog ───────────────────────────────────────── */}
      <Dialog open={activeCalLogOpen} onOpenChange={setActiveCalLogOpen}>
        <DialogContent className="rounded-[24px] border-0 max-w-sm p-6">
          <DialogHeader>
            <DialogTitle className="text-[22px] font-black text-[#1A1A1A] tracking-tight">
              Today&apos;s Active Calories
            </DialogTitle>
            <DialogDescription className="text-[#6B7280] text-[12px]">
              Calories burned through movement today.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <div className="rounded-[18px] bg-[#EEF4E8] px-4 py-3.5 flex items-center gap-2.5">
              <Flame className="w-5 h-5 text-[#8A9A5B] flex-shrink-0" />
              <Input
                value={activeCalInput}
                onChange={(e) => setActiveCalInput(e.target.value.replace(/[^0-9]/g, ''))}
                inputMode="numeric"
                placeholder="0"
                autoFocus
                className="flex-1 border-0 bg-transparent text-[22px] font-black text-[#8A9A5B] focus-visible:ring-0 focus-visible:ring-offset-0 p-0 h-auto placeholder:text-[#C7C5C0]"
              />
              <span className="text-[14px] font-bold text-[#8A9A5B] opacity-60">kcal</span>
            </div>
            <p className="mt-2 text-[10px] text-[#6B7280]">
              Goal: {activeCalGoal} kcal/day
            </p>
          </div>
          <DialogFooter className="flex gap-2 mt-2">
            <Button
              variant="outline"
              onClick={() => setActiveCalLogOpen(false)}
              className="flex-1 rounded-full h-[44px] border-[#EDE6DF] text-[#3A3A3A] font-bold"
            >
              Cancel
            </Button>
            <motion.div whileTap={tap.button} transition={SPRING_SNAPPY} className="flex-1">
              <Button
                onClick={() => {
                  setTodayActiveCal(Number(activeCalInput) || 0);
                  setActiveCalLogOpen(false);
                }}
                className="w-full rounded-full h-[44px] bg-[#111111] hover:bg-[#000] text-white font-bold shadow-[0_10px_24px_rgba(0,0,0,0.18)]"
              >
                Save
              </Button>
            </motion.div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Edit activity goals dialog ──────────────────────────────────── */}
      <Dialog open={editGoalsOpen} onOpenChange={setEditGoalsOpen}>
        <DialogContent className="rounded-[24px] border-0 max-w-sm p-6">
          <DialogHeader>
            <DialogTitle className="text-[22px] font-black text-[#1A1A1A] tracking-tight">
              Activity Goals
            </DialogTitle>
            <DialogDescription className="text-[#6B7280] text-[12px]">
              Defaults are seeded from your activity level. Override here.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2 space-y-3">
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-[#6B7280] mb-1.5">
                Daily Steps
              </p>
              <div className="rounded-[18px] bg-[#FDF1EC] px-4 py-3 flex items-center gap-2.5">
                <Footprints className="w-5 h-5 text-[#B06A4E] flex-shrink-0" />
                <Input
                  value={stepGoalDraft}
                  onChange={(e) => setStepGoalDraft(e.target.value.replace(/[^0-9]/g, ''))}
                  inputMode="numeric"
                  className="flex-1 border-0 bg-transparent text-[18px] font-black text-[#B06A4E] focus-visible:ring-0 focus-visible:ring-offset-0 p-0 h-auto"
                />
                <span className="text-[12px] font-bold text-[#B06A4E] opacity-60">steps</span>
              </div>
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-[#6B7280] mb-1.5">
                Daily Active Calories
              </p>
              <div className="rounded-[18px] bg-[#EEF4E8] px-4 py-3 flex items-center gap-2.5">
                <Flame className="w-5 h-5 text-[#8A9A5B] flex-shrink-0" />
                <Input
                  value={calGoalDraft}
                  onChange={(e) => setCalGoalDraft(e.target.value.replace(/[^0-9]/g, ''))}
                  inputMode="numeric"
                  className="flex-1 border-0 bg-transparent text-[18px] font-black text-[#8A9A5B] focus-visible:ring-0 focus-visible:ring-offset-0 p-0 h-auto"
                />
                <span className="text-[12px] font-bold text-[#8A9A5B] opacity-60">kcal</span>
              </div>
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-[#6B7280] mb-1.5">
                Daily Exercise (minutes)
              </p>
              <div className="rounded-[18px] bg-[#EDF4F2] px-4 py-3 flex items-center gap-2.5">
                <Dumbbell className="w-5 h-5 text-[#2F5D50] flex-shrink-0" />
                <Input
                  value={exerciseGoalDraft}
                  onChange={(e) => setExerciseGoalDraft(e.target.value.replace(/[^0-9]/g, ''))}
                  inputMode="numeric"
                  className="flex-1 border-0 bg-transparent text-[18px] font-black text-[#2F5D50] focus-visible:ring-0 focus-visible:ring-offset-0 p-0 h-auto"
                />
                <span className="text-[12px] font-bold text-[#2F5D50] opacity-60">min</span>
              </div>
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-[#6B7280] mb-1.5">
                Sleep Goal (hours)
              </p>
              <div className="rounded-[18px] bg-[#EEEAF4] px-4 py-3 flex items-center gap-2.5">
                <Timer className="w-5 h-5 text-[#6B4F9A] flex-shrink-0" />
                <Input
                  value={sleepGoalHoursDraft}
                  onChange={(e) => setSleepGoalHoursDraft(e.target.value.replace(/[^0-9]/g, ''))}
                  inputMode="numeric"
                  className="flex-1 border-0 bg-transparent text-[18px] font-black text-[#6B4F9A] focus-visible:ring-0 focus-visible:ring-offset-0 p-0 h-auto"
                />
                <span className="text-[12px] font-bold text-[#6B4F9A] opacity-60">h</span>
              </div>
            </div>
          </div>
          <DialogFooter className="flex gap-2 mt-2">
            <Button
              variant="outline"
              onClick={() => setEditGoalsOpen(false)}
              className="flex-1 rounded-full h-[44px] border-[#EDE6DF] text-[#3A3A3A] font-bold"
            >
              Cancel
            </Button>
            <motion.div whileTap={tap.button} transition={SPRING_SNAPPY} className="flex-1">
              <Button
                onClick={handleSaveGoals}
                className="w-full rounded-full h-[44px] bg-[#2F5D50] hover:bg-[#274E43] text-white font-bold shadow-[0_10px_24px_rgba(47,93,80,0.28)]"
              >
                Save goals
              </Button>
            </motion.div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Log exercise session dialog ────────────────────────────────── */}
      <Dialog open={exerciseLogOpen} onOpenChange={setExerciseLogOpen}>
        <DialogContent className="rounded-[24px] border-0 max-w-sm p-6">
          <DialogHeader>
            <DialogTitle className="text-[22px] font-black text-[#1A1A1A] tracking-tight">
              Log Exercise Session
            </DialogTitle>
            <DialogDescription className="text-[#6B7280] text-[12px]">
              Just the duration — we don't need to know the type.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <div className="rounded-[18px] bg-[#EDF4F2] px-4 py-3.5 flex items-center gap-2.5">
              <Dumbbell className="w-5 h-5 text-[#2F5D50] flex-shrink-0" />
              <Input
                value={exerciseDurationInput}
                onChange={(e) => setExerciseDurationInput(e.target.value.replace(/[^0-9]/g, ''))}
                inputMode="numeric"
                placeholder="30"
                autoFocus
                className="flex-1 border-0 bg-transparent text-[22px] font-black text-[#2F5D50] focus-visible:ring-0 focus-visible:ring-offset-0 p-0 h-auto placeholder:text-[#C7C5C0]"
              />
              <span className="text-[14px] font-bold text-[#2F5D50] opacity-60">min</span>
            </div>
            <p className="mt-2 text-[10px] text-[#6B7280]">
              Added to today's total. Sessions: {todayExerciseSessions} → {todayExerciseSessions + 1}
            </p>
          </div>
          <DialogFooter className="flex gap-2 mt-2">
            <Button
              variant="outline"
              onClick={() => setExerciseLogOpen(false)}
              className="flex-1 rounded-full h-[44px] border-[#EDE6DF] text-[#3A3A3A] font-bold"
            >
              Cancel
            </Button>
            <motion.div whileTap={tap.button} transition={SPRING_SNAPPY} className="flex-1">
              <Button
                onClick={handleSaveExercise}
                className="w-full rounded-full h-[44px] bg-[#2F5D50] hover:bg-[#274E43] text-white font-bold shadow-[0_10px_24px_rgba(47,93,80,0.28)]"
              >
                Save
              </Button>
            </motion.div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Log sleep dialog ───────────────────────────────────────────── */}
      <Dialog open={sleepLogOpen} onOpenChange={setSleepLogOpen}>
        <DialogContent className="rounded-[24px] border-0 max-w-sm p-6">
          <DialogHeader>
            <DialogTitle className="text-[22px] font-black text-[#1A1A1A] tracking-tight">
              Log Last Night's Sleep
            </DialogTitle>
            <DialogDescription className="text-[#6B7280] text-[12px]">
              Total time asleep.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <div className="rounded-[18px] bg-[#EEEAF4] px-4 py-3.5 flex items-center gap-2.5">
              <Timer className="w-5 h-5 text-[#6B4F9A] flex-shrink-0" />
              <Input
                value={sleepHoursInput}
                onChange={(e) => setSleepHoursInput(e.target.value.replace(/[^0-9]/g, ''))}
                inputMode="numeric"
                placeholder="7"
                autoFocus
                className="flex-1 border-0 bg-transparent text-[22px] font-black text-[#6B4F9A] focus-visible:ring-0 focus-visible:ring-offset-0 p-0 h-auto placeholder:text-[#C7C5C0]"
              />
              <span className="text-[14px] font-bold text-[#6B4F9A] opacity-60 mx-1">h</span>
              <Input
                value={sleepMinutesInput}
                onChange={(e) => setSleepMinutesInput(e.target.value.replace(/[^0-9]/g, ''))}
                inputMode="numeric"
                placeholder="30"
                className="flex-1 border-0 bg-transparent text-[22px] font-black text-[#6B4F9A] focus-visible:ring-0 focus-visible:ring-offset-0 p-0 h-auto placeholder:text-[#C7C5C0]"
              />
              <span className="text-[14px] font-bold text-[#6B4F9A] opacity-60">m</span>
            </div>
            <p className="mt-2 text-[10px] text-[#6B7280]">
              Goal: {Math.floor(sleepGoalMin / 60)}h / night
            </p>
          </div>
          <DialogFooter className="flex gap-2 mt-2">
            <Button
              variant="outline"
              onClick={() => setSleepLogOpen(false)}
              className="flex-1 rounded-full h-[44px] border-[#EDE6DF] text-[#3A3A3A] font-bold"
            >
              Cancel
            </Button>
            <motion.div whileTap={tap.button} transition={SPRING_SNAPPY} className="flex-1">
              <Button
                onClick={handleSaveSleep}
                className="w-full rounded-full h-[44px] bg-[#6B4F9A] hover:bg-[#5A4083] text-white font-bold shadow-[0_10px_24px_rgba(107,79,154,0.28)]"
              >
                Save
              </Button>
            </motion.div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
