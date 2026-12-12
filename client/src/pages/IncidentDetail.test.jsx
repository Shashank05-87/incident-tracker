import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import IncidentDetail from './IncidentDetail.jsx';
import { apiError, deferred, json, noContent, requests, stubFetch } from '../test/fetchStub.js';

const ID = '64b000000000000000000001';
const URL = `/api/incidents/${ID}`;
const AT = '2026-12-12T10:00:00.000Z';

const incident = (overrides = {}) => ({
  id: ID,
  key: 'INC-1001',
  title: 'Checkout latency above SLO',
  description: 'p99 above 2s for 10 minutes',
  service: 'checkout',
  environment: 'prod',
  source: 'prometheus',
  severity: 'warning',
  status: 'triggered',
  alertCount: 3,
  lastAlertAt: AT,
  createdAt: AT,
  timeline: [{ type: 'created', message: 'Created from prometheus alert', at: AT }],
  ...overrides,
});

const acknowledged = (overrides = {}) =>
  incident({
    status: 'acknowledged',
    assignee: 'alice',
    timeline: [
      { type: 'created', message: 'Created from prometheus alert', at: AT },
      { type: 'status_change', from: 'triggered', to: 'acknowledged', author: 'alice', at: AT },
    ],
    ...overrides,
  });

function renderDetail() {
  const router = createMemoryRouter(
    [
      { path: '/', element: <div>dashboard page</div> },
      { path: '/incidents/:id', element: <IncidentDetail /> },
    ],
    { initialEntries: [`/incidents/${ID}`] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

const summaryRegion = () => screen.getByRole('region', { name: 'Incident summary' });

afterEach(() => vi.unstubAllGlobals());

describe('IncidentDetail', () => {
  it('shows only Acknowledge for a triggered incident', async () => {
    stubFetch({ [`GET ${URL}`]: () => json(incident()) });
    renderDetail();

    expect(await screen.findByRole('button', { name: 'Acknowledge' })).toBeEnabled();
    expect(screen.getByLabelText(/Assignee/)).toBeRequired();
    expect(screen.queryByRole('button', { name: 'Resolve' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reopen' })).not.toBeInTheDocument();

    const header = summaryRegion();
    expect(within(header).getByText('INC-1001')).toBeInTheDocument();
    expect(within(header).getByText('Checkout latency above SLO')).toBeInTheDocument();
    expect(within(header).getByText('WARN')).toBeInTheDocument();
    expect(within(header).getByText('Triggered')).toBeInTheDocument();
    expect(within(header).getByText('prometheus')).toBeInTheDocument();
    expect(within(header).getByText('p99 above 2s for 10 minutes')).toBeInTheDocument();
  });

  it('shows only Resolve for an acknowledged incident', async () => {
    stubFetch({ [`GET ${URL}`]: () => json(acknowledged()) });
    renderDetail();

    expect(await screen.findByRole('button', { name: 'Resolve' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Acknowledge' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reopen' })).not.toBeInTheDocument();
    // Not critical, so the postmortem fields are optional.
    expect(screen.getByLabelText(/Summary/)).not.toBeRequired();
  });

  it('shows the postmortem and Reopen for a resolved incident', async () => {
    stubFetch({
      [`GET ${URL}`]: () =>
        json(
          acknowledged({
            status: 'resolved',
            resolvedAt: AT,
            postmortem: { summary: 'Rolled back release 42', rootCause: 'N+1 query in cart' },
          }),
        ),
    });
    renderDetail();

    expect(await screen.findByRole('button', { name: 'Reopen' })).toBeInTheDocument();
    expect(screen.getByText('Rolled back release 42')).toBeInTheDocument();
    expect(screen.getByText('N+1 query in cart')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Acknowledge' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Resolve' })).not.toBeInTheDocument();
  });

  it('acknowledges with the assignee and shows the incident from the response, without refetching', async () => {
    const response = deferred();
    const fetchMock = stubFetch({
      [`GET ${URL}`]: () => json(incident()),
      [`POST ${URL}/acknowledge`]: () => response.promise,
    });
    renderDetail();

    fireEvent.change(await screen.findByLabelText(/Assignee/), { target: { value: '  alice ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Acknowledge' }));

    // Pending: the button is disabled until the response arrives.
    expect(screen.getByRole('button', { name: 'Acknowledging…' })).toBeDisabled();

    response.resolve(json(acknowledged()));

    expect(await within(summaryRegion()).findByText('Acknowledged')).toBeInTheDocument();
    expect(within(summaryRegion()).getByText('alice')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Resolve' })).toBeInTheDocument();
    expect(screen.getByText('triggered → acknowledged')).toBeInTheDocument();

    expect(requests(fetchMock)).toEqual([
      ['GET', URL, undefined],
      ['POST', `${URL}/acknowledge`, { assignee: 'alice' }],
    ]);
  });

  it('marks summary and root cause required for a critical incident and checks them before calling the API', async () => {
    const fetchMock = stubFetch({ [`GET ${URL}`]: () => json(acknowledged({ severity: 'critical' })) });
    renderDetail();

    const summary = await screen.findByLabelText(/Summary/);
    const rootCause = screen.getByLabelText(/Root cause/);
    expect(summary).toBeRequired();
    expect(rootCause).toBeRequired();

    fireEvent.change(summary, { target: { value: '   ' } });
    fireEvent.submit(screen.getByRole('form', { name: 'Resolve incident' }));

    expect(summary).toHaveAccessibleDescription('Summary is required to resolve a critical incident');
    expect(rootCause).toHaveAccessibleDescription('Root cause is required to resolve a critical incident');
    expect(requests(fetchMock)).toHaveLength(1); // only the initial GET
  });

  it('shows 400 field errors from resolving a critical incident next to the right inputs', async () => {
    const fetchMock = stubFetch({
      [`GET ${URL}`]: () => json(acknowledged({ severity: 'critical' })),
      [`POST ${URL}/resolve`]: () =>
        apiError(400, 'Validation failed', [
          { field: 'summary', message: 'summary is required to resolve a critical incident' },
          { field: 'rootCause', message: 'Too big: expected string to have <=2000 characters' },
        ]),
    });
    renderDetail();

    const summary = await screen.findByLabelText(/Summary/);
    const rootCause = screen.getByLabelText(/Root cause/);
    fireEvent.change(summary, { target: { value: 'Rolled back' } });
    fireEvent.change(rootCause, { target: { value: 'Bad deploy' } });
    fireEvent.click(screen.getByRole('button', { name: 'Resolve' }));

    await waitFor(() =>
      expect(summary).toHaveAccessibleDescription('summary is required to resolve a critical incident'),
    );
    expect(rootCause).toHaveAccessibleDescription('Too big: expected string to have <=2000 characters');
    expect(summary).toHaveAttribute('aria-invalid', 'true');
    // What was typed survives the error, and the button is usable again.
    expect(summary).toHaveValue('Rolled back');
    expect(screen.getByRole('button', { name: 'Resolve' })).toBeEnabled();
    expect(requests(fetchMock)[1]).toEqual([
      'POST',
      `${URL}/resolve`,
      { summary: 'Rolled back', rootCause: 'Bad deploy' },
    ]);
  });

  it('shows the server message for a 409 when resolving', async () => {
    stubFetch({
      [`GET ${URL}`]: () => json(acknowledged({ severity: 'critical' })),
      [`POST ${URL}/resolve`]: () => apiError(409, 'Cannot move incident from triggered to resolved'),
    });
    renderDetail();

    fireEvent.change(await screen.findByLabelText(/Summary/), { target: { value: 'Rolled back' } });
    fireEvent.change(screen.getByLabelText(/Root cause/), { target: { value: 'Bad deploy' } });
    fireEvent.click(screen.getByRole('button', { name: 'Resolve' }));

    expect(await screen.findByText('Cannot move incident from triggered to resolved')).toHaveAttribute(
      'role',
      'alert',
    );
    // The page keeps showing the incident as it was.
    expect(within(summaryRegion()).getByText('Acknowledged')).toBeInTheDocument();
  });

  it('changes severity with a PATCH and shows the returned incident', async () => {
    const fetchMock = stubFetch({
      [`GET ${URL}`]: () => json(incident()),
      [`PATCH ${URL}`]: () => json(incident({ severity: 'critical' })),
    });
    renderDetail();

    fireEvent.change(await screen.findByLabelText('Severity'), { target: { value: 'critical' } });

    expect(await within(summaryRegion()).findByText('CRIT')).toBeInTheDocument();
    expect(requests(fetchMock)[1]).toEqual(['PATCH', URL, { severity: 'critical' }]);
  });

  it('needs two clicks to delete, then goes back to the dashboard', async () => {
    const fetchMock = stubFetch({
      [`GET ${URL}`]: () => json(incident()),
      [`DELETE ${URL}`]: () => noContent(),
    });
    const router = renderDetail();

    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    expect(requests(fetchMock)).toHaveLength(1); // nothing deleted yet

    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(screen.getByText('dashboard page')).toBeInTheDocument();
    expect(requests(fetchMock)[1]).toEqual(['DELETE', URL, undefined]);
  });

  it('adds a note and clears the box', async () => {
    const note = { type: 'note', message: 'Rolling back now', at: '2026-12-12T10:05:00.000Z' };
    const fetchMock = stubFetch({
      [`GET ${URL}`]: () => json(incident()),
      [`POST ${URL}/notes`]: () => json(incident({ timeline: [...incident().timeline, note] }), 201),
    });
    renderDetail();

    const box = await screen.findByLabelText('Note');
    fireEvent.change(box, { target: { value: 'Rolling back now' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add note' }));

    expect(await screen.findByText('Rolling back now')).toBeInTheDocument();
    expect(box).toHaveValue('');
    expect(requests(fetchMock)[1]).toEqual(['POST', `${URL}/notes`, { message: 'Rolling back now' }]);
  });

  it('lists the timeline oldest first', async () => {
    stubFetch({
      [`GET ${URL}`]: () =>
        json(
          incident({
            timeline: [
              { type: 'note', message: 'second', at: '2026-12-12T10:05:00.000Z' },
              { type: 'created', message: 'first', at: '2026-12-12T10:00:00.000Z' },
              { type: 'alert', message: 'third', at: '2026-12-12T10:09:00.000Z' },
            ],
          }),
        ),
    });
    renderDetail();

    const timeline = await screen.findByRole('region', { name: 'Timeline' });
    const items = within(timeline).getAllByRole('listitem');
    expect(items.map((li) => li.textContent)).toEqual([
      expect.stringContaining('first'),
      expect.stringContaining('second'),
      expect.stringContaining('third'),
    ]);
    expect(items[0]).toHaveTextContent('Created');
    expect(items[2]).toHaveTextContent('Alert');
  });

  it('shows "Incident not found" for a 404', async () => {
    stubFetch({ [`GET ${URL}`]: () => apiError(404, 'Incident not found') });
    renderDetail();

    expect(await screen.findByText('Incident not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to dashboard' })).toHaveAttribute('href', '/');
  });
});
