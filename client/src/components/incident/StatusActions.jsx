import { useId, useState } from 'react';

import { acknowledgeIncident, reopenIncident, resolveIncident } from '../../api/incidents.js';
import { useIsMounted } from '../../hooks/useIsMounted.js';
import { toFieldErrors, withoutBlanks } from '../../utils/fieldErrors.js';
import { FieldError, FormError } from '../FieldError.jsx';
import RelativeTime from '../RelativeTime.jsx';

// The one lifecycle action that fits the incident's status. Each form has controlled inputs, an async
// onSubmit and its own `pending` flag; on success it hands the incident from the response to onUpdated.

const NO_ERRORS = { fields: {}, message: null };

function RequiredMark() {
  return (
    <abbr className="required" title="required">
      *
    </abbr>
  );
}

function AcknowledgeForm({ incident, onUpdated }) {
  const id = useId();
  const isMounted = useIsMounted();
  const [assignee, setAssignee] = useState('');
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState(NO_ERRORS);

  async function handleSubmit(event) {
    event.preventDefault();
    const value = assignee.trim();
    if (!value) {
      setErrors({ fields: { assignee: 'Assignee is required' }, message: null });
      return;
    }
    setPending(true);
    setErrors(NO_ERRORS);
    try {
      const updated = await acknowledgeIncident(incident.id, { assignee: value });
      if (!isMounted()) return;
      setPending(false);
      onUpdated(updated);
    } catch (err) {
      if (!isMounted()) return;
      setPending(false);
      setErrors(toFieldErrors(err, ['assignee']));
    }
  }

  return (
    <form className="form" onSubmit={handleSubmit} aria-label="Acknowledge incident">
      <div className="form__row">
        <label className="field field--wide">
          <span className="field__label">
            Assignee <RequiredMark />
          </span>
          <input
            className="input"
            value={assignee}
            onChange={(e) => setAssignee(e.target.value)}
            required
            maxLength={60}
            placeholder="Who is taking this?"
            aria-invalid={errors.fields.assignee ? true : undefined}
            aria-describedby={errors.fields.assignee ? `${id}-assignee` : undefined}
          />
          <FieldError id={`${id}-assignee`} message={errors.fields.assignee} />
        </label>
        <button type="submit" className="btn btn--primary" disabled={pending}>
          {pending ? 'Acknowledging…' : 'Acknowledge'}
        </button>
      </div>
      <FormError message={errors.message} />
    </form>
  );
}

function ResolveForm({ incident, onUpdated }) {
  const id = useId();
  const isMounted = useIsMounted();
  const [summary, setSummary] = useState('');
  const [rootCause, setRootCause] = useState('');
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState(NO_ERRORS);
  const critical = incident.severity === 'critical';

  async function handleSubmit(event) {
    event.preventDefault();
    const body = withoutBlanks({ summary, rootCause });

    if (critical) {
      const missing = {};
      if (!body.summary) missing.summary = 'Summary is required to resolve a critical incident';
      if (!body.rootCause) missing.rootCause = 'Root cause is required to resolve a critical incident';
      if (Object.keys(missing).length > 0) {
        setErrors({ fields: missing, message: null });
        return;
      }
    }

    setPending(true);
    setErrors(NO_ERRORS);
    try {
      const updated = await resolveIncident(incident.id, body);
      if (!isMounted()) return;
      setPending(false);
      onUpdated(updated);
    } catch (err) {
      if (!isMounted()) return;
      setPending(false);
      setErrors(toFieldErrors(err, ['summary', 'rootCause']));
    }
  }

  const describedBy = (field) => (errors.fields[field] ? `${id}-${field}` : undefined);

  return (
    <form className="form" onSubmit={handleSubmit} aria-label="Resolve incident">
      {critical ? (
        <p className="form__hint">Critical incidents need a summary and a root cause to be resolved.</p>
      ) : null}
      <label className="field field--wide">
        <span className="field__label">
          Summary {critical ? <RequiredMark /> : null}
        </span>
        <textarea
          className="input"
          rows={2}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          required={critical}
          maxLength={2000}
          aria-invalid={errors.fields.summary ? true : undefined}
          aria-describedby={describedBy('summary')}
        />
        <FieldError id={`${id}-summary`} message={errors.fields.summary} />
      </label>
      <label className="field field--wide">
        <span className="field__label">
          Root cause {critical ? <RequiredMark /> : null}
        </span>
        <textarea
          className="input"
          rows={2}
          value={rootCause}
          onChange={(e) => setRootCause(e.target.value)}
          required={critical}
          maxLength={2000}
          aria-invalid={errors.fields.rootCause ? true : undefined}
          aria-describedby={describedBy('rootCause')}
        />
        <FieldError id={`${id}-rootCause`} message={errors.fields.rootCause} />
      </label>
      <div className="form__actions">
        <button type="submit" className="btn btn--primary" disabled={pending}>
          {pending ? 'Resolving…' : 'Resolve'}
        </button>
      </div>
      <FormError message={errors.message} />
    </form>
  );
}

function Postmortem({ incident }) {
  const { postmortem, resolvedAt } = incident;
  return (
    <div className="postmortem">
      <h3 className="section-title">
        Postmortem · resolved <RelativeTime value={resolvedAt} />
      </h3>
      {postmortem?.summary || postmortem?.rootCause ? (
        <dl className="postmortem__list">
          <dt>Summary</dt>
          <dd>{postmortem.summary || <span className="muted">Not recorded</span>}</dd>
          <dt>Root cause</dt>
          <dd>{postmortem.rootCause || <span className="muted">Not recorded</span>}</dd>
        </dl>
      ) : (
        <p className="muted">No postmortem was recorded.</p>
      )}
    </div>
  );
}

function ReopenForm({ incident, onUpdated }) {
  const id = useId();
  const isMounted = useIsMounted();
  const [reason, setReason] = useState('');
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState(NO_ERRORS);

  async function handleSubmit(event) {
    event.preventDefault();
    setPending(true);
    setErrors(NO_ERRORS);
    try {
      const updated = await reopenIncident(incident.id, withoutBlanks({ reason }));
      if (!isMounted()) return;
      setPending(false);
      onUpdated(updated);
    } catch (err) {
      if (!isMounted()) return;
      setPending(false);
      setErrors(toFieldErrors(err, ['reason']));
    }
  }

  return (
    <form className="form" onSubmit={handleSubmit} aria-label="Reopen incident">
      <div className="form__row">
        <label className="field field--wide">
          <span className="field__label">Reason (optional)</span>
          <input
            className="input"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={2000}
            aria-invalid={errors.fields.reason ? true : undefined}
            aria-describedby={errors.fields.reason ? `${id}-reason` : undefined}
          />
          <FieldError id={`${id}-reason`} message={errors.fields.reason} />
        </label>
        <button type="submit" className="btn" disabled={pending}>
          {pending ? 'Reopening…' : 'Reopen'}
        </button>
      </div>
      <FormError message={errors.message} />
    </form>
  );
}

export default function StatusActions({ incident, onUpdated }) {
  // Keyed by status so a form's inputs and errors start fresh after every transition.
  switch (incident.status) {
    case 'triggered':
      return <AcknowledgeForm key="triggered" incident={incident} onUpdated={onUpdated} />;
    case 'acknowledged':
      return <ResolveForm key="acknowledged" incident={incident} onUpdated={onUpdated} />;
    case 'resolved':
      return (
        <div key="resolved" className="form">
          <Postmortem incident={incident} />
          <ReopenForm incident={incident} onUpdated={onUpdated} />
        </div>
      );
    default:
      return null;
  }
}
