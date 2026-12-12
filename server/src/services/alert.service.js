import Incident from '../models/Incident.js';
import { OPEN_STATUSES, SEVERITIES } from '../utils/constants.js';
import { deriveFingerprint } from '../utils/fingerprint.js';
import { UPDATE_OPTIONS, defined } from './incident.service.js';

// Alert ingestion with deduplication. An alert whose fingerprint matches an open (triggered or
// acknowledged) incident is folded into it with one atomic update; otherwise it opens a new incident.
// The unique partial index on { fingerprint } over open incidents guarantees that concurrent identical
// first alerts create one incident: the losers get a duplicate-key error and retry as a dedup.

// Severities strictly lower than `severity` (SEVERITIES is ordered most to least severe).
function lowerThan(severity) {
  return SEVERITIES.slice(SEVERITIES.indexOf(severity) + 1);
}

function isFingerprintConflict(err) {
  return err?.code === 11000 && err.keyPattern?.fingerprint !== undefined;
}

/**
 * Raise `incident` to `severity` if it is currently lower; never lowers it. Each attempt is a
 * conditional update on the exact severity just read, so the severity_change entry's `from` is always
 * right. If a concurrent change wins, re-read and try again while the incident is still lower
 * (bounded: severity can only be raised SEVERITIES.length - 1 times).
 */
async function escalate(incident, severity, source, now) {
  const lower = lowerThan(severity);
  let current = incident;

  for (let attempt = 0; attempt < SEVERITIES.length && current && lower.includes(current.severity); attempt++) {
    const updated = await Incident.findOneAndUpdate(
      { _id: current._id, severity: current.severity },
      {
        $set: { severity },
        $push: {
          timeline: {
            type: 'severity_change',
            from: current.severity,
            to: severity,
            message: `Escalated by ${source} alert`,
            at: now,
          },
        },
      },
      UPDATE_OPTIONS,
    );
    current = updated ?? (await Incident.findById(current._id));
  }

  return current ?? incident;
}

// Fold the alert into the open incident with this fingerprint. Returns null when there is none.
async function dedup(fingerprint, { severity, source }, now) {
  const incident = await Incident.findOneAndUpdate(
    { fingerprint, status: { $in: [...OPEN_STATUSES] } },
    {
      $inc: { alertCount: 1 },
      $set: { lastAlertAt: now },
      $push: { timeline: { type: 'alert', message: `${severity} alert from ${source}`, at: now } },
    },
    UPDATE_OPTIONS,
  );
  if (!incident) return null;
  return escalate(incident, severity, source, now);
}

/**
 * Ingest one alert. Returns { deduplicated, incident }.
 * `now` (default: current time) is for the seed script; the HTTP API never sets it.
 */
export async function ingestAlert(alert, { now = new Date() } = {}) {
  const fingerprint = alert.fingerprint ?? deriveFingerprint(alert);

  const existing = await dedup(fingerprint, alert, now);
  if (existing) return { deduplicated: true, incident: existing };

  const { title, service, severity, source, environment, description } = alert;
  try {
    const incident = await Incident.create({
      ...defined({ title, service, severity, source, environment, description }),
      fingerprint,
      status: 'triggered',
      alertCount: 1,
      lastAlertAt: now,
      createdAt: now,
      timeline: [{ type: 'created', message: `Created from ${source} alert`, at: now }],
    });
    return { deduplicated: false, incident };
  } catch (err) {
    if (!isFingerprintConflict(err)) throw err;
    // Another request created the open incident between our dedup attempt and the insert.
    const winner = await dedup(fingerprint, alert, now);
    if (!winner) throw err; // it was resolved in the meantime; reported as 409 by the error handler
    return { deduplicated: true, incident: winner };
  }
}
