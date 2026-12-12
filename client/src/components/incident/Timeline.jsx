import { TIMELINE_TYPES } from '../../constants.js';
import RelativeTime from '../RelativeTime.jsx';

const timeOf = (entry) => {
  const ms = new Date(entry.at).getTime();
  return Number.isNaN(ms) ? 0 : ms;
};

// Oldest → newest. Array.prototype.sort is stable, so entries with the same time keep their order.
function sortTimeline(entries = []) {
  return [...entries].sort((a, b) => timeOf(a) - timeOf(b));
}

export default function Timeline({ entries }) {
  const sorted = sortTimeline(entries);

  if (sorted.length === 0) return <p className="muted">No activity yet.</p>;

  return (
    <ol className="timeline">
      {sorted.map((entry, index) => {
        const kind = TIMELINE_TYPES[entry.type] ?? { icon: '•', label: entry.type };
        return (
          // Entries have no id and are append-only, so the position is a stable key.
          // oxlint-disable-next-line react/no-array-index-key
          <li key={index} className={`timeline__item timeline__item--${entry.type}`}>
            <span className="timeline__icon" aria-hidden="true">
              {kind.icon}
            </span>
            <div className="timeline__body">
              <div className="timeline__head">
                <span className="timeline__label">{kind.label}</span>
                {entry.from || entry.to ? (
                  <span className="timeline__change">
                    {entry.from ?? '—'} → {entry.to ?? '—'}
                  </span>
                ) : null}
                {entry.author ? <span className="timeline__author">by {entry.author}</span> : null}
                <span className="timeline__time">
                  <RelativeTime value={entry.at} />
                </span>
              </div>
              {entry.message ? <div className="timeline__message">{entry.message}</div> : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
