import Incident from '../models/Incident.js';
import { STATUSES, OPEN_STATUSES, SEVERITIES } from '../utils/constants.js';

const DAY_MS = 24 * 60 * 60 * 1000;

const zeros = (keys) => Object.fromEntries(keys.map((k) => [k, 0]));

// { _id: key, count } rows from $group → an object with every expected key present.
function countsByKey(rows, keys) {
  const counts = zeros(keys);
  for (const { _id, count } of rows) {
    if (_id in counts) counts[_id] = count;
  }
  return counts;
}

const avgOrNull = (rows) => (rows[0]?.avg == null ? null : Math.round(rows[0].avg));

// Average of (field − createdAt) in ms over incidents where `field` is a date.
const avgSinceCreated = (field, extraMatch = {}) => [
  { $match: { ...extraMatch, [field]: { $type: 'date' } } },
  { $group: { _id: null, avg: { $avg: { $subtract: [`$${field}`, '$createdAt'] } } } },
];

/**
 * Dashboard statistics in one aggregation. `days` (optional) limits it to incidents created in the
 * last `days` days; omitted means all time. Every key is always present: counts default to 0 and
 * the averages to null.
 */
export async function getStats({ days } = {}, { now = new Date() } = {}) {
  const pipeline = [];
  if (days !== undefined) {
    pipeline.push({ $match: { createdAt: { $gte: new Date(now.getTime() - days * DAY_MS) } } });
  }
  pipeline.push({
    $facet: {
      byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
      openBySeverity: [
        { $match: { status: { $in: [...OPEN_STATUSES] } } },
        { $group: { _id: '$severity', count: { $sum: 1 } } },
      ],
      mtta: avgSinceCreated('acknowledgedAt'),
      mttr: avgSinceCreated('resolvedAt', { status: 'resolved' }),
      alerts: [
        { $group: { _id: null, total: { $sum: '$alertCount' }, incidents: { $sum: 1 } } },
      ],
    },
  });

  const [facets] = await Incident.aggregate(pipeline);
  const alerts = facets.alerts[0] ?? { total: 0, incidents: 0 };

  return {
    byStatus: countsByKey(facets.byStatus, STATUSES),
    openBySeverity: countsByKey(facets.openBySeverity, SEVERITIES),
    mtta: avgOrNull(facets.mtta),
    mttr: avgOrNull(facets.mttr),
    alerts: { total: alerts.total, deduplicated: alerts.total - alerts.incidents },
  };
}
