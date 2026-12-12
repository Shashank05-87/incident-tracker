import { Link, Outlet } from 'react-router';

export default function Layout() {
  return (
    <>
      <header className="topbar">
        <Link to="/" className="topbar__brand">
          <span className="topbar__logo" aria-hidden="true" />
          Incident Tracker
        </Link>
      </header>
      <main>
        <Outlet />
      </main>
    </>
  );
}
