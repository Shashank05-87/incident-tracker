// One fetch wrapper for the whole app: JSON in, JSON out, and a single error type.

export const NETWORK_ERROR_MESSAGE = 'Network error — could not reach the server';

/**
 * An HTTP or network failure. `status` is the HTTP status (0 when the request never got a response),
 * `details` is whatever the backend put in `error.details` (field errors, or null).
 */
export class ApiError extends Error {
  constructor(status, message, details = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

const isAbort = (err, signal) => err?.name === 'AbortError' || signal?.aborted === true;

// Drops empty values so the URL never carries `?status=`.
export function buildQuery(params = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

async function readJson(res) {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * Calls the backend. Resolves to the parsed JSON body (null for empty bodies such as 204).
 * Rejects with an ApiError, except for an aborted request, whose AbortError is re-thrown untouched
 * so callers can tell "cancelled" apart from "failed".
 */
export async function apiFetch(path, { method = 'GET', body, params, signal } = {}) {
  const headers = { Accept: 'application/json' };
  const init = { method, headers, signal };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch(`${path}${buildQuery(params)}`, init);
  } catch (err) {
    if (isAbort(err, signal)) throw err;
    throw new ApiError(0, NETWORK_ERROR_MESSAGE);
  }

  let payload;
  try {
    payload = await readJson(res);
  } catch (err) {
    // The body stream itself failed (connection dropped mid-response, or aborted).
    if (isAbort(err, signal)) throw err;
    throw new ApiError(res.status || 0, NETWORK_ERROR_MESSAGE);
  }

  if (!res.ok) {
    const error = payload?.error;
    const message =
      typeof error?.message === 'string' && error.message
        ? error.message
        : `Request failed (HTTP ${res.status})`;
    throw new ApiError(res.status, message, error?.details ?? null);
  }

  return payload;
}
