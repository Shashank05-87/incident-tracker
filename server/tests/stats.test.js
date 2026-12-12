import { setupTestDb } from './helpers/db.js'; // first: sets NODE_ENV=test

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

import app from '../src/app.js';
import Incident from '../src/models/Incident.js';

setupTestDb();

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

const getStats = (query = '') => request(app).get(`/api/stats${query}`);

// Raw inserts bypass Mongoose timestamps and the incident-number hook, so createdAt and the
// lifecycle dates are exactly what each test sets.
async function insertFixtures() {
  const now = Date.now();
  const at = (ms) => new Date(now - ms);
  const base = { service: 'checkout', environment: 'prod', source: 'datadog', timeline: [] };

  await Incident.collection.insertMany([
    { ...base, incidentNumber: 1001, title: 'Open critical', severity: 'critical', status: 'triggered',
      alertCount: 3, createdAt: at(1 * HOUR) },
    { ...base, incidentNumber: 1002, title: 'Open warning', severity: 'warning', status: 'triggered',
      alertCount: 1, createdAt: at(2 * HOUR) },
    { ...base, incidentNumber: 1003, title: 'Acked critical', severity: 'critical', status: 'acknowledged',
      alertCount: 2, createdAt: at(3 * HOUR), acknowledgedAt: at(3 * HOUR - 10 * MIN) },
    { ...base, incidentNumber: 1004, title: 'Resolved warning', severity: 'warning', status: 'resolved',
      alertCount: 1, createdAt: at(5 * HOUR), acknowledgedAt: at(5 * HOUR - 20 * MIN),
      resolvedAt: at(3 * HOUR) },
    // 30 days old: excluded by ?days=7.
    { ...base, incidentNumber: 1005, title: 'Old resolved info', severity: 'info', status: 'resolved',
      alertCount: 4, createdAt: at(30 * DAY), acknowledgedAt: at(30 * DAY - 30 * MIN),
      resolvedAt: at(30 * DAY - 4 * HOUR) },
  ]);
}

describe('GET /api/stats', () => {
  it('returns zeros and nulls on an empty database', async () => {
    const res = await getStats();
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, {
      byStatus: { triggered: 0, acknowledged: 0, resolved: 0 },
      openBySeverity: { critical: 0, warning: 0, info: 0 },
      mtta: null,
      mttr: null,
      alerts: { total: 0, deduplicated: 0 },
    });
  });

  it('computes counts, MTTA, MTTR and alert totals over all time', async () => {
    await insertFixtures();
    const res = await getStats();
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, {
      byStatus: { triggered: 2, acknowledged: 1, resolved: 2 },
      openBySeverity: { critical: 2, warning: 1, info: 0 },
      mtta: 20 * MIN, // avg of 10, 20 and 30 minutes
      mttr: 3 * HOUR, // avg of 2 and 4 hours, resolved incidents only
      alerts: { total: 11, deduplicated: 6 }, // 11 alerts across 5 incidents
    });
  });

  it('limits to incidents created in the last `days` days', async () => {
    await insertFixtures();
    const res = await getStats('?days=7');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, {
      byStatus: { triggered: 2, acknowledged: 1, resolved: 1 },
      openBySeverity: { critical: 2, warning: 1, info: 0 },
      mtta: 15 * MIN,
      mttr: 2 * HOUR,
      alerts: { total: 7, deduplicated: 3 },
    });
  });

  it('counts alerts ingested through the API', async () => {
    const alert = { title: 'Disk almost full', service: 'search', severity: 'info', source: 'prometheus' };
    for (let i = 0; i < 3; i++) await request(app).post('/api/alerts').send(alert).expect(i === 0 ? 201 : 200);

    const res = await getStats('?days=1');
    assert.deepEqual(res.body.alerts, { total: 3, deduplicated: 2 });
    assert.deepEqual(res.body.openBySeverity, { critical: 0, warning: 0, info: 1 });
  });

  for (const days of ['0', '366', '1.5', 'abc']) {
    it(`rejects days=${days}`, async () => {
      const res = await getStats(`?days=${days}`);
      assert.equal(res.status, 400);
      assert.deepEqual(res.body.error.details.map((d) => d.field), ['days']);
    });
  }
});
