// Mirrors server/src/utils/constants.js, which is the source of truth — keep the two in step.

export const STATUSES = Object.freeze(['triggered', 'acknowledged', 'resolved']);

// Ordered most to least severe.
export const SEVERITIES = Object.freeze(['critical', 'warning', 'info']);

export const ENVIRONMENTS = Object.freeze(['prod', 'staging', 'dev']);

export const SEVERITY_LABELS = Object.freeze({
  critical: 'CRIT',
  warning: 'WARN',
  info: 'INFO',
});

export const STATUS_LABELS = Object.freeze({
  triggered: 'Triggered',
  acknowledged: 'Acknowledged',
  resolved: 'Resolved',
});

// Matches the server's default page size for GET /api/incidents.
export const PAGE_SIZE = 20;
