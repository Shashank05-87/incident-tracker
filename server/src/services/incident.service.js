import Incident from '../models/Incident.js';
import { ALLOWED, STATUSES, canTransition } from '../utils/transitions.js';
import { httpError } from '../utils/httpError.js';

// Status changes are single conditional findOneAndUpdate calls filtered on the one status allowed to
// move to the target, so two concurrent requests cannot both apply. When the update matches nothing,
// a follow-up read decides between 404, 409 and (for resolve) 400.
//
// Every exported function takes an optional last argument { now } (default: the current time) used for
// every timestamp it writes. Controllers never pass it; the seed script does, to spread data over time.

export const UPDATE_OPTIONS = { returnDocument: 'after', runValidators: true };

// The one status that may move to `target`, derived from ALLOWED. Fails at load time if a rule change
// ever makes this ambiguous, rather than silently filtering on the wrong status.
function sourceStatusFor(target) {
  const sources = Object.keys(ALLOWED).filter((from) => ALLOWED[from].includes(target));
  if (sources.length !== 1) {
    throw new Error(`Expected exactly one status that can move to "${target}", found ${sources.length}`);
  }
  return sources[0];
}

const FROM = Object.freeze(Object.fromEntries(STATUSES.map((s) => [s, sourceStatusFor(s)])));

function notFound() {
  return httpError(404, 'Incident not found');
}

function conflict(current, target) {
  return httpError(409, `Cannot move incident from ${current} to ${target}`);
}

// Drop undefined values so optional fields are not written as nulls.
export function defined(obj) {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));
}

/**
 * Atomically move incident `id` to `target`.
 * `onBlocked(current)` may return an error to throw when the status was right but `extraFilter`
 * excluded the incident; otherwise that case is reported as a conflict.
 */
async function transition(
  id,
  target,
  { set = {}, unset, entry = {}, extraFilter = {}, onBlocked, now = new Date() } = {},
) {
  const from = FROM[target];

  const update = {
    $set: { status: target, ...set },
    $push: { timeline: defined({ type: 'status_change', from, to: target, at: now, ...entry }) },
  };
  if (unset) update.$unset = unset;

  const incident = await Incident.findOneAndUpdate(
    { _id: id, status: from, ...extraFilter },
    update,
    UPDATE_OPTIONS,
  );
  if (incident) return incident;

  const current = await Incident.findById(id);
  if (!current) throw notFound();
  if (!canTransition(current.status, target)) throw conflict(current.status, target);
  throw onBlocked?.(current) ?? conflict(current.status, target);
}

export function acknowledge(id, { assignee }, { now = new Date() } = {}) {
  return transition(id, 'acknowledged', {
    set: { assignee, acknowledgedAt: now },
    entry: { author: assignee },
    now,
  });
}

export function resolve(id, { author, summary, rootCause }, { now = new Date() } = {}) {
  const missing = [
    ['summary', summary],
    ['rootCause', rootCause],
  ].filter(([, value]) => value === undefined);

  return transition(id, 'resolved', {
    set: defined({
      resolvedAt: now,
      'postmortem.summary': summary,
      'postmortem.rootCause': rootCause,
    }),
    entry: defined({ author }),
    // Severity is checked in the same atomic update, so a concurrent severity change can't slip a
    // critical incident through without a postmortem.
    extraFilter: missing.length > 0 ? { severity: { $ne: 'critical' } } : {},
    onBlocked: (current) =>
      current.severity === 'critical' && missing.length > 0
        ? httpError(
            400,
            'Validation failed',
            missing.map(([field]) => ({
              field,
              message: `${field} is required to resolve a critical incident`,
            })),
          )
        : undefined,
    now,
  });
}

export function reopen(id, { author, reason }, { now = new Date() } = {}) {
  return transition(id, 'triggered', {
    unset: { assignee: 1, acknowledgedAt: 1, resolvedAt: 1, postmortem: 1 },
    entry: defined({ author, message: reason }),
    now,
  });
}

export async function addNote(id, { message, author }, { now = new Date() } = {}) {
  const incident = await Incident.findOneAndUpdate(
    { _id: id },
    { $push: { timeline: defined({ type: 'note', message, author, at: now }) } },
    UPDATE_OPTIONS,
  );
  if (!incident) throw notFound();
  return incident;
}
