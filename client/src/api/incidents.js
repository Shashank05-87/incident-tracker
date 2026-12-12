import { apiFetch } from './client.js';

/** GET /api/incidents → { data: Incident[], pagination: { page, limit, total, pages } } */
export function listIncidents(params = {}, { signal } = {}) {
  return apiFetch('/api/incidents', { params, signal });
}

/** GET /api/stats → { byStatus, openBySeverity, mtta, mttr, alerts: { total, deduplicated } } */
export function getStats(params = {}, { signal } = {}) {
  return apiFetch('/api/stats', { params, signal });
}
