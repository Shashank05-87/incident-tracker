import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import Dashboard from './Dashboard.jsx';

const STATS = {
  byStatus: { triggered: 3, acknowledged: 2, resolved: 7 },
  openBySeverity: { critical: 1, warning: 3, info: 1 },
  mtta: 29 * 60 * 1000,
  mttr: (2 * 60 + 33) * 60 * 1000,
  alerts: { total: 24, deduplicated: 12 },
};

const INCIDENT = {
  id: '64b000000000000000000001',
  key: 'INC-1001',
  title: 'Checkout latency above SLO',
  service: 'checkout',
  environment: 'prod',
  severity: 'critical',
  status: 'triggered',
  alertCount: 4,
  createdAt: new Date().toISOString(),
};

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function stubApi({ listStatus = 200 } = {}) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url) => {
      if (url.startsWith('/api/stats')) return json(STATS);
      if (listStatus !== 200) return json({ error: { message: 'Database unavailable' } }, listStatus);
      return json({ data: [INCIDENT], pagination: { page: 2, limit: 20, total: 25, pages: 2 } });
    }),
  );
}

const listUrls = () => fetch.mock.calls.map(([url]) => url).filter((u) => u.startsWith('/api/incidents'));

function renderAt(path) {
  const router = createMemoryRouter(
    [
      { path: '/', element: <Dashboard /> },
      { path: '/incidents/:id', element: <div>detail page</div> },
    ],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

beforeEach(() => stubApi());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Dashboard', () => {
  it('shows stat cards and incident rows from the API', async () => {
    renderAt('/?page=2');

    expect(await screen.findByText('INC-1001')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument(); // open = triggered + acknowledged
    expect(screen.getByText('29m')).toBeInTheDocument();
    expect(screen.getByText('2h 33m')).toBeInTheDocument();
    expect(screen.getByText('24 alerts → 12 incidents')).toBeInTheDocument();
    expect(screen.getByText('CRIT')).toBeInTheDocument();
    expect(screen.getByText('Page 2 of 2 · 25 incidents')).toBeInTheDocument();
    expect(listUrls()[0]).toBe('/api/incidents?page=2&limit=20');
  });

  it('ignores unknown filter values from the URL', async () => {
    renderAt('/?status=bogus&severity=warning');
    await screen.findByText('INC-1001');
    expect(listUrls()[0]).toBe('/api/incidents?severity=warning&page=1&limit=20');
  });

  it('writes a filter change to the URL and resets to page 1', async () => {
    const router = renderAt('/?page=2');
    await screen.findByText('INC-1001');

    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'acknowledged' } });

    await waitFor(() => expect(router.state.location.search).toBe('?status=acknowledged'));
    await waitFor(() =>
      expect(listUrls().at(-1)).toBe('/api/incidents?status=acknowledged&page=1&limit=20'),
    );
  });

  it('debounces the search box by 300 ms', async () => {
    const router = renderAt('/');
    await screen.findByText('INC-1001');
    vi.useFakeTimers();

    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'checkout' } });
    act(() => vi.advanceTimersByTime(299));
    expect(router.state.location.search).toBe('');

    act(() => vi.advanceTimersByTime(1));
    expect(router.state.location.search).toBe('?q=checkout');
  });

  it('opens the incident when a row is clicked', async () => {
    const router = renderAt('/');
    fireEvent.click(await screen.findByText('Checkout latency above SLO'));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/incidents/${INCIDENT.id}`));
  });

  it('shows the backend error with a Retry that refetches', async () => {
    stubApi({ listStatus: 503 });
    renderAt('/');

    expect(await screen.findByText('Database unavailable')).toBeInTheDocument();
    const before = listUrls().length;

    stubApi();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('INC-1001')).toBeInTheDocument();
    expect(listUrls().length).toBe(1); // fresh stub: exactly one refetch
    expect(before).toBeGreaterThan(0);
  });
});
