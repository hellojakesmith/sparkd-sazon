import { apiClient } from './api';

export interface WeightEntry {
  _id?: string;
  date: string; // YYYY-MM-DD
  weightKg: number;
  source: 'healthkit' | 'manual';
  createdAt?: string;
  updatedAt?: string;
}

export interface UpsertWeightInput {
  /** Defaults to today server-side */
  date?: string;
  weightKg: number;
  source: 'healthkit' | 'manual';
}

export const weightService = {
  /** Most recent weight reading (or null if none on file). */
  async getLatest(): Promise<WeightEntry | null> {
    const response = await apiClient.get<WeightEntry | null>('/weight');
    return response.data ?? null;
  },

  /** Range query for trend charts (inclusive on both ends). */
  async getRange(start: string, end: string): Promise<WeightEntry[]> {
    const response = await apiClient.get<WeightEntry[]>(
      `/weight/range?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`
    );
    return response.data ?? [];
  },

  async upsert(input: UpsertWeightInput): Promise<WeightEntry> {
    const response = await apiClient.post<WeightEntry>('/weight', input);
    if (!response.data) throw new Error(response.message || 'Failed to save weight');
    return response.data;
  },

  /**
   * Bulk-upsert up to 500 entries per call. Used by the one-time HealthKit
   * history backfill on initial connect.
   */
  async bulkUpsert(entries: UpsertWeightInput[]): Promise<{ accepted: number; upserted: number; modified: number }> {
    if (entries.length === 0) return { accepted: 0, upserted: 0, modified: 0 };
    const CHUNK = 500;
    let totalAccepted = 0, totalUpserted = 0, totalModified = 0;
    for (let i = 0; i < entries.length; i += CHUNK) {
      const slice = entries.slice(i, i + CHUNK);
      const response = await apiClient.post<{ accepted: number; upserted: number; modified: number }>(
        '/weight/bulk',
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
