import { useId, useState } from 'react';
import { Link, useNavigate } from 'react-router';

import { createIncident } from '../api/incidents.js';
import { sendAlert } from '../api/alerts.js';
import { ENVIRONMENTS, SEVERITIES, SEVERITY_LABELS } from '../constants.js';
import { useIsMounted } from '../hooks/useIsMounted.js';
import { toFieldErrors, withoutBlanks } from '../utils/fieldErrors.js';
import { FieldError, FormError } from '../components/FieldError.jsx';

const NO_ERRORS = { fields: {}, message: null };

const TABS = [
  { id: 'manual', label: 'Manual incident' },
  { id: 'alert', label: 'Simulate alert' },
];

const severityText = (s) => `${SEVERITY_LABELS[s]} · ${s}`;

/**
 * One labelled input, select or textarea with its server error underneath. `as` picks the element;
 * `options` (for selects) is a list of values.
 */
function Field({ label, name, value, onChange, error, required, as = 'input', options, text, wide, ...rest }) {
  const id = useId();
  const errorId = `${id}-error`;
  const common = {
    className: 'input',
    name,
    value,
    onChange: (e) => onChange(name, e.target.value),
    required,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? errorId : undefined,
    ...rest,
  };

  let control;
  if (as === 'select') {
    control = (
      <select {...common}>
        {options.map((option) => (
          <option key={option} value={option}>
            {text ? text(option) : option}
          </option>
        ))}
      </select>
    );
  } else if (as === 'textarea') {
    control = <textarea rows={3} {...common} />;
  } else {
    control = <input {...common} />;
  }

  return (
    <label className={`field${wide ? ' field--wide' : ''}`}>
      <span className="field__label">
        {label}
        {required ? (
          <abbr className="required" title="required">
            *
          </abbr>
        ) : null}
      </span>
      {control}
      <FieldError id={errorId} message={error} />
    </label>
  );
}

const MANUAL_FIELDS = ['title', 'service', 'severity', 'environment', 'description'];

function ManualIncidentForm() {
  const navigate = useNavigate();
  const isMounted = useIsMounted();
  const [values, setValues] = useState({
    title: '',
    service: '',
    severity: 'warning',
    environment: 'prod',
    description: '',
  });
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState(NO_ERRORS);

  const setField = (name, value) => setValues((prev) => ({ ...prev, [name]: value }));

  async function handleSubmit(event) {
    event.preventDefault();
    setPending(true);
    setErrors(NO_ERRORS);
    try {
      const incident = await createIncident(withoutBlanks(values));
      // Leaving the page; nothing here needs resetting.
      navigate(`/incidents/${incident.id}`);
    } catch (err) {
      if (!isMounted()) return;
      setPending(false);
      setErrors(toFieldErrors(err, MANUAL_FIELDS));
    }
  }

  return (
    <form className="form" onSubmit={handleSubmit} aria-label="Manual incident">
      <div className="form__grid">
        <Field label="Title" name="title" value={values.title} onChange={setField} error={errors.fields.title} required maxLength={120} />
        <Field label="Service" name="service" value={values.service} onChange={setField} error={errors.fields.service} required maxLength={100} />
        <Field label="Severity" name="severity" as="select" options={SEVERITIES} text={severityText} value={values.severity} onChange={setField} error={errors.fields.severity} required />
        <Field label="Environment" name="environment" as="select" options={ENVIRONMENTS} value={values.environment} onChange={setField} error={errors.fields.environment} />
      </div>
      <Field label="Description" name="description" as="textarea" wide value={values.description} onChange={setField} error={errors.fields.description} maxLength={2000} />
      <div className="form__actions">
        <button type="submit" className="btn btn--primary" disabled={pending}>
          {pending ? 'Creating…' : 'Create incident'}
        </button>
      </div>
      <FormError message={errors.message} />
    </form>
  );
}

const ALERT_FIELDS = ['title', 'service', 'severity', 'environment', 'source'];

function AlertResult({ result }) {
  const { deduplicated, incident } = result;
  const link = <Link to={`/incidents/${incident.id}`}>{incident.key}</Link>;
  return (
    <div className="form-success" role="status">
      {deduplicated ? (
        <>
          Deduplicated into {link} (alertCount {incident.alertCount})
        </>
      ) : (
        <>Created {link}</>
      )}
    </div>
  );
}

// Fields stay filled after sending, so the same alert can be fired again to show deduplication.
function SimulateAlertForm() {
  const isMounted = useIsMounted();
  const [values, setValues] = useState({
    title: '',
    service: '',
    severity: 'warning',
    environment: 'prod',
    source: 'simulator',
  });
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState(NO_ERRORS);
  const [result, setResult] = useState(null);

  const setField = (name, value) => setValues((prev) => ({ ...prev, [name]: value }));

  async function handleSubmit(event) {
    event.preventDefault();
    setPending(true);
    setErrors(NO_ERRORS);
    setResult(null);
    try {
      const response = await sendAlert(withoutBlanks(values));
      if (!isMounted()) return;
      setPending(false);
      setResult(response);
    } catch (err) {
      if (!isMounted()) return;
      setPending(false);
      setErrors(toFieldErrors(err, ALERT_FIELDS));
    }
  }

  return (
    <form className="form" onSubmit={handleSubmit} aria-label="Simulate alert">
      <p className="form__hint">
        Sends an alert as a monitoring tool would. Send the same title, service, environment and source
        again while the incident is open and it is deduplicated into it instead of opening a new one.
      </p>
      <div className="form__grid">
        <Field label="Title" name="title" value={values.title} onChange={setField} error={errors.fields.title} required maxLength={120} />
        <Field label="Service" name="service" value={values.service} onChange={setField} error={errors.fields.service} required maxLength={100} />
        <Field label="Severity" name="severity" as="select" options={SEVERITIES} text={severityText} value={values.severity} onChange={setField} error={errors.fields.severity} required />
        <Field label="Environment" name="environment" as="select" options={ENVIRONMENTS} value={values.environment} onChange={setField} error={errors.fields.environment} />
        <Field label="Source" name="source" value={values.source} onChange={setField} error={errors.fields.source} required maxLength={100} />
      </div>
      <div className="form__actions">
        <button type="submit" className="btn btn--primary" disabled={pending}>
          {pending ? 'Sending…' : 'Send alert'}
        </button>
      </div>
      <FormError message={errors.message} />
      {result ? <AlertResult result={result} /> : null}
    </form>
  );
}

export default function NewIncident() {
  const baseId = useId();
  const [tab, setTab] = useState('manual');

  return (
    <div className="page">
      <Link to="/">← Back to dashboard</Link>
      <header className="page__header">
        <div>
          <h1 className="page__title">New incident</h1>
          <div className="page__subtitle">Open one by hand, or simulate an alert to see deduplication</div>
        </div>
      </header>

      <section className="panel">
        <div className="tabs" role="tablist" aria-label="How to create">
          {TABS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`${baseId}-tab-${id}`}
              aria-selected={tab === id}
              aria-controls={`${baseId}-panel-${id}`}
              className="tabs__tab"
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>
        {/* Both panels stay mounted (the inactive one hidden) so switching tabs keeps what was typed. */}
        <div
          role="tabpanel"
          id={`${baseId}-panel-manual`}
          aria-labelledby={`${baseId}-tab-manual`}
          className="panel__body"
          hidden={tab !== 'manual'}
        >
          <ManualIncidentForm />
        </div>
        <div
          role="tabpanel"
          id={`${baseId}-panel-alert`}
          aria-labelledby={`${baseId}-tab-alert`}
          className="panel__body"
          hidden={tab !== 'alert'}
        >
          <SimulateAlertForm />
        </div>
      </section>
    </div>
  );
}
