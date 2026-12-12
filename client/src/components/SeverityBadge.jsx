import { SEVERITY_LABELS } from '../constants.js';

export default function SeverityBadge({ severity }) {
  const label = SEVERITY_LABELS[severity] ?? String(severity ?? '?').toUpperCase();
  return (
    <span className={`badge badge--severity badge--${severity}`} title={severity}>
      {label}
    </span>
  );
}
