import { apiFetch } from './client.js';

const incidentPath = (id) => `/api/incidents/${encodeURIComponent(id)}`;

/** GET /api/incidents → { data: Incident[], pagination: { page, limit, total, pages } } */
export function listIncidents(params = {}, { signal } = {}) {
  return apiFetch('/api/incidents', { params, signal });
}

/** GET /api/stats → { byStatus, openBySeverity, mtta, mttr, alerts: { total, deduplicated } } */
export function getStats(params = {}, { signal } = {}) {
  return apiFetch('/api/stats', { params, signal });
}

/** GET /api/incidents/:id → Incident (404 when missing, 400 for a malformed id) */
export function getIncident(id, { signal } = {}) {
  return apiFetch(incidentPath(id), { signal });
}

/** POST /api/incidents { title, service, severity, environment?, description?, source?, assignee? } → 201 Incident */
export function createIncident(body, { signal } = {}) {
  return apiFetch('/api/incidents', { method: 'POST', body, signal });
}

/** PATCH /api/incidents/:id with any of title/description/service/environment/source/severity/assignee → Incident */
export function updateIncident(id, patch, { signal } = {}) {
  return apiFetch(incidentPath(id), { method: 'PATCH', body: patch, signal });
}

/** DELETE /api/incidents/:id → 204 (resolves to null) */
export function deleteIncident(id, { signal } = {}) {
  return apiFetch(incidentPath(id), { method: 'DELETE', signal });
}

/** POST /api/incidents/:id/acknowledge { assignee } → Incident (409 unless triggered) */
export function acknowledgeIncident(id, { assignee }, { signal } = {}) {
  return apiFetch(`${incidentPath(id)}/acknowledge`, { method: 'POST', body: { assignee }, signal });
}

/**
 * POST /api/incidents/:id/resolve { summary?, rootCause?, author? } → Incident (409 unless acknowledged;
 * 400 with per-field details when a critical incident is missing summary or rootCause).
 */
export function resolveIncident(id, body = {}, { signal } = {}) {
  return apiFetch(`${incidentPath(id)}/resolve`, { method: 'POST', body, signal });
}

/** POST /api/incidents/:id/reopen { reason?, author? } → Incident (409 unless resolved) */
export function reopenIncident(id, body = {}, { signal } = {}) {
  return apiFetch(`${incidentPath(id)}/reopen`, { method: 'POST', body, signal });
}

/** POST /api/incidents/:id/notes { message, author? } → 201 Incident */
export function addNote(id, body, { signal } = {}) {
  return apiFetch(`${incidentPath(id)}/notes`, { method: 'POST', body, signal });
}
