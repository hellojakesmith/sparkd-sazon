import { useState, useEffect, useRef } from 'react';
import { Sparkles, Users, BookOpen, Trophy, UtensilsCrossed } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { AISuggestionCard } from '../components/AISuggestionCard';
import { animate, motion, useMotionValue, useScroll, useSpring, useTransform } from 'motion/react';
import { spring, tap, useMotionPreferences } from '../lib/motion';
import { useTranslation } from 'react-i18next';
import { aiService } from '../services/aiService';
import { streakService, type StreakData } from '../services/userService';
import { EmptyState } from '../components/EmptyState';

// ─── Greeting helper ──────────────────────────────────────────────────────────
function getGreeting() {
  const h = new Date().getHours();
  if (h >= 5  && h < 12) return 'Good morning';
  if (h >= 12 && h < 17) return 'Good afternoon';
  if (h >= 17 && h < 22) return 'Good evening';
  return 'Good night';
}

// ─── Tinted macro stat tile ───────────────────────────────────────────────────
function MacroTile({ color, bg, label, current, target, reduceMotion, index }: {
  color: string; bg: string; label: string; current: number; target: number; reduceMotion: boolean; index: number;
}) {
  const pct = Math.min(100, Math.round((current / target) * 100));
  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 8, scale: 0.93 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', damping: 22, stiffness: 320, delay: reduceMotion ? 0 : 0.5 + index * 0.07 }}
      whileTap={reduceMotion ? undefined : { scale: 0.96 }}
      className="flex-1 rounded-[14px] px-2 py-3 flex flex-col items-center gap-1.5"
      style={{ backgroundColor: bg }}
    >
      <span className="text-[9px] font-black uppercase tracking-widest" style={{ color, opacity: 0.7 }}>{label}</span>
      <span className="text-[20px] font-black leading-none" style={{ color }}>{Math.round(current)}g</span>
      <div className="w-full h-1 rounded-full overflow-hidden" style={{ backgroundColor: color + '22' }}>
        <motion.div
          className="h-full rounded-full origin-left"
          style={{ backgroundColor: color }}
          initial={reduceMotion ? false : { scaleX: 0 }}
          animate={{ scaleX: pct / 100 }}
          transition={{ type: 'spring', damping: 28, stiffness: 180, delay: reduceMotion ? 0 : 0.6 + index * 0.07 }}
        />
      </div>
      <span className="text-[10px] font-bold" style={{ color, opacity: 0.6 }}>{pct}%</span>
    </motion.div>
  );
}

// ─── Concentric ring chart ────────────────────────────────────────────────────
function MacroRingChart({ consumed, targets, reduceMotion }: {
  consumed: { calories: number; protein: number; carbs: number; fat: number; fiber: number };
  targets: { calories: number; protein: number; carbs: number; fat: number; fiber: number };
  reduceMotion: boolean;
}) {
  const SIZE = 200;
  const C    = SIZE / 2;

  const rings = [
    { key: 'protein' as const, label: 'Protein', r: 80, width: 13, color: '#2F5D50', track: '#2F5D5012', bg: '#EDF4F2' },
    { key: 'carbs'   as const, label: 'Carbs',   r: 61, width: 13, color: '#B06A4E', track: '#B06A4E12', bg: '#FDF1EC' },
    { key: 'fat'     as const, label: 'Fat',      r: 42, width: 13, color: '#8A9A5B', track: '#8A9A5B12', bg: '#EEF4E8' },
    { key: 'fiber'   as const, label: 'Fiber',    r: 23, width: 11, color: '#8A6B3F', track: '#8A6B3F12', bg: '#F3EDE1' },
  ];

  const calPct       = Math.min(1, consumed.calories / (targets.calories || 1));
  const calRemaining = Math.max(0, targets.calories - Math.round(consumed.calories));
  const animatedCalories = useMotionValue(reduceMotion ? consumed.calories : 0);
  const [displayCalories, setDisplayCalories] = useState(() => Math.round(consumed.calories));
  const hasAnimatedRef = useRef(false);

  useEffect(() => {
    if (reduceMotion) {
      animatedCalories.set(consumed.calories);
      setDisplayCalories(Math.round(consumed.calories));
      return;
    }

    if (!hasAnimatedRef.current) {
      hasAnimatedRef.current = true;
      const controls = animate(animatedCalories, consumed.calories, {
        duration: 1.1,
        ease: [0.25, 0.46, 0.45, 0.94],
        onUpdate: (latest) => setDisplayCalories(Math.round(latest)),
      });
      return () => controls.stop();
    }

    animatedCalories.set(consumed.calories);
    setDisplayCalories(Math.round(consumed.calories));
  }, [animatedCalories, consumed.calories, reduceMotion]);

  return (
    <div className="flex flex-col items-center gap-5">
      {/* SVG rings */}
      <div className="relative" style={{ width: SIZE, height: SIZE }}>
        <svg
          width={SIZE}
          height={SIZE}
          style={{ transform: 'rotate(-90deg)' }}
          aria-label="Macro progress rings"
        >
          {rings.map((ring, ringIndex) => {
            const circ     = 2 * Math.PI * ring.r;
            const progress = Math.min(1, Math.max(0, consumed[ring.key] / (targets[ring.key] || 1)));
            const offset   = circ * (1 - progress);
            return (
              <g key={ring.key}>
                <circle cx={C} cy={C} r={ring.r} fill="none" stroke={ring.track} strokeWidth={ring.width} />
                <motion.circle
                  cx={C} cy={C} r={ring.r}
                  fill="none"
                  stroke={ring.color}
                  strokeWidth={ring.width}
                  strokeLinecap="round"
                  strokeDasharray={circ}
                  initial={reduceMotion ? false : { strokeDashoffset: circ }}
                  animate={{ strokeDashoffset: offset }}
                  transition={reduceMotion
                    ? { duration: 0 }
                    : { type: 'spring', damping: 32, stiffness: 120, delay: 0.15 + ringIndex * 0.12 }
                  }
                />
              </g>
            );
          })}
        </svg>

        {/* Centre — calories */}
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none gap-0.5">
          <motion.span
            initial={reduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.4, duration: 0.3 }}
            className="text-[11px] font-bold text-[#ADADAD] uppercase tracking-widest"
          >
            Calories
          </motion.span>
          <motion.span
            initial={reduceMotion ? false : { opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ type: 'spring', damping: 20, stiffness: 260, delay: 0.3 }}
            className="text-[40px] font-black leading-none text-[#1A1A1A]"
          >
            {displayCalories}
          </motion.span>
          <span className="text-[12px] text-[#ADADAD] font-medium">of {targets.calories}</span>
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ type: 'spring', damping: 20, stiffness: 300, delay: 0.55 }}
            className="mt-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold"
            style={{
              backgroundColor: calPct >= 1 ? '#EDF4F2' : '#F5F5F5',
              color: calPct >= 1 ? '#2F5D50' : '#8E8E8E',
            }}
          >
            {calPct >= 1 ? 'Goal reached' : `${calRemaining} left`}
          </motion.div>
        </div>
      </div>

      {/* Tinted macro tiles row */}
      <div className="flex w-full gap-2.5 px-1">
        {rings.map((r, i) => (
          <MacroTile
            key={r.key}
            color={r.color}
            bg={r.bg}
            label={r.label}
            current={consumed[r.key]}
            target={targets[r.key]}
            reduceMotion={reduceMotion}
            index={i}
          />
        ))}
      </div>
    </div>
  );
}

// ─── Streak Banner ────────────────────────────────────────────────────────────
function StreakBanner({ streak }: { streak: number }) {
  if (streak === 0) return null;

  const fireCount = streak >= 30 ? 4 : streak >= 14 ? 3 : streak >= 7 ? 2 : 1;
  const fires = '🔥'.repeat(fireCount);
  const glowColor =
    streak >= 30 ? '#FF4500' :
    streak >= 14 ? '#FF6B00' :
    streak >= 7  ? '#FF8C00' :
                   '#FFA500';

  return (
    <motion.div
      initial={{ opacity: 0, y: 12, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', damping: 20, stiffness: 300 }}
      className="mx-4 mt-4 rounded-[20px] overflow-hidden relative"
      style={{
        background: 'linear-gradient(135deg, #111111 0%, #1a1a1a 100%)',
        boxShadow: `0 0 28px 3px ${glowColor}38, 0 4px 16px rgba(0,0,0,0.35)`,
      }}
    >
      {/* Shimmer sweep */}
      <motion.div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: 'linear-gradient(105deg, transparent 30%, rgba(255,255,255,0.06) 50%, transparent 70%)',
          backgroundSize: '200% 100%',
        }}
        animate={{ backgroundPosition: ['-100% 0', '200% 0'] }}
        transition={{ duration: 2.8, ease: 'linear', repeat: Infinity, repeatDelay: 3 }}
      />
      <div className="flex items-center gap-3 px-5 py-4">
        <motion.span
          animate={{ scale: [1, 1.1, 1] }}
          transition={{ repeat: Infinity, duration: 2.2, ease: [0.45, 0, 0.55, 1] }}
          className="text-[28px] leading-none select-none"
          aria-hidden="true"
        >
          {fires}
        </motion.span>
        <div className="flex-1">
          <motion.span
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.2 }}
            className="text-[34px] font-black leading-none"
            style={{ color: glowColor }}
          >
            {streak}
          </motion.span>
        </div>
        <div className="flex gap-1 opacity-20">
          {Array.from({ length: Math.min(streak, 7) }).map((_, i) => (
            <motion.div
              key={i}
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', damping: 18, stiffness: 400, delay: 0.1 + i * 0.04 }}
              className="w-1.5 h-1.5 rounded-full"
              style={{ backgroundColor: glowColor }}
            />
          ))}
        </div>
      </div>
    </motion.div>
  );
}

const DISCOVER_ITEMS = [
  {
    icon: Sparkles,
    label: 'Meal Plans',
    desc: 'AI-powered for your goals',
    color: '#B06A4E',
    bg: '#FDF1EC',
    linkTo: '/log',
  },
  {
    icon: Users,
    label: 'Community',
    desc: 'Share meals & connect',
    color: '#2F5D50',
    bg: '#EDF4F2',
    linkTo: '/community',
  },
  {
    icon: Sparkles,
    label: 'AI Coach',
    desc: 'Personalized guidance',
    color: '#8A9A5B',
    bg: '#EEF4E8',
    linkTo: '/ai',
  },
  {
    icon: BookOpen,
    label: 'Recipes',
    desc: 'Healthy meals made easy',
    color: '#6B4F3A',
    bg: '#F4EDE6',
    linkTo: '/profile?tab=recipes',
  },
  {
    icon: Trophy,
    label: '1:1 Coaching',
    desc: 'Transform with a real coach',
    color: '#7B4FBF',
    bg: '#F2EDF9',
    linkTo: 'https://form.typeform.com/to/WONg0VOJ?utm_source=ig&utm_medium=social&utm_content=link_in_bio',
    external: true,
  },
];

// ─── Avatar colours ───────────────────────────────────────────────────────────
const AVATAR_COLOURS = ['#2F5D50', '#B06A4E', '#7A8F6A', '#6B4F3A', '#8A9A5B'];
function avatarColour(name: string) {
  return AVATAR_COLOURS[(name.charCodeAt(0) || 0) % AVATAR_COLOURS.length];
}

export function Home() {
  const { userProfile, meals } = useApp();
  const { user } = useAuth();
  const { t } = useTranslation();
  const { reduceMotion } = useMotionPreferences();
  const scrollRef = useRef<HTMLDivElement>(null);
  const { scrollY } = useScroll({ container: scrollRef });
  const headerScale = useSpring(useTransform(scrollY, [0, 80], [1, 0.85]), spring.smooth);
  const headerOpacity = useSpring(useTransform(scrollY, [0, 60], [1, 0]), spring.smooth);
  const headerBlur = useTransform(scrollY, [0, 60], [0, 12]);
  const headerBg = useTransform(scrollY, [0, 60], ['rgba(245,245,245,0)', 'rgba(245,245,245,0.92)']);

  const [streakData, setStreakData] = useState<StreakData | null>(null);
  useEffect(() => {
    streakService.getMyStreak().then(setStreakData).catch(() => {});
  }, []);

  const [tips, setTips] = useState<string[] | null>(null);
  const [tipsLoading, setTipsLoading] = useState(false);
  const fetchingRef = useRef(false);

  const getDailySuggestionKey = () => {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Chicago',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false,
    });
    const parts = Object.fromEntries(formatter.formatToParts(new Date()).map((p) => [p.type, p.value]));
    const base = new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)));
    if (Number(parts.hour) < 8) base.setUTCDate(base.getUTCDate() - 1);
    return base.toISOString().slice(0, 10);
  };

  const tipsCacheKey = `sparkd_daily_coach_tip_${getDailySuggestionKey()}`;

  useEffect(() => {
    if (!userProfile || fetchingRef.current) return;
    try {
      const cached = localStorage.getItem(tipsCacheKey);
      if (cached) { setTips(JSON.parse(cached)); return; }
    } catch { /* ignore */ }
    fetchingRef.current = true;
    setTipsLoading(true);
    aiService.getTips()
      .then((fetched) => {
        setTips(fetched);
        try { localStorage.setItem(tipsCacheKey, JSON.stringify(fetched)); } catch { /* ignore */ }
      })
      .catch(() => {})
      .finally(() => { setTipsLoading(false); fetchingRef.current = false; });
  }, [userProfile, tipsCacheKey]);

  if (!userProfile) return null;

  // Today's totals
  const todayDateString = new Date().toDateString();
  const todaysMeals = meals.filter(m => new Date(m.timestamp).toDateString() === todayDateString);
  const consumed = {
    calories: todaysMeals.reduce((s, m) => s + m.foodItem.calories * (m.quantity / m.foodItem.servingSize), 0),
    protein:  todaysMeals.reduce((s, m) => s + m.foodItem.protein  * (m.quantity / m.foodItem.servingSize), 0),
    carbs:    todaysMeals.reduce((s, m) => s + m.foodItem.carbs    * (m.quantity / m.foodItem.servingSize), 0),
    fat:      todaysMeals.reduce((s, m) => s + m.foodItem.fat      * (m.quantity / m.foodItem.servingSize), 0),
  };

  // Weekly insights
  const weeklyMeals = meals.filter((m) => {
    const d = new Date(m.timestamp);
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 6);
    cutoff.setHours(0, 0, 0, 0);
    return d >= cutoff;
  });
  const daysLogged  = new Set(weeklyMeals.map(m => new Date(m.timestamp).toDateString())).size;
  const avgCalories = daysLogged > 0 ? weeklyMeals.reduce((s, m) => s + m.foodItem.calories * (m.quantity / m.foodItem.servingSize), 0) / daysLogged : 0;
  const avgProtein  = daysLogged > 0 ? weeklyMeals.reduce((s, m) => s + m.foodItem.protein  * (m.quantity / m.foodItem.servingSize), 0) / daysLogged : 0;
  const streakPct   = Math.round((daysLogged / 7) * 100);

  const initials = user?.firstName ? (user.firstName[0] + (user.lastName?.[0] ?? '')).toUpperCase() : null;
  const avatarBg = user?.firstName ? avatarColour(user.firstName) : '#2F5D50';
  const handle   = user?.username ? `@${user.username}` : null;

  return (
    <div ref={scrollRef} className="pb-32 bg-[#F5F5F5] min-h-screen overflow-y-auto">
      {/* ── Sticky compressed header (appears on scroll) ── */}
      <motion.div
        className="sticky top-0 z-20 flex items-center justify-between px-4 py-2"
        style={{
          backgroundColor: headerBg,
          backdropFilter: useTransform(headerBlur, v => `blur(${v}px)`),
          WebkitBackdropFilter: useTransform(headerBlur, v => `blur(${v}px)`),
        }}
      >
        <span className="text-[18px] font-black tracking-tight text-[#2F5D50]">
          nutra <span className="text-[#7BA05B]">vida</span>
        </span>
        <motion.div whileTap={tap.icon} transition={spring.snappy}>
          <Link
            to="/profile"
            className="rounded-full p-[2px] flex-shrink-0"
            style={{ background: 'linear-gradient(135deg, #2F5D50 0%, #7A8F6A 50%, #B06A4E 100%)' }}
            aria-label="My profile"
          >
            <div
              className="w-8 h-8 rounded-full flex items-center justify-center border-2 border-white"
              style={{ backgroundColor: avatarBg }}
            >
              {initials
                ? <span className="text-white font-black text-[12px]">{initials}</span>
                : <span className="text-white font-black text-[12px]">?</span>
              }
            </div>
          </Link>
        </motion.div>
      </motion.div>

      <div className="max-w-sm md:max-w-[640px] mx-auto">

        {/* ── Header (large, fades on scroll) ── */}
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={spring.smooth}
          style={{ opacity: headerOpacity, scale: headerScale, transformOrigin: 'top left' }}
          className="flex items-center justify-between px-4 pt-6 pb-4"
        >
          <span className="text-[22px] font-black tracking-tight text-[#2F5D50]">
            nutra <span className="text-[#7BA05B]">vida</span>
          </span>
          <motion.div whileTap={tap.icon} transition={spring.snappy}>
            <Link
              to="/profile"
              className="rounded-full p-[2px] flex-shrink-0"
              style={{ background: 'linear-gradient(135deg, #2F5D50 0%, #7A8F6A 50%, #B06A4E 100%)' }}
              aria-label="My profile"
            >
              <div
                className="w-9 h-9 rounded-full flex items-center justify-center border-2 border-white"
                style={{ backgroundColor: avatarBg }}
              >
                {initials
                  ? <span className="text-white font-black text-[13px]">{initials}</span>
                  : <span className="text-white font-black text-[13px]">?</span>
                }
              </div>
            </Link>
          </motion.div>
        </motion.div>

        {/* ── Greeting — staggered spring ── */}
        <div className="px-4 pb-5">
          <motion.p
            initial={reduceMotion ? false : { opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ ...spring.smooth, delay: 0.05 }}
            className="text-[13px] font-medium text-[#ADADAD]"
          >
            {new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
          </motion.p>
          <motion.h1
            initial={reduceMotion ? false : { opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ ...spring.smooth, delay: 0.1 }}
            className="text-[26px] font-black text-[#1A1A1A] leading-tight mt-0.5 tracking-tight"
          >
            {getGreeting()}{user?.firstName ? `, ${user.firstName}` : ''} 👋
          </motion.h1>
          {handle && (
            <motion.p
              initial={reduceMotion ? false : { opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ ...spring.smooth, delay: 0.16 }}
              className="text-[13px] font-semibold text-[#2F5D50] mt-1"
            >
              {handle}
            </motion.p>
          )}
        </div>

        {/* ── Streak banner ── */}
        {streakData && streakData.currentStreak > 0 && (
          <StreakBanner streak={streakData.currentStreak} />
        )}

        {/* ── Today's nutrition ── */}
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', damping: 26, stiffness: 240, delay: 0.18 }}
          className="mx-4 mt-4 bg-white rounded-[24px] p-6 border border-[#EDE6DF] shadow-[0_4px_20px_rgba(26,26,26,0.08)]"
        >
          <MacroRingChart
            consumed={consumed}
            targets={{
              calories: userProfile.dailyCalories,
              protein:  userProfile.macros.protein,
              carbs:    userProfile.macros.carbs,
              fat:      userProfile.macros.fat,
              fiber:    userProfile.macros.fiber ?? 0,
            }}
            reduceMotion={reduceMotion ?? false}
          />
        </motion.div>

        {todaysMeals.length === 0 && (
          <EmptyState
            icon={UtensilsCrossed}
            title="No meals logged today"
            subtitle="Start tracking to see your progress"
            actionLabel="Log your first meal"
            actionTo="/log"
          />
        )}

        {/* ── Explore ── */}
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', damping: 28, stiffness: 260, delay: 0.28 }}
          className="mt-7"
        >
          <h2 className="text-[18px] font-black text-[#1A1A1A] tracking-tight px-4 mb-3">Explore</h2>
          <div className="flex gap-3 px-4 overflow-x-auto pb-1" style={{ scrollbarWidth: 'none' }}>
            {DISCOVER_ITEMS.map((item, i) => {
              const card = (
                <motion.div
                  key={item.label}
                  initial={reduceMotion ? false : { opacity: 0, y: 14, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ type: 'spring', damping: 22, stiffness: 300, delay: reduceMotion ? 0 : 0.3 + i * 0.07 }}
                  whileTap={reduceMotion ? undefined : { scale: 0.95 }}
                  className="w-[130px] flex-shrink-0 bg-white rounded-[20px] p-4 border border-[#EDE6DF] shadow-[0_2px_12px_rgba(26,26,26,0.07)] active:shadow-none transition-shadow"
                >
                  <motion.div
                    whileTap={reduceMotion ? undefined : { scale: 0.9, rotate: -4 }}
                    transition={{ type: 'spring', damping: 16, stiffness: 400 }}
                    className="w-10 h-10 rounded-[14px] flex items-center justify-center mb-3"
                    style={{ backgroundColor: item.bg }}
                  >
                    <item.icon className="w-5 h-5" style={{ color: item.color }} />
                  </motion.div>
                  <div className="font-black text-[#1A1A1A] text-[13px] leading-tight">{item.label}</div>
                  <div className="text-[11px] text-[#ADADAD] mt-1 leading-snug font-medium">{item.desc}</div>
                </motion.div>
              );
              return 'external' in item && item.external ? (
                <a key={item.label} href={item.linkTo} target="_blank" rel="noopener noreferrer" className="flex-shrink-0">
                  {card}
                </a>
              ) : (
                <Link key={item.label} to={item.linkTo} className="flex-shrink-0">
                  {card}
                </Link>
              );
            })}
          </div>
        </motion.div>

        {/* ── Coach suggestions ── */}
        {(tipsLoading || (tips && tips.length > 0)) && (
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 260, delay: 0.4 }}
            className="mt-7 px-4"
          >
            <h2 className="text-[18px] font-black text-[#1A1A1A] tracking-tight mb-3">{t('home.coachSuggestions')}</h2>
            {tipsLoading && !tips ? (
              <div className="bg-white rounded-[20px] p-4 border border-[#EDE6DF] shadow-[0_2px_8px_rgba(26,26,26,0.05)]">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-full bg-[#EDE6DF] animate-pulse flex-shrink-0" />
                  <div className="flex-1 space-y-2 py-1">
                    <div className="h-3 bg-[#EDE6DF] rounded-full animate-pulse w-full" />
                    <div className="h-3 bg-[#EDE6DF] rounded-full animate-pulse w-4/5" />
                    <div className="h-3 bg-[#EDE6DF] rounded-full animate-pulse w-3/5" />
                  </div>
                </div>
              </div>
            ) : tips && tips.length > 0 ? (
              <AISuggestionCard suggestion={tips[0]} />
            ) : null}
          </motion.div>
        )}

        {/* ── Weekly insights ── */}
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', damping: 28, stiffness: 260, delay: 0.46 }}
          className="mt-7 px-4"
        >
          <h2 className="text-[18px] font-black text-[#1A1A1A] tracking-tight mb-3">This week</h2>
          <div
            className="bg-white rounded-[24px] p-5 border border-[#EDE6DF] shadow-[0_4px_20px_rgba(26,26,26,0.08)] space-y-4"
          >
            {/* Consistency bar */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[14px] font-bold text-[#1A1A1A]">Days logged</span>
                <span className="text-[14px] font-black text-[#2F5D50]">{daysLogged} / 7</span>
              </div>
              <div className="h-2 bg-[#EDE6DF] rounded-full overflow-hidden">
                <motion.div
                  className="h-full bg-[#2F5D50] rounded-full"
                  initial={reduceMotion ? false : { scaleX: 0, originX: 0 }}
                  animate={{ scaleX: 1 }}
                  style={{ width: `${streakPct}%`, originX: 0 }}
                  transition={{ type: 'spring', damping: 32, stiffness: 160, delay: 0.52 }}
                />
              </div>
            </div>

            {/* Stats tiles — staggered */}
            <div className="grid grid-cols-2 gap-3">
              <motion.div
                initial={reduceMotion ? false : { opacity: 0, y: 10, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: 'spring', damping: 22, stiffness: 300, delay: 0.54 }}
                className="bg-[#1A1A1A] rounded-[16px] p-4"
              >
                <div className="text-[24px] font-black text-white leading-none">{Math.round(avgCalories)}</div>
                <div className="text-[11px] text-white/50 mt-1 font-bold uppercase tracking-wide">avg kcal / day</div>
              </motion.div>
              <motion.div
                initial={reduceMotion ? false : { opacity: 0, y: 10, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: 'spring', damping: 22, stiffness: 300, delay: 0.62 }}
                className="bg-[#EDF4F2] rounded-[16px] p-4"
              >
                <div className="text-[24px] font-black text-[#2F5D50] leading-none">{Math.round(avgProtein)}g</div>
                <div className="text-[11px] text-[#2F5D50]/60 mt-1 font-bold uppercase tracking-wide">avg protein / day</div>
              </motion.div>
            </div>

            {daysLogged === 0 && (
              <p className="text-center text-[13px] text-[#ADADAD] font-medium">Start logging to see your weekly stats</p>
            )}
          </div>
        </motion.div>

      </div>
    </div>
  );
}
