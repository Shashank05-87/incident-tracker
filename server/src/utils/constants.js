// Single source of truth for enum values shared by models, transition rules and validators.

export const STATUSES = Object.freeze(['triggered', 'acknowledged', 'resolved']);

export const SEVERITIES = Object.freeze(['critical', 'warning', 'info']);

export const ENVIRONMENTS = Object.freeze(['prod', 'staging', 'dev']);

export const TIMELINE_TYPES = Object.freeze([
  'created',
  'status_change',
  'severity_change',
  'note',
  'alert',
]);
