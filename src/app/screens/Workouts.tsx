import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Play, Pause, X, Clock, Dumbbell, ChevronRight, ArrowRight,
  Lock, CheckCircle2, ChevronLeft, Trophy, Search, RotateCcw, Moon, Settings,
  Loader2, AlertCircle,
} from 'lucide-react';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { apiClient } from '../services/api';
import { iapService } from '../services/iapService';
import { workoutService, WorkoutProgram, ProgramDay, ProgramSchedule, Workout } from '../services/workoutService';
import { useAuth } from '../context/AuthContext';
import { CoachWorkoutsTabs } from '../components/CoachWorkoutsTabs';
import { EmptyState } from '../components/EmptyState';
import { spring, staggerContainer as staggerContainerFn, fadeUp as fadeUpFn } from '../lib/motion';
import expressHeroImg from '../../assets/30min-express.png';
import salesBannerImg from '../../assets/sales-banner.jpeg';
import shredHeroImg from '../../assets/shred-hero.jpg';

const DOW_FULL = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const SECTION_CONFIG: Record<string, { label: string; color: string; dot: string }> = {
  warmup: { label: 'Warm Up', color: '#B06A4E', dot: '#F5C8B5' },
  strength: { label: 'Strength', color: '#2F5D50', dot: '#A8D0C5' },
  cooldown: { label: 'Cool Down', color: '#4A7A8A', dot: '#B5D4DB' },
};

const SPRING = spring.snappy;
const SOFT_SPRING = spring.smooth;
const staggerContainer = staggerContainerFn(0.06, 0.04);
const fadeUp = fadeUpFn();

function groupBySection(workouts: Workout[]) {
  const map = new Map<string, Workout[]>();
  for (const w of workouts) {
    const sec = (w.section || 'strength').toLowerCase();
    if (!map.has(sec)) map.set(sec, []);
    map.get(sec)!.push(w);
  }
  const order = ['warmup', 'strength', 'cooldown'];
  const known = order.filter((s) => map.has(s));
  const extra = [...map.keys()].filter((s) => !order.includes(s)).sort();
  return [...known, ...extra].map((sec) => ({ section: sec, items: map.get(sec)! }));
}

function Toast({
  message,
  type = 'success',
  onDone,
}: {
  message: string;
  type?: 'success' | 'info' | 'error';
  onDone: () => void;
}) {
  useEffect(() => {
    const t = setTimeout(onDone, 2800);
    return () => clearTimeout(t);
  }, [onDone]);

  const bg = type === 'success' ? '#2F5D50' : type === 'error' ? '#DC2626' : '#4A7A8A';

  return (
    <motion.div
      initial={{ opacity: 0, y: -20, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -16, scale: 0.96 }}
      transition={SOFT_SPRING}
      className="fixed top-14 left-4 right-4 z-[200] flex items-center gap-3 px-4 py-3.5 rounded-2xl shadow-xl"
      style={{ backgroundColor: bg }}
    >
      <CheckCircle2 className="w-5 h-5 text-white flex-shrink-0" />
      <span className="text-white font-semibold text-[14px]">{message}</span>
    </motion.div>
  );
}

function ConfirmSheet({
  title,
  message,
  confirmLabel = 'Confirm',
  confirmColor = '#2F5D50',
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  confirmLabel?: string;
  confirmColor?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[80] flex items-end justify-center"
      onClick={onCancel}
    >
      <div className="absolute inset-0 bg-black/50" />
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={SOFT_SPRING}
        className="relative bg-white w-full rounded-t-3xl px-6 pt-5 pb-12"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-[#E5E5E5] rounded-full mx-auto mb-5" />
        <h3 className="text-[18px] font-bold text-[#1A1A1A] text-center">{title}</h3>
        <p className="text-[14px] text-[#6B7280] text-center mt-2 mb-6 leading-relaxed">{message}</p>
        <div className="flex gap-3">
          <motion.button
            whileTap={{ scale: 0.98 }}
            transition={SPRING}
            onClick={onCancel}
            className="flex-1 py-3.5 rounded-2xl font-semibold text-[#6B7280] bg-[#F3F4F6]"
          >
            Cancel
          </motion.button>
          <motion.button
            whileTap={{ scale: 0.98 }}
            transition={SPRING}
            onClick={onConfirm}
            className="flex-1 py-3.5 rounded-2xl font-bold text-white"
            style={{ backgroundColor: confirmColor }}
          >
            {confirmLabel}
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  );
}

function SettingsSheet({
  program,
  onRestart,
  onClose,
}: {
  program: WorkoutProgram;
  onRestart: () => void;
  onClose: () => void;
}) {
  const [confirmRestart, setConfirmRestart] = useState(false);

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[70] flex items-end justify-center"
        onClick={onClose}
      >
        <div className="absolute inset-0 bg-black/50" />
        <motion.div
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={SOFT_SPRING}
          className="relative bg-white w-full rounded-t-3xl px-6 pt-5 pb-12"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="w-10 h-1 bg-[#E5E5E5] rounded-full mx-auto mb-5" />
          <h3 className="text-[17px] font-bold text-[#1A1A1A]">{program.name}</h3>
          <p className="text-[13px] text-[#9CA3AF] mb-6">Challenge settings</p>

          <div className="space-y-3">
            <motion.button
              whileTap={{ scale: 0.985 }}
              transition={SPRING}
              onClick={() => setConfirmRestart(true)}
              className="w-full flex items-center gap-4 p-4 rounded-2xl bg-[#FFF5F5] border border-[#FECACA] text-left"
            >
              <div className="w-10 h-10 rounded-full bg-[#FEE2E2] flex items-center justify-center flex-shrink-0">
                <RotateCcw className="w-5 h-5 text-[#DC2626]" />
              </div>
              <div>
                <p className="font-semibold text-[#1A1A1A] text-[15px]">Restart Challenge</p>
                <p className="text-[12px] text-[#9CA3AF] mt-0.5">Reset all progress, start from Day 1</p>
              </div>
            </motion.button>
          </div>

          <motion.button
            whileTap={{ scale: 0.985 }}
            transition={SPRING}
            onClick={onClose}
            className="w-full mt-4 py-3.5 rounded-2xl font-semibold text-[#6B7280] bg-[#F3F4F6]"
          >
            Close
          </motion.button>
        </motion.div>
      </motion.div>

      <AnimatePresence>
        {confirmRestart && (
          <ConfirmSheet
            title="Restart Challenge?"
            message={`This will clear all your progress on ${program.name} and reset to Day 1. This cannot be undone.`}
            confirmLabel="Yes, Restart"
            confirmColor="#DC2626"
            onConfirm={() => {
              setConfirmRestart(false);
              onRestart();
              onClose();
            }}
            onCancel={() => setConfirmRestart(false)}
          />
        )}
      </AnimatePresence>
    </>
  );
}

function VideoModal({ workout, onClose }: { workout: Workout; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(true);

  const togglePlay = () => {
    if (!videoRef.current) return;
    videoRef.current.paused ? videoRef.current.play() : videoRef.current.pause();
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[110] bg-black flex flex-col"
    >
      <motion.button
        whileTap={{ scale: 0.92 }}
        transition={SPRING}
        onClick={onClose}
        className="absolute top-12 right-4 z-10 w-10 h-10 rounded-full bg-black/50 flex items-center justify-center"
      >
        <X className="w-5 h-5 text-white" />
      </motion.button>

      <div className="flex-1 flex items-center justify-center" onClick={togglePlay}>
        <video
          ref={videoRef}
          src={workoutService.getVideoUrl(workout)}
          autoPlay
          playsInline
          loop
          className="w-full h-full object-contain"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
        />
        <AnimatePresence>
          {!playing && (
            <motion.div
              initial={{ opacity: 0, scale: 0.88 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={SOFT_SPRING}
              className="absolute inset-0 flex items-center justify-center pointer-events-none"
            >
              <div className="w-16 h-16 rounded-full bg-black/40 flex items-center justify-center">
                <Play className="w-8 h-8 text-white ml-1" fill="white" />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <motion.div
        initial={{ y: 24, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={SOFT_SPRING}
        className="bg-black/80 px-5 pt-5 pb-24"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 34px) + 60px)' }}
      >
        <p className="text-white font-bold text-lg">{workout.title}</p>
        <p className="text-gray-400 text-sm mt-0.5">{workout.muscle_group || workout.body_part}</p>
        {workout.sets && workout.reps && (
          <p className="text-[#7DC4A8] text-sm font-semibold mt-1">
            {workout.sets} sets × {workout.reps} reps{workout.reps_note ? ` ${workout.reps_note}` : ''}
          </p>
        )}
        <motion.button
          whileTap={{ scale: 0.97 }}
          transition={SPRING}
          onClick={togglePlay}
          className="mt-4 flex items-center gap-2 bg-[#2F5D50] text-white px-5 py-2.5 rounded-full font-semibold text-sm shadow-[0_10px_24px_rgba(47,93,80,0.28)]"
        >
          {playing ? (
            <>
              <Pause className="w-4 h-4" /> Pause
            </>
          ) : (
            <>
              <Play className="w-4 h-4 ml-0.5" /> Play
            </>
          )}
        </motion.button>
      </motion.div>
    </motion.div>
  );
}

function ExerciseList({
  exercises,
  onSelectVideo,
}: {
  exercises: Workout[];
  onSelectVideo: (w: Workout) => void;
}) {
  const sections = groupBySection(exercises);

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="show"
      className="space-y-5"
    >
      {sections.map(({ section, items }) => {
        const cfg = SECTION_CONFIG[section] ?? { label: section, color: '#2F5D50', dot: '#A8D0C5' };

        return (
          <motion.div key={section} variants={fadeUp}>
            <div className="flex items-center gap-2 mb-2.5 px-1">
              <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: cfg.color + '55' }} />
              <span
                className="text-[10px] font-black uppercase tracking-widest"
                style={{ color: cfg.color }}
              >
                {cfg.label}
              </span>
            </div>

            <div className="space-y-2.5">
              {items.map((workout) => (
                <motion.button
                  key={workout._id}
                  whileTap={{ scale: 0.985 }}
                  transition={SPRING}
                  onClick={() => onSelectVideo(workout)}
                  className="w-full flex items-center gap-3 bg-white rounded-[18px] border border-[#EDE6DF] overflow-hidden shadow-[0_8px_20px_rgba(26,26,26,0.06)] pr-4"
                >
                  <div className="relative w-[76px] h-[72px] flex-shrink-0 bg-[#1A1A1A] rounded-l-[18px] overflow-hidden">
                    <img
                      src={workoutService.getThumbnailUrl(workout)}
                      alt={workout.title}
                      className="w-full h-full object-cover opacity-90"
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = 'none';
                      }}
                    />
                    <div className="absolute inset-0 flex items-center justify-center bg-black/20">
                      <div className="w-7 h-7 rounded-full bg-white/85 flex items-center justify-center">
                        <Play className="w-3 h-3 text-[#1A1A1A] ml-0.5" fill="#1A1A1A" />
                      </div>
                    </div>
                  </div>

                  <div className="flex-1 text-left py-3 min-w-0">
                    <p className="font-bold text-[#1A1A1A] text-[14px] leading-snug">{workout.title}</p>
                    {workout.sets && workout.reps && (
                      <p className="text-[12px] text-[#6B7280] mt-0.5 font-medium">
                        {Array.from({ length: workout.sets }, () => `${workout.reps} reps`).join(', ')}
                      </p>
                    )}
                  </div>

                  {workout.sets && (
                    <span
                      className="text-[11px] font-black rounded-full px-2.5 py-0.5 flex-shrink-0"
                      style={{ backgroundColor: cfg.color + '18', color: cfg.color }}
                    >
                      ×{workout.sets}
                    </span>
                  )}
                </motion.button>
              ))}
            </div>
          </motion.div>
        );
      })}
    </motion.div>
  );
}

function WorkoutDayView({
  title,
  subtitle,
  heroSrc,
  heroColor,
  exercises,
  isCompleted,
  onBack,
  onMarkComplete,
  onMarkIncomplete,
  onOpenSettings,
  loading,
}: {
  title: string;
  subtitle: string;
  heroSrc?: string;
  heroColor?: string;
  exercises: Workout[];
  isCompleted: boolean;
  loading?: boolean;
  onBack: () => void;
  onMarkComplete?: () => void;
  onMarkIncomplete?: () => void;
  onOpenSettings?: () => void;
}) {
  const [activeVideo, setActiveVideo] = useState<Workout | null>(null);
  const [confirmComplete, setConfirmComplete] = useState(false);
  const estimatedMin = Math.round(Math.max(1, exercises.length) * 2.5);

  return (
    <div className="fixed inset-0 z-[60] bg-[#F5F5F5] flex flex-col overflow-hidden">
      <div className="relative flex-shrink-0 overflow-hidden" style={{ height: 260 }}>
        {heroSrc ? (
          <img
            src={heroSrc}
            alt=""
            className="absolute inset-0 w-full h-full object-contain object-bottom"
            style={{ background: '#1A1A2E' }}
          />
        ) : (
          <div className="absolute inset-0" style={{ background: heroColor || '#2F5D50' }} />
        )}

        <div
          className="absolute inset-0"
          style={{ background: 'linear-gradient(to bottom, rgba(0,0,0,0.25) 0%, rgba(0,0,0,0.60) 100%)' }}
        />

        <motion.button
          whileTap={{ scale: 0.92 }}
          transition={SPRING}
          onClick={onBack}
          className="absolute top-12 left-4 z-10 w-10 h-10 rounded-full bg-black/30 flex items-center justify-center backdrop-blur-sm"
        >
          <ChevronLeft className="w-5 h-5 text-white" />
        </motion.button>

        <motion.button
          whileTap={{ scale: 0.92 }}
          transition={SPRING}
          onClick={onOpenSettings}
          className="absolute top-12 right-4 z-10 w-10 h-10 rounded-full bg-black/30 flex items-center justify-center backdrop-blur-sm"
        >
          <Settings className="w-4.5 h-4.5 text-white" />
        </motion.button>

        <motion.div
          initial="hidden"
          animate="show"
          variants={staggerContainer}
          className="absolute bottom-0 left-0 right-0 px-5 pb-5 z-10"
        >
          <motion.p variants={fadeUp} className="text-white/70 text-[11px] font-black uppercase tracking-[0.14em] mb-1">
            {subtitle}
          </motion.p>
          <motion.h2 variants={fadeUp} className="text-white font-black text-[26px] leading-tight tracking-tight">
            {title}
          </motion.h2>
          <motion.p variants={fadeUp} className="text-white/70 text-[13px] font-medium mt-1">
            ~{estimatedMin} min · {exercises.length} exercise{exercises.length !== 1 ? 's' : ''}
          </motion.p>
        </motion.div>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="flex items-center gap-3 px-4 py-3 bg-white border-b border-[#EDE6DF]">
          {isCompleted ? (
            <>
              <motion.div
                layout
                className="flex-1 bg-[#EDF4F2] text-[#2F5D50] font-black rounded-full py-3 flex items-center justify-center gap-2 shadow-[0_8px_20px_rgba(47,93,80,0.12)]"
              >
                <CheckCircle2 className="w-4 h-4" /> Day Complete
              </motion.div>
              {onMarkIncomplete && (
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  transition={SPRING}
                  onClick={onMarkIncomplete}
                  className="flex items-center gap-1.5 text-[13px] text-[#9CA3AF] font-medium px-3 py-2.5 rounded-full bg-[#F5F5F5] border border-[#EDE6DF] flex-shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Undo
                </motion.button>
              )}
            </>
          ) : (
            <motion.div
              layout
              className="flex-1 flex items-center gap-3 px-4 py-3 rounded-[16px] bg-white border border-[#EDE6DF] shadow-[0_6px_18px_rgba(26,26,26,0.05)]"
            >
              <Play className="w-4 h-4 text-[#2F5D50] flex-shrink-0" fill="#2F5D50" />
              <span className="text-[13px] text-[#6B7280] font-medium">Tap any exercise to watch, then mark complete below</span>
            </motion.div>
          )}
        </div>

        <div className="px-4 pt-4 pb-4">
          {loading ? (
            Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="h-20 bg-white rounded-[18px] border border-[#EDE6DF] animate-pulse mb-3"
              />
            ))
          ) : exercises.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={SOFT_SPRING}
              className="flex flex-col items-center justify-center py-16 text-center"
            >
              <Dumbbell className="w-12 h-12 text-[#D1D5DB] mb-3" />
              <p className="text-[#9CA3AF] font-bold">No exercises yet</p>
              <p className="text-[13px] text-[#D1D5DB] mt-1">Check back soon</p>
            </motion.div>
          ) : (
            <ExerciseList exercises={exercises} onSelectVideo={setActiveVideo} />
          )}
        </div>

        {!isCompleted && !loading && onMarkComplete && (
          <div className="px-4" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 32px)' }}>
            <motion.button
              whileTap={{ scale: 0.985 }}
              transition={SPRING}
              onClick={() => setConfirmComplete(true)}
              className="w-full py-4 rounded-full font-black text-white shadow-[0_10px_24px_rgba(47,93,80,0.30)]"
              style={{ backgroundColor: '#2F5D50' }}
            >
              ✓ Mark Day Complete
            </motion.button>
            <p className="text-center text-[12px] text-[#9CA3AF] font-medium mt-2.5">
              Watch the exercises above, then mark when you're done
            </p>
          </div>
        )}
      </div>

      <AnimatePresence>
        {confirmComplete && (
          <ConfirmSheet
            title="Mark Day Complete?"
            message="Great work! This will log today as done and update your progress."
            confirmLabel="Complete ✓"
            onConfirm={() => {
              setConfirmComplete(false);
              onMarkComplete?.();
            }}
            onCancel={() => setConfirmComplete(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {activeVideo && <VideoModal workout={activeVideo} onClose={() => setActiveVideo(null)} />}
      </AnimatePresence>
    </div>
  );
}

function ProgramWeekView({
  program,
  onBack,
}: {
  program: WorkoutProgram;
  onBack: () => void;
}) {
  const [schedule, setSchedule] = useState<ProgramSchedule | null>(null);
  const [loading, setLoading] = useState(true);
  const [enrolling, setEnrolling] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'info' | 'error' } | null>(null);
  const [savingDay, setSavingDay] = useState<number | null>(null);
  const [confirmDay, setConfirmDay] = useState<ProgramDay | null>(null);
  const [activeVideo, setActiveVideo] = useState<Workout | null>(null);
  const [selectedWeek, setSelectedWeek] = useState<number | null>(null);

  const showToast = useCallback((message: string, type: 'success' | 'info' | 'error' = 'success') => {
    setToast({ message, type });
  }, []);

  const loadSchedule = useCallback(async () => {
    setLoading(true);
    try {
      const data = await workoutService.getSchedule(program.stripe_product_id);
      setSchedule(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [program.stripe_product_id]);

  useEffect(() => {
    loadSchedule();
  }, [loadSchedule]);

  const handleEnroll = async () => {
    if (schedule?.enrolled) {
      showToast('You are already enrolled in this challenge.', 'info');
      return;
    }

    setEnrolling(true);
    try {
      await workoutService.enroll(program.stripe_product_id);
      await loadSchedule();
      showToast('Challenge started! Good luck 🎯');
    } finally {
      setEnrolling(false);
    }
  };

  const handleRestart = async () => {
    setSavingDay(-1);
    try {
      await workoutService.restart(program.stripe_product_id);
      await loadSchedule();
      showToast('Challenge restarted from Day 1');
    } finally {
      setSavingDay(null);
    }
  };

  const handleMarkComplete = async (day: ProgramDay) => {
    setConfirmDay(null);
    setSavingDay(day.day_index);
    try {
      await workoutService.completeDay(program.stripe_product_id, day.day_index);
      await loadSchedule();
      showToast('Day complete! Keep it up 💪');
    } finally {
      setSavingDay(null);
    }
  };

  const handleMarkIncomplete = async (day: ProgramDay) => {
    setSavingDay(day.day_index);
    try {
      await workoutService.uncompleteDay(program.stripe_product_id, day.day_index);
      await loadSchedule();
      showToast('Day unmarked', 'info');
    } finally {
      setSavingDay(null);
    }
  };

  const weekGroups = useMemo(() => {
    const days = schedule?.days ?? [];
    const map = new Map<number, ProgramDay[]>();
    for (const day of days) {
      if (!map.has(day.week_number)) map.set(day.week_number, []);
      map.get(day.week_number)!.push(day);
    }
    return [...map.entries()].sort(([a], [b]) => a - b);
  }, [schedule]);

  const weekNumbers = useMemo(() => weekGroups.map(([weekNum]) => weekNum), [weekGroups]);
  const completedDayIndices = schedule?.completed_day_indices ?? [];
  const completedSet = new Set(completedDayIndices);
  const isEnrolled = Boolean(schedule?.enrolled || schedule?.start_date || completedDayIndices.length > 0);
  const completedCount = completedSet.size;
  const totalWorkoutDays = schedule?.days?.filter((d) => !d.rest_day).length ?? 0;
  const totalWeeks = weekGroups.length || 1;
  const selectedWeekNum = selectedWeek ?? weekNumbers[0] ?? 1;
  const selectedWeekDays = weekGroups.find(([weekNum]) => weekNum === selectedWeekNum)?.[1] ?? [];

  useEffect(() => {
    if (weekNumbers.length === 0) {
      setSelectedWeek(null);
      return;
    }

    setSelectedWeek((prev) => {
      if (prev !== null && weekNumbers.includes(prev)) return prev;

      const firstIncomplete = (schedule?.days ?? []).find(
        (day) => !day.rest_day && !completedSet.has(day.day_index),
      );
      return firstIncomplete?.week_number ?? weekNumbers[weekNumbers.length - 1];
    });
  }, [weekNumbers, schedule, completedDayIndices]);

  return (
    <div className="fixed inset-0 z-[60] bg-[#F5F5F5] flex flex-col overflow-hidden">
      <AnimatePresence>
        {toast && <Toast message={toast.message} type={toast.type} onDone={() => setToast(null)} />}
      </AnimatePresence>

      <div className="px-4 pt-12 pb-3 bg-white border-b border-[#EDE6DF] flex-shrink-0">
        <div className="flex items-center justify-between mb-1">
          <motion.button
            whileTap={{ scale: 0.92 }}
            transition={SPRING}
            onClick={onBack}
            className="w-9 h-9 flex items-center justify-center rounded-full bg-[#F5F5F5] border border-[#EDE6DF]"
          >
            <ChevronLeft className="w-5 h-5 text-[#1A1A1A]" />
          </motion.button>

          <h1 className="text-[17px] font-black text-[#1A1A1A] tracking-tight">{program.name}</h1>

          <motion.button
            whileTap={{ scale: 0.92 }}
            transition={SPRING}
            onClick={() => setSettingsOpen(true)}
            className="w-9 h-9 flex items-center justify-center rounded-full bg-[#F5F5F5] border border-[#EDE6DF]"
          >
            <Settings className="w-4 h-4 text-[#1A1A1A]" />
          </motion.button>
        </div>

        {isEnrolled && totalWorkoutDays > 0 && (
          <div className="mt-2.5">
            <div className="flex justify-between text-[11px] font-bold text-[#6B7280] mb-1.5">
              <span>{completedCount} of {totalWorkoutDays} sessions complete</span>
              <span>{totalWeeks} week{totalWeeks !== 1 ? 's' : ''} total</span>
            </div>
            <div className="h-2 bg-[#EDE6DF] rounded-full overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${totalWorkoutDays > 0 ? (completedCount / totalWorkoutDays) * 100 : 0}%` }}
                transition={SOFT_SPRING}
                className="h-full rounded-full bg-[#2F5D50] shadow-[0_1px_4px_rgba(47,93,80,0.25)]"
              />
            </div>
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="w-8 h-8 rounded-full border-4 border-[#2F5D50] border-t-transparent animate-spin" />
        </div>
      ) : !isEnrolled ? (
        <motion.div
          initial="hidden"
          animate="show"
          variants={staggerContainer}
          className="flex-1 flex flex-col items-center justify-center px-8 text-center gap-6"
        >
          <motion.div
            variants={fadeUp}
            className="w-20 h-20 rounded-full flex items-center justify-center shadow-[0_16px_30px_rgba(26,26,26,0.08)]"
            style={{ backgroundColor: `${program.color}22` }}
          >
            <Trophy className="w-10 h-10" style={{ color: program.color }} />
          </motion.div>

          <div>
            <motion.h3 variants={fadeUp} className="text-[22px] font-black text-[#1A1A1A] tracking-tight">
              Start Your Challenge
            </motion.h3>
            <motion.p variants={fadeUp} className="text-[14px] text-[#6B7280] mt-2 leading-relaxed font-medium">
              Begin today and we'll track your {program.duration} journey day by day.
            </motion.p>
          </div>

          <motion.button
            variants={fadeUp}
            whileTap={{ scale: 0.985 }}
            transition={SPRING}
            onClick={handleEnroll}
            disabled={enrolling}
            className="px-8 py-4 rounded-full font-black text-white disabled:opacity-60 w-full shadow-[0_10px_24px_rgba(47,93,80,0.30)]"
            style={{ backgroundColor: program.color }}
          >
            {enrolling ? 'Starting…' : `Start ${program.name}`}
          </motion.button>
        </motion.div>
      ) : (
        <div className="flex-1 overflow-y-auto" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 32px)' }}>
          {weekGroups.length > 0 && (
            <div>
              <div className="px-4 py-3 border-b border-[#EDE6DF] bg-white sticky top-0 z-20 backdrop-blur-sm">
                <div className="flex items-center justify-between mb-3">
                  <motion.button
                    whileTap={{ scale: 0.92 }}
                    transition={SPRING}
                    onClick={() => setSelectedWeek((prev) => (prev && prev > weekNumbers[0] ? prev - 1 : prev))}
                    disabled={selectedWeekNum <= weekNumbers[0]}
                    className="w-8 h-8 rounded-full border border-[#EDE6DF] bg-[#F5F5F5] text-[#374151] flex items-center justify-center disabled:opacity-35 disabled:cursor-not-allowed"
                    aria-label="Previous week"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </motion.button>

                  <div className="text-center">
                    <p className="text-[10px] font-black uppercase tracking-widest text-[#6B7280]">Challenge Schedule</p>
                    <p className="text-[15px] font-black text-[#1A1A1A] tracking-tight">
                      Week {selectedWeekNum} of {totalWeeks}
                    </p>
                  </div>

                  <motion.button
                    whileTap={{ scale: 0.92 }}
                    transition={SPRING}
                    onClick={() =>
                      setSelectedWeek((prev) =>
                        prev && prev < weekNumbers[weekNumbers.length - 1] ? prev + 1 : prev,
                      )
                    }
                    disabled={selectedWeekNum >= weekNumbers[weekNumbers.length - 1]}
                    className="w-8 h-8 rounded-full border border-[#EDE6DF] bg-[#F5F5F5] text-[#374151] flex items-center justify-center disabled:opacity-35 disabled:cursor-not-allowed"
                    aria-label="Next week"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </motion.button>
                </div>

                {weekNumbers.length > 1 && (
                  <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
                    {weekNumbers.map((weekNum) => {
                      const active = weekNum === selectedWeekNum;
                      return (
                        <motion.button
                          key={weekNum}
                          whileTap={{ scale: 0.97 }}
                          transition={SPRING}
                          onClick={() => setSelectedWeek(weekNum)}
                          className={`px-3.5 py-1.5 rounded-full text-[12px] font-black whitespace-nowrap border transition-all ${
                            active
                              ? 'bg-[#2F5D50] text-white border-[#2F5D50] shadow-[0_8px_20px_rgba(47,93,80,0.28)]'
                              : 'bg-white text-[#6B7280] border-[#EDE6DF]'
                          }`}
                        >
                          Week {weekNum}
                        </motion.button>
                      );
                    })}
                  </div>
                )}
              </div>

              <motion.div
                variants={staggerContainer}
                initial="hidden"
                animate="show"
                className="px-4 pt-4 space-y-3"
              >
                {selectedWeekDays.map((day) => {
                  const exercises = (day.exercise_ids as unknown as Workout[]) ?? [];
                  const done = completedSet.has(day.day_index);
                  const isSaving = savingDay === day.day_index;

                  if (day.rest_day) {
                    return (
                      <motion.div
                        key={day._id}
                        variants={fadeUp}
                        className="flex items-center gap-3 px-4 py-3.5 bg-white rounded-[18px] border border-[#EDE6DF] shadow-[0_4px_12px_rgba(26,26,26,0.04)]"
                      >
                        <Moon className="w-4 h-4 text-[#C4C9D4] flex-shrink-0" />
                        <div>
                          <p className="text-[14px] font-black text-[#C4C9D4]">{DOW_FULL[day.day_of_week]}</p>
                          <p className="text-[12px] text-[#D1D5DB] font-medium">Rest day</p>
                        </div>
                      </motion.div>
                    );
                  }

                  return (
                    <motion.div
                      key={day._id}
                      layout
                      variants={fadeUp}
                      className={`rounded-[20px] border shadow-[0_8px_20px_rgba(26,26,26,0.06)] overflow-hidden ${
                        done ? 'border-[#2F5D50]/20 bg-[#EDF4F2]' : 'border-[#EDE6DF] bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-3 px-4 pt-4 pb-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-0.5">
                            {done ? (
                              <motion.div
                                initial={{ scale: 0.8 }}
                                animate={{ scale: 1 }}
                                transition={SPRING}
                              >
                                <CheckCircle2 className="w-4 h-4 text-[#2F5D50] flex-shrink-0" />
                              </motion.div>
                            ) : (
                              <div className="w-4 h-4 rounded-full border-2 border-[#D1D5DB] flex-shrink-0" />
                            )}
                            <p className="text-[15px] font-black text-[#1A1A1A] truncate tracking-tight">{day.label}</p>
                          </div>
                          <p className="text-[12px] text-[#9CA3AF] font-medium ml-6">
                            {exercises.length} exercises · ~{day.estimated_minutes || Math.round(exercises.length * 2.5)} min
                          </p>
                        </div>

                        {done ? (
                          <motion.button
                            whileTap={{ scale: 0.97 }}
                            transition={SPRING}
                            onClick={() => handleMarkIncomplete(day)}
                            disabled={isSaving}
                            className="flex items-center gap-1 text-[12px] font-bold text-[#9CA3AF] px-3 py-1.5 rounded-full bg-white border border-[#EDE6DF] flex-shrink-0 disabled:opacity-50"
                          >
                            <RotateCcw className="w-3 h-3" /> Undo
                          </motion.button>
                        ) : (
                          <motion.button
                            whileTap={{ scale: 0.97 }}
                            transition={SPRING}
                            onClick={() => setConfirmDay(day)}
                            disabled={isSaving || exercises.length === 0}
                            className="flex items-center gap-1 text-[12px] font-black text-[#2F5D50] px-3 py-1.5 rounded-full border border-[#2F5D50]/30 bg-[#EDF4F2] flex-shrink-0 disabled:opacity-40 shadow-[0_4px_12px_rgba(47,93,80,0.12)]"
                          >
                            {isSaving ? '…' : <><CheckCircle2 className="w-3 h-3" /> Done</>}
                          </motion.button>
                        )}
                      </div>

                      {exercises.length > 0 && (
                        <div className="px-4 pb-4">
                          <ExerciseList exercises={exercises} onSelectVideo={setActiveVideo} />
                        </div>
                      )}
                    </motion.div>
                  );
                })}
              </motion.div>
            </div>
          )}

          {weekGroups.length === 0 && (
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={SOFT_SPRING}
              className="flex flex-col items-center justify-center py-24 text-center px-8"
            >
              <Dumbbell className="w-12 h-12 text-[#D1D5DB] mb-3" />
              <p className="text-[#9CA3AF] font-black">No workouts yet</p>
              <p className="text-[13px] text-[#D1D5DB] font-medium mt-1">
                Exercises are being scheduled, check back soon
              </p>
            </motion.div>
          )}
        </div>
      )}

      <AnimatePresence>
        {confirmDay && (
          <ConfirmSheet
            title="Mark Day Complete?"
            message={`Great work! This will log "${confirmDay.label}" as done and update your progress.`}
            confirmLabel="Complete ✓"
            onConfirm={() => handleMarkComplete(confirmDay)}
            onCancel={() => setConfirmDay(null)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {activeVideo && <VideoModal workout={activeVideo} onClose={() => setActiveVideo(null)} />}
      </AnimatePresence>

      <AnimatePresence>
        {settingsOpen && (
          <SettingsSheet
            program={program}
            onRestart={handleRestart}
            onClose={() => setSettingsOpen(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function ProgramBrowseView({
  program,
  days,
  onBack,
}: {
  program: WorkoutProgram;
  days: ProgramDay[];
  onBack: () => void;
}) {
  const [query, setQuery] = useState('');
  const [activeVideo, setActiveVideo] = useState<Workout | null>(null);

  const allEntries = useMemo(() => {
    const entries: { week: number; dayLabel: string; workout: Workout }[] = [];
    for (const day of days) {
      if (day.rest_day) continue;
      const exercises = (day.exercise_ids as unknown as Workout[]) ?? [];
      for (const w of exercises) {
        if (!w?._id) continue;
        entries.push({
          week: day.week_number,
          dayLabel: day.label || `${DOW_FULL[day.day_of_week]} – Week ${day.week_number}`,
          workout: w,
        });
      }
    }
    return entries;
  }, [days]);

  const filtered = useMemo(() => {
    if (!query.trim()) return allEntries;
    const q = query.toLowerCase();
    return allEntries.filter(
      (e) =>
        e.workout.title?.toLowerCase().includes(q) ||
        e.workout.muscle_group?.toLowerCase().includes(q) ||
        e.workout.body_part?.toLowerCase().includes(q) ||
        e.workout.section?.toLowerCase().includes(q) ||
        e.dayLabel.toLowerCase().includes(q),
    );
  }, [allEntries, query]);

  const grouped = useMemo(() => {
    const map = new Map<string, typeof filtered>();
    for (const entry of filtered) {
      const key = `Week ${entry.week} · ${entry.dayLabel}`;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(entry);
    }
    return [...map.entries()];
  }, [filtered]);

  return (
    <div className="fixed inset-0 z-[60] bg-white flex flex-col overflow-hidden">
      <div className="px-4 pt-12 pb-3 border-b border-[#EDE6DF] flex-shrink-0">
        <div className="flex items-center gap-3 mb-3">
          <motion.button
            whileTap={{ scale: 0.92 }}
            transition={SPRING}
            onClick={onBack}
            className="w-9 h-9 flex items-center justify-center rounded-full bg-[#F3F4F6]"
          >
            <ChevronLeft className="w-5 h-5 text-[#1A1A1A]" />
          </motion.button>
          <h2 className="text-[17px] font-bold text-[#1A1A1A] flex-1">All Videos</h2>
          <span className="text-[13px] text-[#9CA3AF]">{allEntries.length} exercises</span>
        </div>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9CA3AF]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search exercises, muscles…"
            className="w-full bg-white border border-[#E5E7EB] rounded-xl pl-9 pr-4 py-2.5 text-[14px] text-[#1A1A1A] placeholder-[#9CA3AF] outline-none focus:border-[#2F5D50]"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-5">
        {grouped.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={SOFT_SPRING}
            className="flex flex-col items-center justify-center py-16 text-center"
          >
            <Search className="w-10 h-10 text-[#D1D5DB] mb-3" />
            <p className="text-[#9CA3AF] text-sm">No exercises match "{query}"</p>
          </motion.div>
        ) : (
          grouped.map(([groupKey, entries]) => (
            <motion.div key={groupKey} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={SOFT_SPRING}>
              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#6B7280] mb-2 px-1">
                {groupKey}
              </p>
              <div className="space-y-2">
                {entries.map(({ workout }, idx) => (
                  <motion.button
                    key={`${workout._id}-${idx}`}
                    whileTap={{ scale: 0.985 }}
                    transition={SPRING}
                    onClick={() => setActiveVideo(workout)}
                    className="w-full flex items-center gap-3 bg-white rounded-2xl border border-[#EDE6DF] overflow-hidden pr-4 shadow-[0_6px_18px_rgba(26,26,26,0.05)]"
                  >
                    <div className="relative w-[80px] h-[72px] flex-shrink-0 bg-[#1A1A1A]">
                      <img
                        src={workoutService.getThumbnailUrl(workout)}
                        alt={workout.title}
                        className="w-full h-full object-cover opacity-90"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = 'none';
                        }}
                      />
                      <div className="absolute inset-0 flex items-center justify-center bg-black/25">
                        <div className="w-7 h-7 rounded-full bg-white/80 flex items-center justify-center">
                          <Play className="w-3 h-3 text-[#1A1A1A] ml-0.5" fill="#1A1A1A" />
                        </div>
                      </div>
                    </div>

                    <div className="flex-1 text-left py-3">
                      <p className="font-bold text-[#1A1A1A] text-[14px] leading-snug">{workout.title}</p>
                      <p className="text-[12px] text-[#9CA3AF] mt-0.5">
                        {workout.muscle_group || workout.body_part || workout.section || ''}
                        {workout.sets && workout.reps ? ` · ${workout.sets}×${workout.reps}` : ''}
                      </p>
                    </div>

                    <ChevronRight className="w-4 h-4 text-[#D1D5DB] flex-shrink-0" />
                  </motion.button>
                ))}
              </div>
            </motion.div>
          ))
        )}
      </div>

      <AnimatePresence>
        {activeVideo && <VideoModal workout={activeVideo} onClose={() => setActiveVideo(null)} />}
      </AnimatePresence>
    </div>
  );
}

// Mapping from Stripe product IDs to App Store IAP product IDs
const STRIPE_TO_APPLE_PRODUCT: Record<string, string> = {
  'sparkd_sazon_product_1': 'com.getsparkd.sazon.beginner_shred',
};

type PurchasePhase = 'idle' | 'processing' | 'verifying' | 'success' | 'error';

interface CachedTxn {
  receipt: string | null;
  jwsRepresentation: string | null;
  productIdentifier: string;
}

function PurchaseModal({
  program,
  onClose,
  onUnlocked,
}: {
  program: WorkoutProgram;
  onClose: () => void;
  onUnlocked?: (program: WorkoutProgram) => void;
}) {
  const { refreshUser } = useAuth();
  const [phase, setPhase] = useState<PurchasePhase>('idle');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [iapPrice, setIapPrice] = useState<string | null>(null);
  const cachedTxnRef = useRef<CachedTxn | null>(null);

  const appleProductId = STRIPE_TO_APPLE_PRODUCT[program.stripe_product_id];
  const isNative = Capacitor.isNativePlatform();

  // Phases where the modal must not close (purchase in flight)
  const locked = phase === 'processing' || phase === 'verifying';

  // Fetch Apple price on native
  useEffect(() => {
    if (!isNative || !appleProductId) return;
    let cancelled = false;
    (async () => {
      try {
        const product = await iapService.getProduct(appleProductId, 'inapp');
        if (!cancelled && product) setIapPrice(product.priceString);
      } catch { /* use fallback price */ }
    })();
    return () => { cancelled = true; };
  }, [isNative, appleProductId]);

  // Post the (possibly cached) transaction to the backend and confirm unlock
  const verifyAndUnlock = useCallback(async (txn: CachedTxn) => {
    setPhase('verifying');
    setErrorMsg('');
    await apiClient.post('/stripe/iap-unlock-workout', {
      receipt: txn.receipt,
      jwsRepresentation: txn.jwsRepresentation,
      apple_product_id: txn.productIdentifier,
      stripe_product_id: program.stripe_product_id,
    });
    // Pull the updated user (which now has the product in purchased_workout_products)
    await refreshUser();
    setPhase('success');
  }, [program.stripe_product_id, refreshUser]);

  const handlePurchase = async () => {
    setErrorMsg('');
    try {
      if (isNative && appleProductId) {
        // Native IAP flow: open Apple's sheet
        setPhase('processing');
        const result = await iapService.purchaseProduct(appleProductId, 'inapp');

        // Cache the transaction so retry can resend without re-charging
        cachedTxnRef.current = {
          receipt: result.receipt,
          jwsRepresentation: result.jwsRepresentation,
          productIdentifier: result.productIdentifier,
        };

        await verifyAndUnlock(cachedTxnRef.current);
      } else {
        // Web Stripe flow is out-of-band; modal can close immediately
        const json = await apiClient.post<{ url: string }>('/stripe/workout-checkout', {
          price_id: program.stripe_price_id,
          stripe_product_id: program.stripe_product_id,
        });

        if (json?.data?.url) {
          window.open(json.data.url, '_blank');
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      const isCancel = /cancel/i.test(msg);
      if (isCancel) {
        // User dismissed Apple's sheet — go back to the offer
        setPhase('idle');
        cachedTxnRef.current = null;
        return;
      }
      console.error('Purchase failed:', err);
      setErrorMsg(msg || 'Something went wrong completing your purchase.');
      setPhase('error');
    }
  };

  // Retry path for "Apple charged but backend failed" — reuses the same txn
  const handleRetry = async () => {
    if (!cachedTxnRef.current) {
      // No cached transaction → start a fresh purchase (rare: error before Apple charged)
      handlePurchase();
      return;
    }
    try {
      await verifyAndUnlock(cachedTxnRef.current);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('Retry unlock failed:', err);
      setErrorMsg(msg || 'Could not reach the server. Please try again.');
      setPhase('error');
    }
  };

  const handleDone = () => {
    onUnlocked?.(program);
    onClose();
  };

  const handleBackdrop = () => {
    if (locked) return; // never close mid-transaction
    onClose();
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] flex items-end justify-center"
      onClick={handleBackdrop}
    >
      <div className="absolute inset-0 bg-black/50" />
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={SOFT_SPRING}
        className="relative bg-white w-full rounded-t-3xl px-6 pt-6 pb-12"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-[#E5E5E5] rounded-full mx-auto mb-6" />

        {phase === 'idle' && (
          <PurchaseOfferBody
            program={program}
            priceLabel={isNative && iapPrice ? iapPrice : program.price_display}
            onBuy={handlePurchase}
          />
        )}

        {(phase === 'processing' || phase === 'verifying') && (
          <PurchaseProcessingBody phase={phase} programName={program.name} />
        )}

        {phase === 'success' && (
          <PurchaseSuccessBody
            program={program}
            onStart={handleDone}
          />
        )}

        {phase === 'error' && (
          <PurchaseErrorBody
            message={errorMsg}
            hasCachedTxn={!!cachedTxnRef.current}
            onRetry={handleRetry}
            onClose={onClose}
          />
        )}
      </motion.div>
    </motion.div>
  );
}

function PurchaseOfferBody({
  program,
  priceLabel,
  onBuy,
}: {
  program: WorkoutProgram;
  priceLabel: string;
  onBuy: () => void;
}) {
  return (
    <>
      <div
        className="w-14 h-14 rounded-2xl mb-4 flex items-center justify-center shadow-[0_12px_28px_rgba(26,26,26,0.10)]"
        style={{
          background: `linear-gradient(135deg, ${program.gradient?.[0] ?? '#2F5D50'}, ${program.gradient?.[1] ?? '#4A7A8A'})`,
        }}
      >
        <Lock className="w-7 h-7 text-white" />
      </div>

      <h2 className="text-xl font-bold text-[#2C2C2C]">{program.name}</h2>
      <p className="text-sm text-[#8A7968] mt-1 mb-5">{program.tagline}</p>

      <div className="bg-[#F5F5F5] rounded-2xl p-4 mb-5 space-y-2">
        <div className="flex items-center gap-2 text-sm text-[#2C2C2C]"><CheckCircle2 className="w-4 h-4 text-[#2F5D50]" /><span>{program.exercise_count > 0 ? `${program.exercise_count}+ exercise videos` : 'Curated exercise videos'}</span></div>
        <div className="flex items-center gap-2 text-sm text-[#2C2C2C]"><CheckCircle2 className="w-4 h-4 text-[#2F5D50]" /><span>Day-by-day schedule over {program.duration}</span></div>
        <div className="flex items-center gap-2 text-sm text-[#2C2C2C]"><CheckCircle2 className="w-4 h-4 text-[#2F5D50]" /><span>Progress tracking & completion</span></div>
        <div className="flex items-center gap-2 text-sm text-[#2C2C2C]"><CheckCircle2 className="w-4 h-4 text-[#2F5D50]" /><span>Sets, reps & coaching cues included</span></div>
      </div>

      <div className="flex items-center justify-between mb-4">
        <span className="text-[#8A7968] text-sm">One-time purchase</span>
        <span className="text-2xl font-bold" style={{ color: program.color }}>{priceLabel}</span>
      </div>

      <motion.button
        whileTap={{ scale: 0.985 }}
        transition={SPRING}
        onClick={onBuy}
        className="flex items-center justify-center gap-2 w-full py-4 rounded-2xl font-bold text-white shadow-[0_10px_24px_rgba(47,93,80,0.24)]"
        style={{ backgroundColor: program.color }}
      >
        <span>Unlock {program.name}</span><ArrowRight className="w-4 h-4" />
      </motion.button>

      <p className="text-center text-xs text-[#8A7968] mt-3">Secure checkout · Instant access</p>
    </>
  );
}

function PurchaseProcessingBody({
  phase,
  programName,
}: {
  phase: 'processing' | 'verifying';
  programName: string;
}) {
  // Step 1 = Apple is confirming payment; Step 2 = our server is verifying & unlocking
  const paymentDone = phase === 'verifying';
  return (
    <div className="py-2" aria-live="polite" aria-busy="true">
      <div className="mx-auto w-20 h-20 rounded-full bg-[#F0EEE8] flex items-center justify-center mb-5">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 1.2, ease: 'linear' }}
        >
          <Loader2 className="w-9 h-9 text-[#2F5D50]" />
        </motion.div>
      </div>

      <h2 className="text-xl font-bold text-center text-[#2C2C2C]">
        {paymentDone ? 'Unlocking your workout…' : 'Completing your purchase…'}
      </h2>
      <p className="text-sm text-[#8A7968] text-center mt-2 mb-5 px-2">
        Please keep the app open. {paymentDone
          ? `We’re verifying your receipt with Apple and unlocking ${programName}.`
          : 'Apple is finalizing your payment. This usually takes just a few seconds.'}
      </p>

      <div className="bg-[#F5F5F5] rounded-2xl p-4 space-y-3">
        <StepRow
          state={paymentDone ? 'done' : 'active'}
          label="Confirming payment with Apple"
        />
        <StepRow
          state={paymentDone ? 'active' : 'pending'}
          label="Verifying receipt on our servers"
        />
        <StepRow
          state="pending"
          label={`Unlocking ${programName}`}
        />
      </div>

      <p className="text-center text-xs text-[#8A7968] mt-4">
        Don’t close the app — we’ll finish in a moment.
      </p>
    </div>
  );
}

function StepRow({ state, label }: { state: 'done' | 'active' | 'pending'; label: string }) {
  return (
    <div className="flex items-center gap-3">
      {state === 'done' && <CheckCircle2 className="w-5 h-5 text-[#2F5D50] shrink-0" />}
      {state === 'active' && (
        <motion.span
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 1.2, ease: 'linear' }}
          className="shrink-0"
        >
          <Loader2 className="w-5 h-5 text-[#2F5D50]" />
        </motion.span>
      )}
      {state === 'pending' && (
        <span className="w-5 h-5 rounded-full border-2 border-[#E5E5E5] shrink-0" />
      )}
      <span
        className={
          state === 'pending'
            ? 'text-sm text-[#8A7968]'
            : 'text-sm font-medium text-[#2C2C2C]'
        }
      >
        {label}
      </span>
    </div>
  );
}

function PurchaseSuccessBody({
  program,
  onStart,
}: {
  program: WorkoutProgram;
  onStart: () => void;
}) {
  return (
    <div className="py-2">
      <motion.div
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={SPRING}
        className="mx-auto w-20 h-20 rounded-full flex items-center justify-center mb-5"
        style={{ backgroundColor: program.color }}
      >
        <CheckCircle2 className="w-10 h-10 text-white" />
      </motion.div>

      <h2 className="text-2xl font-bold text-center text-[#2C2C2C]">You’re in!</h2>
      <p className="text-sm text-[#8A7968] text-center mt-2 mb-6 px-2">
        {program.name} is unlocked on this device and saved to your account. Your first session is ready to go.
      </p>

      <motion.button
        whileTap={{ scale: 0.985 }}
        transition={SPRING}
        onClick={onStart}
        className="flex items-center justify-center gap-2 w-full py-4 rounded-2xl font-bold text-white shadow-[0_10px_24px_rgba(47,93,80,0.24)]"
        style={{ backgroundColor: program.color }}
      >
        <span>Start training</span><ArrowRight className="w-4 h-4" />
      </motion.button>
    </div>
  );
}

function PurchaseErrorBody({
  message,
  hasCachedTxn,
  onRetry,
  onClose,
}: {
  message: string;
  hasCachedTxn: boolean;
  onRetry: () => void;
  onClose: () => void;
}) {
  return (
    <div className="py-2">
      <div className="mx-auto w-20 h-20 rounded-full bg-[#FCEEDE] flex items-center justify-center mb-5">
        <AlertCircle className="w-10 h-10 text-[#B06A4E]" />
      </div>

      <h2 className="text-xl font-bold text-center text-[#2C2C2C]">
        We couldn’t finish the unlock
      </h2>
      <p className="text-sm text-[#8A7968] text-center mt-2 mb-5 px-2">
        {hasCachedTxn
          ? 'Apple confirmed your purchase but our server didn’t respond. You will not be charged again — tap retry to finish unlocking.'
          : (message || 'Something went wrong completing your purchase.')}
      </p>

      <motion.button
        whileTap={{ scale: 0.985 }}
        transition={SPRING}
        onClick={onRetry}
        className="flex items-center justify-center gap-2 w-full py-4 rounded-2xl font-bold text-white shadow-[0_10px_24px_rgba(47,93,80,0.24)]"
        style={{ backgroundColor: '#2F5D50' }}
      >
        <span>{hasCachedTxn ? 'Retry unlock' : 'Try again'}</span>
      </motion.button>

      <button
        type="button"
        onClick={onClose}
        className="block mx-auto mt-3 text-xs text-[#8A7968] underline"
      >
        Close
      </button>
    </div>
  );
}

export function Workouts() {
  const { user } = useAuth();

  const [programs, setPrograms] = useState<WorkoutProgram[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedProgram, setSelectedProgram] = useState<WorkoutProgram | null>(null);
  const [purchaseTarget, setPurchaseTarget] = useState<WorkoutProgram | null>(null);
  const [expressWorkouts, setExpressWorkouts] = useState<Workout[]>([]);
  const [expressLoading, setExpressLoading] = useState(false);

  const loadPrograms = useCallback(async () => {
    setLoading(true);
    try {
      const nextPrograms = await workoutService.getPrograms();
      // Temporarily hide Beginner Shred from the programs list
      setPrograms(nextPrograms.filter((p) => p.stripe_product_id !== 'sparkd_sazon_product_1'));
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPrograms();
  }, [loadPrograms, user?.updatedAt]);

  const handleProgramTap = async (program: WorkoutProgram) => {
    if (!program.unlocked) {
      setPurchaseTarget(program);
      return;
    }

    setSelectedProgram(program);

    if (program.stripe_product_id === 'sparkd_sazon_product_6') {
      setExpressLoading(true);
      workoutService.getWorkouts('sparkd_sazon_product_6')
        .then(setExpressWorkouts)
        .catch(console.error)
        .finally(() => setExpressLoading(false));
    }
  };

  let content;

  if (selectedProgram?.stripe_product_id === 'sparkd_sazon_product_6') {
    content = (
      <WorkoutDayView
        title="30 Minute Express"
        subtitle="Free Workout · All Levels"
        heroSrc={expressHeroImg}
        exercises={expressWorkouts}
        isCompleted={false}
        loading={expressLoading}
        onBack={() => setSelectedProgram(null)}
      />
    );
  } else if (selectedProgram) {
    content = (
      <ProgramWeekView
        program={selectedProgram}
        onBack={() => setSelectedProgram(null)}
      />
    );
  }

  if (!content) {
    return (
      <div className="min-h-screen bg-[#F5F5F5] pb-32">
        <CoachWorkoutsTabs />

        <motion.div
          initial="hidden"
          animate="show"
          variants={staggerContainer}
          className="px-5 pt-6 pb-3"
        >
          <motion.h1 variants={fadeUp} className="text-[26px] font-black text-[#1A1A1A] tracking-tight">
            Your Programs
          </motion.h1>
        </motion.div>

        <div className="px-4 mb-4">
          <a href="https://form.typeform.com/to/WONg0VOJ?utm_source=ig&utm_medium=social&utm_content=link_in_bio" target="_blank" rel="noopener noreferrer">
            <motion.div
              whileTap={{ scale: 0.985 }}
              transition={SPRING}
              className="relative rounded-[20px] overflow-hidden bg-white border border-[#EDE6DF] shadow-[0_12px_28px_rgba(26,26,26,0.08)]"
              style={{ minHeight: 196 }}
            >
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(47,93,80,0.08),transparent_38%)] pointer-events-none" />
              <div className="relative z-10 p-5" style={{ paddingRight: '46%' }}>
                <div className="flex items-center gap-1.5 mb-2">
                  <span className="text-base leading-none">🚀</span>
                  <span className="text-[10px] font-black text-[#2F5D50] uppercase tracking-widest">
                    1:1 Personalized Coaching
                  </span>
                </div>
                <h3 className="text-[#1A1A1A] font-black text-[20px] leading-tight tracking-tight">
                  Want a custom plan built around your body?
                </h3>
                <p className="text-[#6B7280] text-[13px] mt-2 leading-relaxed font-medium">
                  Stop following generic plans. Work 1:1 with a coach who designs everything around you.
                </p>
                <div className="mt-4 inline-flex items-center gap-1.5 bg-[#2F5D50] text-white rounded-full px-5 py-2.5 text-[13px] font-black shadow-[0_10px_24px_rgba(47,93,80,0.30)]">
                  Apply for Coaching <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </div>

              <div className="absolute right-0 top-0 bottom-0 w-[48%] pointer-events-none">
                <img src={salesBannerImg} alt="" className="absolute inset-0 w-full h-full object-cover" />
                <div className="absolute inset-0" style={{ background: 'linear-gradient(to right, #ffffff 0%, rgba(255,255,255,0.2) 50%, transparent 100%)' }} />
              </div>
            </motion.div>
          </a>
        </div>

        <motion.div
          variants={staggerContainer}
          initial="hidden"
          animate="show"
          className="px-4 space-y-3"
        >
          {loading
            ? Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="bg-white rounded-[20px] h-24 animate-pulse border border-[#EDE6DF]" />
              ))
            : programs.length === 0 ? (
              <EmptyState
                icon={Dumbbell}
                title="No programs yet"
                subtitle="Browse workouts to get started"
              />
            ) : programs.map((program) => (
                <motion.div
                  key={program.stripe_product_id}
                  variants={fadeUp}
                  whileTap={{ scale: 0.985 }}
                  transition={SPRING}
                  onClick={() => handleProgramTap(program)}
                  className="relative bg-white rounded-[20px] border border-[#EDE6DF] overflow-hidden cursor-pointer shadow-[0_12px_24px_rgba(26,26,26,0.07)]"
                  style={{ minHeight: 96 }}
                >
                  <div className="absolute right-0 top-0 bottom-0 w-[42%] pointer-events-none overflow-hidden flex items-center justify-center bg-[#F5F5F5]">
                    <img
                      src={program.purchase_type === 'free' ? expressHeroImg : shredHeroImg}
                      alt=""
                      className="w-full h-full object-contain object-center"
                    />
                    <div className="absolute inset-0" style={{ background: 'linear-gradient(to right, #ffffff 0%, rgba(255,255,255,0.1) 50%, transparent 100%)' }} />
                  </div>

                  <div className="relative z-10 px-4 py-4 flex items-center gap-3" style={{ paddingRight: '46%' }}>
                    <div className="flex-1 min-w-0">
                      <div className="mb-2">
                        {program.purchase_type === 'free' ? (
                          <span className="text-[10px] font-black px-2.5 py-1 rounded-full bg-[#EDF4F2] text-[#2F5D50] uppercase tracking-wide">FREE</span>
                        ) : program.unlocked ? (
                          <span className="text-[10px] font-black px-2.5 py-1 rounded-full bg-[#EDF4F2] text-[#2F5D50]">✓ Unlocked</span>
                        ) : (
                          <span className="text-[10px] font-black px-2.5 py-1 rounded-full bg-[#F5F5F5] text-[#6B7280] border border-[#EDE6DF]">
                            {program.price_display} · Locked
                          </span>
                        )}
                      </div>

                      <h3 className="font-black text-[#1A1A1A] text-[17px] leading-tight tracking-tight">{program.name}</h3>
                      <p className="text-[#6B7280] text-[13px] mt-0.5 leading-snug font-medium">{program.tagline}</p>

                      <div className="flex items-center gap-3 mt-2">
                        <span className="text-[#6B7280] text-[12px] font-semibold flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          {program.duration}
                        </span>
                        {program.exercise_count > 0 && (
                          <span className="text-[#6B7280] text-[12px] font-semibold flex items-center gap-1">
                            <Dumbbell className="w-3.5 h-3.5" />
                            {program.exercise_count} exercises
                          </span>
                        )}
                      </div>
                    </div>

                    <motion.div
                      whileTap={{ scale: 0.94 }}
                      transition={SPRING}
                      className={`flex-shrink-0 w-9 h-9 rounded-full flex items-center justify-center ${
                        program.unlocked ? 'bg-[#EDF4F2]' : 'bg-[#F5F5F5]'
                      }`}
                    >
                      {program.unlocked ? (
                        <ChevronRight className="w-5 h-5 text-[#2F5D50]" strokeWidth={2.5} />
                      ) : (
                        <Lock className="w-4 h-4 text-[#ADADAD]" strokeWidth={2} />
                      )}
                    </motion.div>
                  </div>
                </motion.div>
              ))}
        </motion.div>

        <AnimatePresence>
          {purchaseTarget && (
            <PurchaseModal
              program={purchaseTarget}
              onClose={() => setPurchaseTarget(null)}
              onUnlocked={async (p) => {
                // Re-fetch programs so the card flips to unlocked immediately,
                // then take the user straight into the newly unlocked program.
                await loadPrograms();
                setPurchaseTarget(null);
                setSelectedProgram({ ...p, unlocked: true });
              }}
            />
          )}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F5F5]">
      <CoachWorkoutsTabs />
      {content}
    </div>
  );
}