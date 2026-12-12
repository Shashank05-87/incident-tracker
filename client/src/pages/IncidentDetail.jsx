import { Link, useParams } from 'react-router';

// Placeholder: the incident detail page (timeline, acknowledge/resolve/reopen, notes) is built next.
export default function IncidentDetail() {
  const { id } = useParams();
  return (
    <div className="page">
      <Link to="/">← Back to dashboard</Link>
      <div className="panel">
        <div className="state">
          <div className="state__title">Incident detail</div>
          <div className="state__message">
            Incident <span className="mono">{id}</span>. The detail view is coming in the next step.
          </div>
        </div>
      </div>
    </div>
  );
}
