// Incident status-transition rules. Pure module: no Mongoose, no I/O.
// The status and severity lists live in ./constants.js and are re-exported here for convenience.

export { STATUSES, SEVERITIES } from './constants.js';

// resolved -> triggered is a reopen.
export const ALLOWED = Object.freeze({
  triggered: Object.freeze(['acknowledged']),
  acknowledged: Object.freeze(['resolved']),
  resolved: Object.freeze(['triggered']),
});

/**
 * Whether an incident may move from status `from` to status `to`.
 * Unknown or non-string input returns false rather than throwing; Object.hasOwn
 * keeps prototype keys such as "constructor" or "__proto__" from matching.
 */
export function canTransition(from, to) {
  if (typeof from !== 'string' || !Object.hasOwn(ALLOWED, from)) return false;
  return ALLOWED[from].includes(to);
}
