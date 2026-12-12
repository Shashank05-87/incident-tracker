import { useCallback, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';

import { getStats, listIncidents } from '../api/incidents.js';
import { useApi } from '../hooks/useApi.js';
import { ENVIRONMENTS, PAGE_SIZE, SEVERITIES, STATUSES } from '../constants.js';
import { formatDuration } from '../utils/format.js';
import StatCard from '../components/StatCard.jsx';
import Filters from '../components/Filters.jsx';
import IncidentTable from '../components/IncidentTable.jsx';
import Pagination from '../components/Pagination.jsx';
import Loading from '../components/Loading.jsx';
import ErrorState from '../components/ErrorState.jsx';
import EmptyState from '../components/EmptyState.jsx';

const FILTER_KEYS = ['status', 'severity', 'environment', 'q'];

const oneOf = (value, allowed) => (allowed.includes(value) ? value : '');

/**
 * URL query string → filter values. Unknown enum values (a hand-edited URL) read as "any" instead of
 * being sent on, since the server would reject them with a 400.
 */
function readFilters(searchParams) {
  const page = Number.parseInt(searchParams.get('page') ?? '', 10);
  return {
    status: oneOf(searchParams.get('status') ?? '', STATUSES),
    severity: oneOf(searchParams.get('severity') ?? '', SEVERITIES),
    environment: oneOf(searchParams.get('environment') ?? '', ENVIRONMENTS),
    q: (searchParams.get('q') ?? '').trim().slice(0, 100),
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  };
}

const plural = (n, word) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;

function StatsSection({ stats }) {
  const { data, error, loading, reload } = stats;

  if (error) {
    return (
      <section className="stats" aria-label="Statistics">
        <ErrorState title="Couldn't load stats" error={error} onRetry={reload} />
      </section>
    );
  }

  if (!data) {
    return (
      <section className="stats" aria-label="Statistics">
        {loading ? <Loading label="Loading stats…" /> : null}
      </section>
    );
  }

  const { byStatus, openBySeverity, mtta, mttr, alerts } = data;
  const open = byStatus.triggered + byStatus.acknowledged;
  const incidentsFromAlerts = alerts.total - alerts.deduplicated;

  return (
    <section className="stats" aria-label="Statistics">
      <StatCard
        label="Open incidents"
        value={open.toLocaleString()}
        tone={openBySeverity.critical > 0 ? 'crit' : 'ok'}
        sub={
          <span className="sev-breakdown">
            {SEVERITIES.map((severity) => (
              <span key={severity} className={`sev-breakdown__item--${severity}`}>
                {openBySeverity[severity]} {severity}
              </span>
            ))}
          </span>
        }
      />
      <StatCard
        label="MTTA"
        value={formatDuration(mtta)}
        sub="Mean time to acknowledge"
        tone="accent"
      />
      <StatCard label="MTTR" value={formatDuration(mttr)} sub="Mean time to resolve" tone="accent" />
      <StatCard
        label="Alerts deduplicated"
        value={alerts.deduplicated.toLocaleString()}
        sub={`${plural(alerts.total, 'alert')} → ${plural(incidentsFromAlerts, 'incident')}`}
      />
    </section>
  );
}

function IncidentsBody({ list, hasFilters, page, onClearFilters, onPageChange }) {
  const { data, error, loading, reload } = list;

  if (error) {
    return <ErrorState title="Couldn't load incidents" error={error} onRetry={reload} />;
  }
  if (!data) {
    return loading ? <Loading label="Loading incidents…" /> : null;
  }

  const { data: incidents, pagination } = data;

  if (incidents.length === 0) {
    if (pagination.total > 0 && page > 1) {
      return (
        <EmptyState
          title="Nothing on this page"
          message={`There are only ${pagination.pages} page(s) of results.`}
          actionLabel="Go to first page"
          onAction={() => onPageChange(1)}
        />
      );
    }
    return hasFilters ? (
      <EmptyState
        title="No incidents match these filters"
        message="Try a different status, severity, environment or search."
        actionLabel="Clear filters"
        onAction={onClearFilters}
      />
    ) : (
      <EmptyState title="No incidents yet" message="Incidents appear here as alerts arrive." />
    );
  }

  return (
    <>
      <IncidentTable incidents={incidents} busy={loading} />
      <Pagination
        page={pagination.page}
        pages={pagination.pages}
        total={pagination.total}
        disabled={loading}
        onPageChange={onPageChange}
      />
    </>
  );
}

export default function Dashboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = useMemo(() => readFilters(searchParams), [searchParams]);
  const hasFilters = FILTER_KEYS.some((key) => filters[key] !== '');

  // A stable key for the list request: it changes only when the effective query does.
  const listKey = JSON.stringify(filters);

  const stats = useApi(({ signal }) => getStats({}, { signal }), []);
  const list = useApi(
    ({ signal }) => listIncidents({ ...filters, limit: PAGE_SIZE }, { signal }),
    [listKey],
  );

  const setFilter = useCallback(
    (name, value) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(name, value);
        else next.delete(name);
        next.delete('page'); // any filter change goes back to page 1
        return next;
      });
    },
    [setSearchParams],
  );

  const setPage = useCallback(
    (page) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        if (page > 1) next.set('page', String(page));
        else next.delete('page');
        return next;
      });
    },
    [setSearchParams],
  );

  const clearFilters = useCallback(() => setSearchParams(new URLSearchParams()), [setSearchParams]);

  const refresh = () => {
    stats.reload();
    list.reload();
  };
  const refreshing = (stats.loading && stats.data) || (list.loading && list.data);

  return (
    <div className="page">
      <header className="page__header">
        <div>
          <h1 className="page__title">Dashboard</h1>
          <div className="page__subtitle">Live incidents across all services</div>
        </div>
        <div className="header-actions">
          <button type="button" className="btn" onClick={refresh}>
            {refreshing ? 'Refreshing…' : '↻ Refresh'}
          </button>
          <Link to="/incidents/new" className="btn btn--primary">
            + New incident
          </Link>
        </div>
      </header>

      <StatsSection stats={stats} />

      <section className="panel" aria-label="Incidents">
        <Filters values={filters} onChange={setFilter} />
        <IncidentsBody
          list={list}
          hasFilters={hasFilters}
          page={filters.page}
          onClearFilters={clearFilters}
          onPageChange={setPage}
        />
      </section>
    </div>
  );
}
