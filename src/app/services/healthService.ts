import { Capacitor } from '@capacitor/core';
import { Health } from '@capgo/capacitor-health';

/**
 * Apple HealthKit bridge (iOS only).
 *
 * Every method gracefully no-ops on non-iOS platforms so callers don't need to
 * branch. Connection preference is persisted to localStorage (per-device) since
 * HealthKit is itself a per-device system.
 *
 * Phase 2 scope:
 *   read:  weight, steps, calories (active), exercise minutes, sleep
 *   write: weight (so manual entries sync back to the Health app)
 */

// 'workouts' (HKWorkoutType) covers explicit sessions logged by the user or
// third-party apps (Strava, Nike Run Club, Apple Workouts, etc.). We prefer
// this over 'exerciseTime' because exerciseTime is the auto-computed Apple
// Watch "Exercise" ring — many users don't have it, while almost everyone
// with logged workouts will have those.
const READ_TYPES = ['weight', 'steps', 'calories', 'workouts', 'sleep'] as const;
const WRITE_TYPES = ['weight'] as const;

export interface HealthPermissions {
  weight: boolean;
  steps: boolean;
  activeEnergy: boolean;
  exercise: boolean;
  sleep: boolean;
}

export type HealthConnectionState = 'none' | 'partial' | 'full';

const CONNECT_PREF_KEY = 'nv:healthkit:connected';

function isIOS(): boolean {
  return Capacitor.getPlatform() === 'ios';
}

function startOfTodayISO(): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

function startOfYesterdayISO(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

function nowISO(): string {
  return new Date().toISOString();
}

function lookbackISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

function permsFromReadAuthorized(readAuthorized: string[]): HealthPermissions {
  const granted = new Set(readAuthorized);
  return {
    weight: granted.has('weight'),
    steps: granted.has('steps'),
    activeEnergy: granted.has('calories'),
    exercise: granted.has('workouts'),
    sleep: granted.has('sleep'),
  };
}

function connectionStateFromPerms(p: HealthPermissions): HealthConnectionState {
  const all = [p.weight, p.steps, p.activeEnergy, p.exercise, p.sleep];
  const granted = all.filter(Boolean).length;
  if (granted === 0) return 'none';
  if (granted === all.length) return 'full';
  return 'partial';
}

export const healthService = {
  isSupported(): boolean {
    return isIOS();
  },

  getStoredPreference(): boolean {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(CONNECT_PREF_KEY) === '1';
  },

  setStoredPreference(connected: boolean): void {
    if (typeof window === 'undefined') return;
    if (connected) window.localStorage.setItem(CONNECT_PREF_KEY, '1');
    else window.localStorage.removeItem(CONNECT_PREF_KEY);
  },

  connectionStateFromPerms,

  async checkAuthorization(): Promise<HealthPermissions> {
    if (!isIOS()) return { weight: false, steps: false, activeEnergy: false, exercise: false, sleep: false };
    try {
      const status = await Health.checkAuthorization({ read: [...READ_TYPES] });
      return permsFromReadAuthorized(status.readAuthorized);
    } catch {
      return { weight: false, steps: false, activeEnergy: false, exercise: false, sleep: false };
    }
  },

  async requestAuthorization(): Promise<HealthPermissions> {
    if (!isIOS()) return { weight: false, steps: false, activeEnergy: false, exercise: false, sleep: false };
    const status = await Health.requestAuthorization({
      read: [...READ_TYPES],
      write: [...WRITE_TYPES],
    });
    const perms = permsFromReadAuthorized(status.readAuthorized);
    const anyGranted = Object.values(perms).some(Boolean);
    healthService.setStoredPreference(anyGranted);
    return perms;
  },

  /** Most recent weight reading (kg). */
  async readLatestWeightKg(): Promise<number | null> {
    if (!isIOS()) return null;
    try {
      const { samples } = await Health.readSamples({
        dataType: 'weight',
        startDate: lookbackISO(180),
        endDate: nowISO(),
        limit: 1,
      });
      if (samples.length === 0) return null;
      const s = samples[0];
      return s.unit === 'kilogram' ? s.value : null;
    } catch {
      return null;
    }
  },

  async readTodayStepCount(): Promise<number | null> {
    if (!isIOS()) return null;
    try {
      // queryAggregated uses HKStatisticsCollectionQuery (what Apple Health
      // itself uses) — sums across sources without double-counting iPhone +
      // Watch samples that cover the same time window.
      const { samples } = await Health.queryAggregated({
        dataType: 'steps',
        startDate: startOfTodayISO(),
        endDate: nowISO(),
        bucket: 'day',
        aggregation: 'sum',
      });
      return samples.reduce((sum, s) => sum + (s.value || 0), 0);
    } catch {
      return null;
    }
  },

  async readTodayActiveCalories(): Promise<number | null> {
    if (!isIOS()) return null;
    try {
      const { samples } = await Health.queryAggregated({
        dataType: 'calories',
        startDate: startOfTodayISO(),
        endDate: nowISO(),
        bucket: 'day',
        aggregation: 'sum',
      });
      return samples.reduce((sum, s) => sum + (s.value || 0), 0);
    } catch {
      return null;
    }
  },

  /** Returns total exercise minutes + session count for today (from logged workouts). */
  async readTodayExercise(): Promise<{ minutes: number; sessions: number } | null> {
    if (!isIOS()) return null;
    try {
      const { workouts } = await Health.queryWorkouts({
        startDate: startOfTodayISO(),
        endDate: nowISO(),
        limit: 200,
      });
      // duration is in seconds
      const totalSeconds = workouts.reduce((sum, w) => sum + (w.duration || 0), 0);
      return {
        minutes: Math.round(totalSeconds / 60),
        sessions: workouts.length,
      };
    } catch {
      return null;
    }
  },

  /** Total minutes asleep during the night that ended this morning. */
  async readLastNightSleepMinutes(): Promise<number | null> {
    if (!isIOS()) return null;
    try {
      const { samples } = await Health.readSamples({
        dataType: 'sleep',
        startDate: startOfYesterdayISO(),
        endDate: nowISO(),
        limit: 500,
      });
      return mergeAsleepMinutes(samples);
    } catch {
      return null;
    }
  },

  async writeWeightKg(kg: number, at: Date = new Date()): Promise<void> {
    if (!isIOS()) return;
    try {
      await Health.saveSample({
        dataType: 'weight',
        value: kg,
        unit: 'kilogram',
        startDate: at.toISOString(),
        endDate: at.toISOString(),
      });
    } catch {
      // Best-effort — silently ignore
    }
  },

  // ─────────────────────────────────────────────────────────────────────────
  // Historic backfill helpers
  //
  // Reads Apple Health in 1-year chunks going backwards, stopping early once
  // a chunk returns no samples. This avoids OOMing the plugin on users with
  // many years of data.
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * Read weight history grouped by local-calendar date — one (latest) reading
   * per day. Set maxYearsBack to limit the lookback (default: 20 years).
   */
  async readWeightHistory(maxYearsBack: number = 20): Promise<{ date: string; weightKg: number }[]> {
    if (!isIOS()) return [];
    const perDay = new Map<string, { kg: number; at: number }>();
    const now = new Date();
    let cursorEnd = new Date(now);
    for (let yearChunk = 0; yearChunk < maxYearsBack; yearChunk++) {
      const start = new Date(cursorEnd);
      start.setFullYear(start.getFullYear() - 1);
      try {
        const { samples } = await Health.readSamples({
          dataType: 'weight',
          startDate: start.toISOString(),
          endDate: cursorEnd.toISOString(),
          limit: 10_000,
        });
        if (samples.length === 0) break;
        for (const s of samples) {
          if (s.unit !== 'kilogram') continue;
          const at = new Date(s.startDate);
          const dateKey = toLocalDateString(at);
          const existing = perDay.get(dateKey);
          if (!existing || at.getTime() > existing.at) {
            perDay.set(dateKey, { kg: s.value, at: at.getTime() });
          }
        }
      } catch {
        break;
      }
      cursorEnd = start;
    }
    return Array.from(perDay.entries())
      .map(([date, { kg }]) => ({ date, weightKg: Math.round(kg * 10) / 10 }))
      .sort((a, b) => a.date.localeCompare(b.date));
  },

  /**
   * Read activity (steps, active calories, exercise time, sleep) bucketed
   * by local-calendar date. Sleep is associated with the wake-up date.
   */
  async readDailyActivitySummaries(maxYearsBack: number = 20): Promise<Array<{
    date: string;
    steps?: number;
    activeCalories?: number;
    workoutMinutes?: number;
    workoutSessions?: number;
    sleepMinutes?: number;
  }>> {
    if (!isIOS()) return [];
    const buckets = new Map<string, {
      steps: number;
      activeCalories: number;
      workoutMinutes: number;
      workoutSessions: number;
      sleepMinutes: number;
    }>();
    const ensure = (date: string) => {
      let b = buckets.get(date);
      if (!b) {
        b = { steps: 0, activeCalories: 0, workoutMinutes: 0, workoutSessions: 0, sleepMinutes: 0 };
        buckets.set(date, b);
      }
      return b;
    };

    const now = new Date();
    let cursorEnd = new Date(now);
    for (let yearChunk = 0; yearChunk < maxYearsBack; yearChunk++) {
      const start = new Date(cursorEnd);
      start.setFullYear(start.getFullYear() - 1);
      let chunkHadAny = false;

      // Steps + calories: use aggregated daily buckets (dedupes across sources
      // the same way Apple Health does).
      for (const dataType of ['steps', 'calories'] as const) {
        try {
          const { samples } = await Health.queryAggregated({
            dataType,
            startDate: start.toISOString(),
            endDate: cursorEnd.toISOString(),
            bucket: 'day',
            aggregation: 'sum',
          });
          if (samples.length === 0) continue;
          chunkHadAny = true;
          for (const s of samples) {
            if (!s.value) continue;
            const dateKey = toLocalDateString(new Date(s.startDate));
            const bucket = ensure(dateKey);
            if (dataType === 'steps') bucket.steps += s.value;
            else bucket.activeCalories += s.value;
          }
        } catch {
          // Some data types may not be readable; carry on with the rest
        }
      }

      // Sleep: aggregation isn't supported (categorical). Read raw samples and
      // merge overlapping intervals per wake-up day to avoid double-counting
      // stage breakdowns and multi-source overlap.
      try {
        const { samples } = await Health.readSamples({
          dataType: 'sleep',
          startDate: start.toISOString(),
          endDate: cursorEnd.toISOString(),
          limit: 50_000,
        });
        if (samples.length > 0) {
          chunkHadAny = true;
          // Group by wake-up day (sleep crosses midnight — bucket by end date)
          const perWakeDate = new Map<string, typeof samples>();
          for (const s of samples) {
            const wakeDateKey = toLocalDateString(new Date(s.endDate));
            const arr = perWakeDate.get(wakeDateKey) ?? [];
            arr.push(s);
            perWakeDate.set(wakeDateKey, arr);
          }
          for (const [wakeDateKey, group] of perWakeDate) {
            const minutes = mergeAsleepMinutes(group);
            if (minutes > 0) ensure(wakeDateKey).sleepMinutes += minutes;
          }
        }
      } catch {
        // Sleep may not be readable; carry on
      }
      // Workouts query separately — different API. Each workout has a
      // duration (seconds) and a startDate; bucket by the date the workout
      // started, sum durations as minutes, count sessions.
      try {
        const { workouts } = await Health.queryWorkouts({
          startDate: start.toISOString(),
          endDate: cursorEnd.toISOString(),
          limit: 10_000,
        });
        if (workouts.length > 0) {
          chunkHadAny = true;
          for (const w of workouts) {
            const startMoment = new Date(w.startDate);
            const dateKey = toLocalDateString(startMoment);
            const bucket = ensure(dateKey);
            bucket.workoutMinutes += (w.duration || 0) / 60;
            bucket.workoutSessions += 1;
          }
        }
      } catch {
        // Plugin may throw if user denied workouts permission
      }
      if (!chunkHadAny) break;
      cursorEnd = start;
    }

    return Array.from(buckets.entries())
      .map(([date, b]) => ({
        date,
        steps: b.steps > 0 ? Math.round(b.steps) : undefined,
        activeCalories: b.activeCalories > 0 ? Math.round(b.activeCalories) : undefined,
        workoutMinutes: b.workoutMinutes > 0 ? Math.round(b.workoutMinutes) : undefined,
        workoutSessions: b.workoutSessions > 0 ? b.workoutSessions : undefined,
        sleepMinutes: b.sleepMinutes > 0 ? Math.round(b.sleepMinutes) : undefined,
      }))
      .filter((e) => e.steps != null || e.activeCalories != null || e.workoutMinutes != null || e.sleepMinutes != null)
      .sort((a, b) => a.date.localeCompare(b.date));
  },
};

function toLocalDateString(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const ASLEEP_STATES: ReadonlySet<string> = new Set(['asleep', 'deep', 'light', 'rem']);

interface SleepIntervalSample {
  startDate: string;
  endDate: string;
  sleepState?: string;
}

// Apple Health emits multiple overlapping sleep samples per session: a
// session-spanning 'asleep' sample plus per-stage breakdowns (deep/light/rem),
// often duplicated across sources (Watch + 3rd-party trackers). Summing
// durations double-counts; merging intervals matches what Apple Health shows.
function mergeAsleepMinutes(samples: SleepIntervalSample[]): number {
  const intervals: Array<[number, number]> = [];
  for (const s of samples) {
    if (s.sleepState && !ASLEEP_STATES.has(s.sleepState)) continue;
    const start = new Date(s.startDate).getTime();
    const end = new Date(s.endDate).getTime();
    if (Number.isFinite(start) && Number.isFinite(end) && end > start) {
      intervals.push([start, end]);
    }
  }
  if (intervals.length === 0) return 0;
  intervals.sort((a, b) => a[0] - b[0]);
  let totalMs = 0;
  let [curStart, curEnd] = intervals[0];
  for (let i = 1; i < intervals.length; i++) {
    const [s, e] = intervals[i];
    if (s <= curEnd) {
      curEnd = Math.max(curEnd, e);
    } else {
      totalMs += curEnd - curStart;
      curStart = s;
      curEnd = e;
    }
  }
  totalMs += curEnd - curStart;
  return Math.round(totalMs / 60_000);
}
