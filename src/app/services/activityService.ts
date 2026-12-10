import { apiClient } from './api';

export interface ActivityEntry {
  _id?: string;
  date: string; // YYYY-MM-DD
  steps?: number | null;
  activeCalories?: number | null;
  workoutMinutes?: number | null;
  workoutSessions?: number | null;
  sleepMinutes?: number | null;
  source: 'healthkit' | 'manual';
  createdAt?: string;
  updatedAt?: string;
}

export interface UpsertActivityInput {
  /** Defaults to today server-side */
  date?: string;
  steps?: number;
  activeCalories?: number;
  workoutMinutes?: number;
  workoutSessions?: number;
  sleepMinutes?: number;
  source: 'healthkit' | 'manual';
}

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export const activityService = {
  async getToday(date?: string): Promise<ActivityEntry | null> {
    const target = date ?? todayISO();
    const response = await apiClient.get<ActivityEntry | null>(
      `/activity?date=${encodeURIComponent(target)}`
    );
    return response.data ?? null;
  },

  async getRange(start: string, end: string): Promise<ActivityEntry[]> {
    const response = await apiClient.get<ActivityEntry[]>(
      `/activity/range?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`
    );
    return response.data ?? [];
  },

  async upsert(input: UpsertActivityInput): Promise<ActivityEntry> {
    const response = await apiClient.post<ActivityEntry>('/activity', input);
    if (!response.data) throw new Error(response.message || 'Failed to save activity');
    return response.data;
  },

  /**
   * Bulk-upsert up to 500 entries per call. Used by the one-time HealthKit
   * history backfill on initial connect. Returns { accepted, upserted, modified }.
   */
  async bulkUpsert(entries: UpsertActivityInput[]): Promise<{ accepted: number; upserted: number; modified: number }> {
    if (entries.length === 0) return { accepted: 0, upserted: 0, modified: 0 };
    const CHUNK = 500;
    let totalAccepted = 0, totalUpserted = 0, totalModified = 0;
    for (let i = 0; i < entries.length; i += CHUNK) {
      const slice = entries.slice(i, i + CHUNK);
      const response = await apiClient.post<{ accepted: number; upserted: number; modified: number }>(
        '/activity/bulk',
        { entries: slice }
      );
      if (response.data) {
        totalAccepted += response.data.accepted;
        totalUpserted += response.data.upserted;
        totalModified += response.data.modified;
      }
    }
    return { accepted: totalAccepted, upserted: totalUpserted, modified: totalModified };
  },
};
