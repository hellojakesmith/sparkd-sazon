import { apiClient } from './api';

export interface Workout {
  _id: string;
  title: string;
  body_part: string;
  category: string;
  muscle_group: string;
  section: string;
  sets?: number;
  reps?: number;
  reps_note?: string;
  stripe_product_id: string;
  video_content_type?: string;
  thumbnail_content_type?: string;
  source_video_url?: string;
  source_thumbnail_url?: string;
  video_file_id?: string;
  thumbnail_file_id?: string;
  duration_seconds?: number;
  tags?: string[];
  createdAt: string;
}

export interface WorkoutProgram {
  _id?: string;
  stripe_product_id: string;
  stripe_price_id: string;
  name: string;
  tagline: string;
  duration: string;
  image_url?: string;
  price: number;
  price_display: string;
  purchase_type: 'free' | 'one_time' | 'upsell' | 'subscription';
  type: 'app' | 'workout' | 'coaching' | 'nutrition';
  digital: boolean;
  visible: boolean;
  is_active: boolean;
  color: string;
  gradient: string[];
  unlocked: boolean;
  exercise_count: number;
}

export interface ProgramDay {
  _id: string;
  stripe_product_id: string;
  day_index: number;
  week_number: number;
  day_of_week: number;
  label: string;
  rest_day: boolean;
  exercise_ids: Workout[];
  estimated_minutes: number;
  is_today: boolean;
  is_past: boolean;
  is_future: boolean;
  completed: boolean;
}

export interface ProgramSchedule {
  enrolled: boolean;
  start_date?: string;
  current_day_index?: number;
  completed_day_indices: number[];
  days: ProgramDay[];
}

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1';
const DEFAULT_CACHE_TTL_MS = 5 * 60 * 1000;

type CacheEntry<T> = {
  value: T;
  expiresAt: number;
};

const workoutsCache = new Map<string, CacheEntry<Workout[]>>();
const scheduleCache = new Map<string, CacheEntry<ProgramSchedule>>();

let cachedPrograms: CacheEntry<WorkoutProgram[]> | null = null;

const now = () => Date.now();

function getFromCache<T>(entry: CacheEntry<T> | null): T | null {
  if (!entry) return null;
  if (entry.expiresAt <= now()) return null;
  return entry.value;
}

function getFromMapCache<T>(cache: Map<string, CacheEntry<T>>, key: string): T | null {
  const cached = cache.get(key);
  if (!cached) return null;
  if (cached.expiresAt <= now()) {
    cache.delete(key);
    return null;
  }
  return cached.value;
}

function setMapCache<T>(cache: Map<string, CacheEntry<T>>, key: string, value: T, ttlMs = DEFAULT_CACHE_TTL_MS) {
  cache.set(key, { value, expiresAt: now() + ttlMs });
}

function invalidateProgramCache(stripe_product_id?: string) {
  cachedPrograms = null;
  if (stripe_product_id) {
    scheduleCache.delete(stripe_product_id);
    workoutsCache.delete(stripe_product_id);
  } else {
    scheduleCache.clear();
    workoutsCache.clear();
  }
}

export const workoutService = {
  async getPrograms(options?: { forceRefresh?: boolean }): Promise<WorkoutProgram[]> {
    if (!options?.forceRefresh) {
      const cached = getFromCache(cachedPrograms);
      if (cached) return cached;
    }

    const res = await apiClient.get<{ data: WorkoutProgram[] }>('/workouts/programs');
    const programs = res.data ?? [];
    cachedPrograms = { value: programs, expiresAt: now() + DEFAULT_CACHE_TTL_MS };
    return programs;
  },

  async getWorkouts(stripe_product_id: string, options?: { forceRefresh?: boolean }): Promise<Workout[]> {
    if (!options?.forceRefresh) {
      const cached = getFromMapCache(workoutsCache, stripe_product_id);
      if (cached) return cached;
    }

    const res = await apiClient.get<{ data: Workout[] }>(`/workouts?product=${stripe_product_id}`);
    const workouts = res.data ?? [];
    setMapCache(workoutsCache, stripe_product_id, workouts);
    return workouts;
  },

  async getSchedule(stripe_product_id: string, options?: { forceRefresh?: boolean }): Promise<ProgramSchedule> {
    if (!options?.forceRefresh) {
      const cached = getFromMapCache(scheduleCache, stripe_product_id);
      if (cached) return cached;
    }

    const res = await apiClient.get<{ data: ProgramSchedule }>(`/workouts/schedule/${stripe_product_id}`);
    const schedule = res.data ?? { enrolled: false, completed_day_indices: [], days: [] };
    setMapCache(scheduleCache, stripe_product_id, schedule);
    return schedule;
  },

  async enroll(stripe_product_id: string): Promise<void> {
    await apiClient.post('/workouts/enroll', { stripe_product_id });
    invalidateProgramCache(stripe_product_id);
  },

  async completeDay(stripe_product_id: string, day_index: number): Promise<void> {
    await apiClient.post('/workouts/complete-day', { stripe_product_id, day_index });
    scheduleCache.delete(stripe_product_id);
  },

  async uncompleteDay(stripe_product_id: string, day_index: number): Promise<void> {
    await apiClient.post('/workouts/uncomplete-day', { stripe_product_id, day_index });
    scheduleCache.delete(stripe_product_id);
  },

  async restart(stripe_product_id: string): Promise<void> {
    await apiClient.post('/workouts/enroll', { stripe_product_id });
    scheduleCache.delete(stripe_product_id);
  },

  clearCache(stripe_product_id?: string): void {
    invalidateProgramCache(stripe_product_id);
  },

  getThumbnailUrl(workout: Workout): string {
    // Always route through our backend — serves GridFS if stored there,
    // or proxies S3 with correct Referer header if not. Never use S3 URLs
    // directly (Everfit's bucket blocks requests without their Referer).
    return `${API_BASE}/workouts/${workout._id}/thumbnail`;
  },

  getVideoUrl(workout: Workout): string {
    return `${API_BASE}/workouts/${workout._id}/video`;
  },
};
