import { useNavigate } from 'react-router';

import SeverityBadge from './SeverityBadge.jsx';
import StatusBadge from './StatusBadge.jsx';
import { EMPTY, timeAgo } from '../utils/format.js';

export default function IncidentTable({ incidents, busy = false }) {
  const navigate = useNavigate();
  const open = (id) => navigate(`/incidents/${id}`);

  return (
    <div className={`table-wrap${busy ? ' table-wrap--busy' : ''}`} aria-busy={busy}>
      <table className="incident-table">
        <thead>
          <tr>
            <th scope="col">Key</th>
            <th scope="col">Title</th>
            <th scope="col">Service</th>
            <th scope="col">Env</th>
            <th scope="col">Severity</th>
            <th scope="col">Status</th>
            <th scope="col" className="num">Alerts</th>
            <th scope="col">Opened</th>
            <th scope="col">Assignee</th>
          </tr>
        </thead>
        <tbody>
          {incidents.map((incident) => (
            <tr
              key={incident.id}
              className="incident-table__row"
              tabIndex={0}
              onClick={() => open(incident.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  open(incident.id);
                }
              }}
            >
              <td className="mono nowrap">{incident.key}</td>
              <td className="incident-table__title">{incident.title}</td>
              <td className="nowrap">{incident.service}</td>
              <td>
                <span className={`env env--${incident.environment}`}>{incident.environment}</span>
              </td>
              <td>
                <SeverityBadge severity={incident.severity} />
              </td>
              <td>
                <StatusBadge status={incident.status} />
              </td>
              <td className="num">{incident.alertCount}</td>
              <td className="nowrap" title={new Date(incident.createdAt).toLocaleString()}>
                {timeAgo(incident.createdAt)}
              </td>
              <td className={incident.assignee ? 'nowrap' : 'muted'}>{incident.assignee || EMPTY}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
