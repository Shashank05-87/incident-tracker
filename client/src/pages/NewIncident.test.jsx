import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import NewIncident from './NewIncident.jsx';
import { apiError, json, requests, stubFetch } from '../test/fetchStub.js';

const ID = '64b000000000000000000001';

function renderPage() {
  const router = createMemoryRouter(
    [
      { path: '/incidents/new', element: <NewIncident /> },
      { path: '/incidents/:id', element: <div>detail page</div> },
    ],
    { initialEntries: ['/incidents/new'] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

// The visible tab panel; the other one is hidden and so not found by role.
const panel = () => screen.getByRole('tabpanel');

function fillCommon({ title = 'Checkout latency above SLO', service = 'checkout' } = {}) {
  fireEvent.change(within(panel()).getByLabelText(/Title/), { target: { value: title } });
  fireEvent.change(within(panel()).getByLabelText(/Service/), { target: { value: service } });
}

afterEach(() => vi.unstubAllGlobals());

describe('NewIncident — manual incident', () => {
  it('shows a server field error next to the input', async () => {
    stubFetch({
      'POST /api/incidents': () =>
        apiError(400, 'Validation failed', [
          { field: 'title', message: 'Too small: expected string to have >=3 characters' },
        ]),
    });
    const router = renderPage();

    fillCommon({ title: 'ab' });
    fireEvent.click(screen.getByRole('button', { name: 'Create incident' }));

    const title = within(panel()).getByLabelText(/Title/);
    await waitFor(() =>
      expect(title).toHaveAccessibleDescription('Too small: expected string to have >=3 characters'),
    );
    expect(title).toHaveValue('ab');
    expect(screen.getByRole('button', { name: 'Create incident' })).toBeEnabled();
    expect(router.state.location.pathname).toBe('/incidents/new');
  });

  it('creates the incident and navigates to it', async () => {
    const fetchMock = stubFetch({
      'POST /api/incidents': () => json({ id: ID, key: 'INC-1001' }, 201),
    });
    const router = renderPage();

    fillCommon();
    fireEvent.change(within(panel()).getByLabelText(/Severity/), { target: { value: 'critical' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create incident' }));

    await waitFor(() => expect(router.state.location.pathname).toBe(`/incidents/${ID}`));
    expect(screen.getByText('detail page')).toBeInTheDocument();
    // Blank description is left out rather than sent as "".
    expect(requests(fetchMock)).toEqual([
      [
        'POST',
        '/api/incidents',
        { title: 'Checkout latency above SLO', service: 'checkout', severity: 'critical', environment: 'prod' },
      ],
    ]);
  });
});

describe('NewIncident — simulate alert', () => {
  it('shows the deduplicated message for a 200 response', async () => {
    const fetchMock = stubFetch({
      'POST /api/alerts': () =>
        json({ deduplicated: true, incident: { id: ID, key: 'INC-1001', alertCount: 5 } }, 200),
    });
    renderPage();

    fireEvent.click(screen.getByRole('tab', { name: 'Simulate alert' }));
    fillCommon();
    fireEvent.click(screen.getByRole('button', { name: 'Send alert' }));

    const result = await screen.findByRole('status');
    expect(result).toHaveTextContent('Deduplicated into INC-1001 (alertCount 5)');
    expect(within(result).getByRole('link', { name: 'INC-1001' })).toHaveAttribute('href', `/incidents/${ID}`);
    expect(requests(fetchMock)[0]).toEqual([
      'POST',
      '/api/alerts',
      {
        title: 'Checkout latency above SLO',
        service: 'checkout',
        severity: 'warning',
        environment: 'prod',
        source: 'simulator',
      },
    ]);
    // Fields stay filled, ready to send the same alert again.
    expect(within(panel()).getByLabelText(/Title/)).toHaveValue('Checkout latency above SLO');
  });

  it('shows "Created" for a 201 response', async () => {
    stubFetch({
      'POST /api/alerts': () =>
        json({ deduplicated: false, incident: { id: ID, key: 'INC-1002', alertCount: 1 } }, 201),
    });
    renderPage();

    fireEvent.click(screen.getByRole('tab', { name: 'Simulate alert' }));
    fillCommon();
    fireEvent.click(screen.getByRole('button', { name: 'Send alert' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Created INC-1002');
  });
});
