import { useState } from 'react';

import { updateIncident } from '../../api/incidents.js';
import { SEVERITIES, SEVERITY_LABELS } from '../../constants.js';
import { useIsMounted } from '../../hooks/useIsMounted.js';
import { toFieldErrors } from '../../utils/fieldErrors.js';
import { FormError } from '../FieldError.jsx';

// Severity select: a change is sent at once as PATCH { severity }; the select is disabled meanwhile.
export default function SeverityControl({ incident, onUpdated }) {
  const isMounted = useIsMounted();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);

  async function handleChange(event) {
    const severity = event.target.value;
    if (severity === incident.severity) return;
    setPending(true);
    setError(null);
    try {
      const updated = await updateIncident(incident.id, { severity });
      if (!isMounted()) return;
      setPending(false);
      onUpdated(updated);
    } catch (err) {
      if (!isMounted()) return;
      setPending(false);
      const { fields, message } = toFieldErrors(err, ['severity']);
      setError(fields.severity ?? message);
    }
  }

  return (
    <div className="control">
      <label className="field">
        <span className="field__label">Severity</span>
        <select className="input" value={incident.severity} onChange={handleChange} disabled={pending}>
          {SEVERITIES.map((s) => (
            <option key={s} value={s}>
              {`${SEVERITY_LABELS[s]} · ${s}`}
            </option>
          ))}
        </select>
      </label>
      <FormError message={error} />
    </div>
  );
}
