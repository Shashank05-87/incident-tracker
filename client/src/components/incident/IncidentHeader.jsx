import SeverityBadge from '../SeverityBadge.jsx';
import StatusBadge from '../StatusBadge.jsx';
import RelativeTime from '../RelativeTime.jsx';
import { EMPTY } from '../../utils/format.js';

function Meta({ label, children }) {
  return (
    <div className="meta__item">
      <dt className="meta__label">{label}</dt>
      <dd className="meta__value">{children}</dd>
    </div>
  );
}

export default function IncidentHeader({ incident }) {
  const {
    key,
    title,
    severity,
    status,
    service,
    environment,
    source,
    alertCount,
    lastAlertAt,
    assignee,
    createdAt,
    description,
  } = incident;

  return (
    <section className="panel panel__body detail-header" aria-label="Incident summary">
      <div className="detail-header__top">
        <span className="mono">{key}</span>
        <SeverityBadge severity={severity} />
        <StatusBadge status={status} />
      </div>
      <h1 className="page__title detail-header__title">{title}</h1>

      <dl className="meta">
        <Meta label="Service">{service}</Meta>
        <Meta label="Environment">
          <span className={`env env--${environment}`}>{environment}</span>
        </Meta>
        <Meta label="Source">{source || EMPTY}</Meta>
        <Meta label="Alerts">
          <span className="num">{alertCount ?? 1}</span>
          {lastAlertAt ? (
            <span className="meta__sub">
              {' '}
              · last <RelativeTime value={lastAlertAt} />
            </span>
          ) : null}
        </Meta>
        <Meta label="Assignee">{assignee || <span className="muted">Unassigned</span>}</Meta>
        <Meta label="Opened">
          <RelativeTime value={createdAt} />
        </Meta>
      </dl>

      {description ? <p className="detail-header__description">{description}</p> : null}
    </section>
  );
}
