import { setupTestDb } from './helpers/db.js'; // first: sets NODE_ENV=test

import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

import app from '../src/app.js';
import Incident from '../src/models/Incident.js';

setupTestDb();

const alert = {
  title: 'High error rate on /checkout',
  service: 'checkout',
  severity: 'warning',
  source: 'datadog',
  environment: 'prod',
};

const send = (body) => request(app).post('/api/alerts').send(body);
const types = (incident) => incident.timeline.map((e) => e.type);
const fields = (res) => res.body.error.details.map((d) => d.field);

describe('POST /api/alerts', () => {
  // The unique partial index must exist before concurrent inserts can rely on it.
  before(() => Incident.init());

  it('opens an incident for the first alert and deduplicates an identical second one', async () => {
    const first = await send(alert);
    assert.equal(first.status, 201);
    assert.equal(first.body.deduplicated, false);
    const created = first.body.incident;
    assert.equal(created.status, 'triggered');
    assert.equal(created.source, 'datadog');
    assert.equal(created.alertCount, 1);
    assert.match(created.fingerprint, /^[0-9a-f]{64}$/);
    assert.ok(created.lastAlertAt);
    assert.deepEqual(types(created), ['created']);
    assert.match(created.timeline[0].message, /datadog/);

    const second = await send(alert);
    assert.equal(second.status, 200);
    assert.equal(second.body.deduplicated, true);
    const deduped = second.body.incident;
    assert.equal(deduped.id, created.id);
    assert.equal(deduped.alertCount, 2);
    assert.deepEqual(types(deduped), ['created', 'alert']);
    assert.ok(new Date(deduped.lastAlertAt) >= new Date(created.lastAlertAt));
    assert.equal(await Incident.countDocuments(), 1);
  });

  it('ignores case and surrounding whitespace when deriving the fingerprint', async () => {
    const first = await send(alert);
    const second = await send({ ...alert, title: `  ${alert.title.toUpperCase()}  `, source: 'DataDog' });
    assert.equal(second.status, 200);
    assert.equal(second.body.incident.id, first.body.incident.id);
  });

  it('treats a missing environment as prod', async () => {
    const first = await send(alert);
    const { environment, ...withoutEnv } = alert;
    const second = await send(withoutEnv);
    assert.equal(second.status, 200);
    assert.equal(second.body.incident.id, first.body.incident.id);
  });

  it('opens a separate incident for a different title or environment', async () => {
    const first = await send(alert);
    const otherTitle = await send({ ...alert, title: 'Latency p99 above 2s' });
    const otherEnv = await send({ ...alert, environment: 'staging' });
    assert.equal(otherTitle.status, 201);
    assert.equal(otherEnv.status, 201);
    const ids = new Set([first, otherTitle, otherEnv].map((r) => r.body.incident.id));
    assert.equal(ids.size, 3);
  });

  it('uses an explicit fingerprint as given', async () => {
    const first = await send({ ...alert, fingerprint: 'checkout-errors' });
    assert.equal(first.status, 201);
    assert.equal(first.body.incident.fingerprint, 'checkout-errors');

    const second = await send({ ...alert, title: 'Completely different title', fingerprint: 'checkout-errors' });
    assert.equal(second.status, 200);
    assert.equal(second.body.incident.id, first.body.incident.id);
    assert.equal(second.body.incident.alertCount, 2);
  });

  it('escalates warning → critical with a severity_change entry', async () => {
    await send({ ...alert, severity: 'warning' });
    const res = await send({ ...alert, severity: 'critical' });
    assert.equal(res.status, 200);
    const incident = res.body.incident;
    assert.equal(incident.severity, 'critical');
    assert.equal(incident.alertCount, 2);
    assert.deepEqual(types(incident), ['created', 'alert', 'severity_change']);
    const change = incident.timeline.at(-1);
    assert.deepEqual({ from: change.from, to: change.to }, { from: 'warning', to: 'critical' });
  });

  it('never downgrades: critical then info stays critical', async () => {
    await send({ ...alert, severity: 'critical' });
    const res = await send({ ...alert, severity: 'info' });
    assert.equal(res.status, 200);
    assert.equal(res.body.incident.severity, 'critical');
    assert.deepEqual(types(res.body.incident), ['created', 'alert']);
  });

  it('deduplicates into an acknowledged incident', async () => {
    const first = await send(alert);
    const id = first.body.incident.id;
    await request(app).post(`/api/incidents/${id}/acknowledge`).send({ assignee: 'alice' }).expect(200);

    const res = await send(alert);
    assert.equal(res.status, 200);
    assert.equal(res.body.incident.id, id);
    assert.equal(res.body.incident.status, 'acknowledged');
  });

  it('opens a new incident when the matching one is resolved', async () => {
    const first = await send(alert);
    const id = first.body.incident.id;
    await request(app).post(`/api/incidents/${id}/acknowledge`).send({ assignee: 'alice' }).expect(200);
    await request(app).post(`/api/incidents/${id}/resolve`).send({}).expect(200);

    const res = await send(alert);
    assert.equal(res.status, 201);
    assert.equal(res.body.deduplicated, false);
    assert.notEqual(res.body.incident.id, id);
    assert.equal(res.body.incident.alertCount, 1);
    assert.equal(res.body.incident.fingerprint, first.body.incident.fingerprint);
  });

  it('creates exactly one incident from 5 identical concurrent alerts', async () => {
    const responses = await Promise.all(Array.from({ length: 5 }, () => send(alert)));

    const statuses = responses.map((r) => r.status).sort();
    assert.deepEqual(statuses, [200, 200, 200, 200, 201]);
    assert.equal(responses.filter((r) => r.body.deduplicated === false).length, 1);

    const incidents = await Incident.find();
    assert.equal(incidents.length, 1);
    assert.equal(incidents[0].alertCount, 5);
    assert.equal(incidents[0].timeline.filter((e) => e.type === 'alert').length, 4);
  });

  describe('validation', () => {
    it('rejects a missing source', async () => {
      const { source, ...body } = alert;
      const res = await send(body);
      assert.equal(res.status, 400);
      assert.deepEqual(fields(res), ['source']);
    });

    it('rejects unknown fields', async () => {
      const res = await send({ ...alert, status: 'resolved' });
      assert.equal(res.status, 400);
      assert.deepEqual(fields(res), ['status']);
    });

    it('rejects a short title, a bad severity and an over-long fingerprint', async () => {
      const res = await send({ ...alert, title: 'ab', severity: 'urgent', fingerprint: 'x'.repeat(201) });
      assert.equal(res.status, 400);
      assert.deepEqual(fields(res).sort(), ['fingerprint', 'severity', 'title']);
    });

    it('rejects a missing body', async () => {
      const res = await request(app).post('/api/alerts');
      assert.equal(res.status, 400);
    });

    it('does not create anything for an invalid alert', async () => {
      await send({ ...alert, title: 'ab' });
      assert.equal(await Incident.countDocuments(), 0);
    });
  });
});
