import { apiFetch } from './client.js';

/**
 * POST /api/alerts { title, service, severity, source, environment?, description?, fingerprint? }
 * → { deduplicated, incident }: 201 with deduplicated false when it opened a new incident, 200 with
 * deduplicated true when it was folded into an open one.
 */
export function sendAlert(body, { signal } = {}) {
  return apiFetch('/api/alerts', { method: 'POST', body, signal });
}
