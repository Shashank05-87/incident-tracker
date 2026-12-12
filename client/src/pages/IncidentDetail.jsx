import { useState } from 'react';
import { Link, useParams } from 'react-router';

import { getIncident } from '../api/incidents.js';
import { useApi } from '../hooks/useApi.js';
import Loading from '../components/Loading.jsx';
import ErrorState from '../components/ErrorState.jsx';
import IncidentHeader from '../components/incident/IncidentHeader.jsx';
import StatusActions from '../components/incident/StatusActions.jsx';
import SeverityControl from '../components/incident/SeverityControl.jsx';
import DeleteControl from '../components/incident/DeleteControl.jsx';
import NoteForm from '../components/incident/NoteForm.jsx';
import Timeline from '../components/incident/Timeline.jsx';

function NotFoundState() {
  return (
    <div className="panel">
      <div className="state">
        <div className="state__title">Incident not found</div>
        <div className="state__message">It may have been deleted, or the link is wrong.</div>
        <Link className="btn" to="/">
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}

/**
 * The loaded incident. It lives in local state seeded from the fetch; every action replaces it with the
 * incident its response returns, so there is no refetch after an action.
 */
function IncidentView({ initial }) {
  const [incident, setIncident] = useState(initial);

  return (
    <>
      <IncidentHeader incident={incident} />

      <section className="panel panel__body" aria-label="Actions">
        <h2 className="section-title">Actions</h2>
        <div className="actions">
          <div className="actions__main">
            <StatusActions incident={incident} onUpdated={setIncident} />
          </div>
          <div className="actions__side">
            <SeverityControl incident={incident} onUpdated={setIncident} />
            <DeleteControl incident={incident} />
          </div>
        </div>
      </section>

      <section className="panel panel__body" aria-label="Notes">
        <h2 className="section-title">Notes</h2>
        <NoteForm incident={incident} onUpdated={setIncident} />
      </section>

      <section className="panel panel__body" aria-label="Timeline">
        <h2 className="section-title">Timeline</h2>
        <Timeline entries={incident.timeline} />
      </section>
    </>
  );
}

export default function IncidentDetail() {
  const { id } = useParams();
  const { data, error, loading, reload } = useApi(({ signal }) => getIncident(id, { signal }), [id]);

  // useApi keeps the previous result while a new id loads; only show data for this id.
  const incident = data?.id === id ? data : null;

  let body;
  if (error) {
    // 400 means the server rejected the id itself as malformed, which is "not found" to a reader.
    body =
      error.status === 404 || error.status === 400 ? (
        <NotFoundState />
      ) : (
        <div className="panel">
          <ErrorState title="Couldn't load incident" error={error} onRetry={reload} />
        </div>
      );
  } else if (incident) {
    body = <IncidentView key={incident.id} initial={incident} />;
  } else {
    body = loading ? <Loading label="Loading incident…" /> : null;
  }

  return (
    <div className="page">
      <Link to="/">← Back to dashboard</Link>
      {body}
    </div>
  );
}
