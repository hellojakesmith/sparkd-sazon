/**
 * One API base for the whole app. Default is same-origin: on Vercel the
 * top-level rewrites send /api/* to the backend service, and locally the
 * Vite dev proxy (vite.config.ts) sends it to the backend on :8000.
 * VITE_API_URL overrides both (split hosting / a different local port).
 */
export const API_BASE_URL = (import.meta.env.VITE_API_URL || '/api/v1').replace(/\/$/, '');
