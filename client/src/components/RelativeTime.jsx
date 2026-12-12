import { EMPTY, formatDateTime, timeAgo } from '../utils/format.js';

// "5m ago", with the absolute local time on hover.
export default function RelativeTime({ value }) {
  if (!value) return <span className="muted">{EMPTY}</span>;
  return (
    <time dateTime={new Date(value).toISOString()} title={formatDateTime(value)}>
      {timeAgo(value)}
    </time>
  );
}
