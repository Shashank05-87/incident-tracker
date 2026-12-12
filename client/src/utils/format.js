export const EMPTY = '—';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const isValidMs = (ms) => typeof ms === 'number' && Number.isFinite(ms) && ms >= 0;

/**
 * Compact duration, always floored: 47s, 29m, 2h 33m, 3d 4h. A zero second part is dropped
 * ("2h", "3d"). null, undefined, NaN and negative values give "—".
 */
export function formatDuration(ms) {
  if (!isValidMs(ms)) return EMPTY;

  if (ms < MINUTE) return `${Math.floor(ms / SECOND)}s`;
  if (ms < HOUR) return `${Math.floor(ms / MINUTE)}m`;

  if (ms < DAY) {
    const h = Math.floor(ms / HOUR);
    const m = Math.floor((ms % HOUR) / MINUTE);
    return m ? `${h}h ${m}m` : `${h}h`;
  }

  const d = Math.floor(ms / DAY);
  const h = Math.floor((ms % DAY) / HOUR);
  return h ? `${d}d ${h}h` : `${d}d`;
}

function toTime(value) {
  if (value === null || value === undefined || value === '') return NaN;
  return value instanceof Date ? value.getTime() : new Date(value).getTime();
}

/**
 * Absolute local date and time, e.g. for a hover title next to timeAgo. Missing or invalid → "—".
 */
export function formatDateTime(value) {
  const ms = toTime(value);
  if (Number.isNaN(ms)) return EMPTY;
  return new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'medium' });
}

/**
 * Relative time: "just now", "5m ago", "3h ago", "12d ago". Accepts a Date, ISO string or epoch ms.
 * Future times (clock skew between server and browser) read as "just now"; missing or invalid → "—".
 */
export function timeAgo(date, now = Date.now()) {
  const then = toTime(date);
  const nowMs = toTime(now);
  if (Number.isNaN(then) || Number.isNaN(nowMs)) return EMPTY;

  const diff = nowMs - then;
  if (diff < MINUTE) return 'just now';
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)}m ago`;
  if (diff < DAY) return `${Math.floor(diff / HOUR)}h ago`;
  return `${Math.floor(diff / DAY)}d ago`;
}
