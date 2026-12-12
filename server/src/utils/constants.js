// Single source of truth for enum values shared by models, transition rules and validators.

export const STATUSES = Object.freeze(['triggered', 'acknowledged', 'resolved']);

// Statuses in which an incident still absorbs new alerts with the same fingerprint.
export const OPEN_STATUSES = Object.freeze(['triggered', 'acknowledged']);

// Ordered most to least severe; alert escalation relies on this order.
export const SEVERITIES = Object.freeze(['critical', 'warning', 'info']);

export const ENVIRONMENTS = Object.freeze(['prod', 'staging', 'dev']);

export const TIMELINE_TYPES = Object.freeze([
  'created',
  'status_change',
  'severity_change',
  'note',
  'alert',
]);
