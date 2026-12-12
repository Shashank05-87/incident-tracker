import { Link } from 'react-router';

export default function NotFound() {
  return (
    <div className="page">
      <div className="panel">
        <div className="state">
          <div className="state__title">Page not found</div>
          <Link to="/">Go to the dashboard</Link>
        </div>
      </div>
    </div>
  );
}
