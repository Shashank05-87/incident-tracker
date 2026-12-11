import { setupTestDb } from './helpers/db.js'; // first: sets NODE_ENV=test

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import request from 'supertest';

import app from '../src/app.js';
import Incident from '../src/models/Incident.js';

setupTestDb();

const valid = { title: 'Checkout API 500s', service: 'checkout', severity: 'critical' };

function create(body = valid) {
  return request(app).post('/api/incidents').send(body);
}

function fields(res) {
  return res.body.error.details.map((d) => d.field);
}

describe('POST /api/incidents', () => {
  it('creates an incident with a sequential key and a "created" timeline entry', async () => {
    const res = await create();
    assert.equal(res.status, 201);
    assert.equal(res.body.key, 'INC-1001');
    assert.equal(res.body.status, 'triggered');
    assert.ok(res.body.id);
    assert.equal(res.body._id, undefined);
    assert.equal(res.body.__v, undefined);
    assert.equal(res.body.timeline.length, 1);
    assert.equal(res.body.timeline[0].type, 'created');
    assert.equal(res.body.timeline[0].message, 'Incident created');

    const second = await create({ ...valid, title: 'Second incident' });
    assert.equal(second.status, 201);
    assert.equal(second.body.key, 'INC-1002');
  });

  it('rejects missing required fields with details', async () => {
    const res = await create({ description: 'no title, service or severity' });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.message, 'Validation failed');
    for (const field of ['title', 'service', 'severity']) {
      assert.ok(fields(res).includes(field), `missing detail for ${field}`);
    }
  });

  it('rejects invalid values with details', async () => {
    const res = await create({ ...valid, title: 'ab', severity: 'apocalyptic', environment: 'moon' });
    assert.equal(res.status, 400);
    assert.deepEqual(fields(res).sort(), ['environment', 'severity', 'title']);
  });

  it('rejects an unknown field', async () => {
    const res = await create({ ...valid, priority: 'p1' });
    assert.equal(res.status, 400);
    assert.deepEqual(fields(res), ['priority']);
  });

  it('rejects status on create', async () => {
    const res = await create({ ...valid, status: 'resolved' });
    assert.equal(res.status, 400);
    assert.deepEqual(fields(res), ['status']);
  });
});

describe('GET /api/incidents', () => {
  it('filters by status', async () => {
    await create();
    await Incident.create({ ...valid, title: 'Already acknowledged', status: 'acknowledged' });

    const res = await request(app).get('/api/incidents?status=acknowledged');
    assert.equal(res.status, 200);
    assert.equal(res.body.data.length, 1);
    assert.equal(res.body.data[0].title, 'Already acknowledged');
  });

  it('filters by severity', async () => {
    await create();
    await create({ ...valid, title: 'Minor blip', severity: 'info' });

    const res = await request(app).get('/api/incidents?severity=info');
    assert.equal(res.status, 200);
    assert.deepEqual(
      res.body.data.map((i) => i.title),
      ['Minor blip'],
    );
  });

  it('rejects an invalid filter value', async () => {
    const res = await request(app).get('/api/incidents?status=closed');
    assert.equal(res.status, 400);
    assert.deepEqual(fields(res), ['status']);
  });

  it('searches titles case-insensitively', async () => {
    await create({ ...valid, title: 'Database latency spike' });
    await create({ ...valid, title: 'Login failures' });

    const res = await request(app).get('/api/incidents?q=DATABASE');
    assert.equal(res.status, 200);
    assert.deepEqual(
      res.body.data.map((i) => i.title),
      ['Database latency spike'],
    );
  });

  it('treats regex special characters literally', async () => {
    await create({ ...valid, title: 'Payment (EU) errors' });
    await create({ ...valid, title: 'Payment EU errors' });

    const unbalanced = await request(app).get('/api/incidents').query({ q: '(' });
    assert.equal(unbalanced.status, 200);
    assert.deepEqual(
      unbalanced.body.data.map((i) => i.title),
      ['Payment (EU) errors'],
    );

    const dot = await request(app).get('/api/incidents').query({ q: 'Payment.EU' });
    assert.equal(dot.status, 200);
    assert.equal(dot.body.data.length, 0);
  });

  it('paginates newest first with correct numbers', async () => {
    for (let i = 1; i <= 25; i++) {
      await Incident.create({ ...valid, title: `Incident number ${i}` });
    }

    const res = await request(app).get('/api/incidents?page=3&limit=10');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.pagination, { page: 3, limit: 10, total: 25, pages: 3 });
    assert.equal(res.body.data.length, 5);
    assert.equal(res.body.data.at(-1).title, 'Incident number 1');

    const first = await request(app).get('/api/incidents');
    assert.deepEqual(first.body.pagination, { page: 1, limit: 20, total: 25, pages: 2 });
    assert.equal(first.body.data[0].title, 'Incident number 25');
  });

  it('rejects out-of-range pagination', async () => {
    const res = await request(app).get('/api/incidents?page=0&limit=101');
    assert.equal(res.status, 400);
    assert.deepEqual(fields(res).sort(), ['limit', 'page']);
  });
});

describe('GET /api/incidents/:id', () => {
  it('returns the incident', async () => {
    const created = await create();
    const res = await request(app).get(`/api/incidents/${created.body.id}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.key, 'INC-1001');
  });

  it('returns 400 for an invalid id', async () => {
    for (const id of ['not-an-id', 'aaaaaaaaaaaa']) {
      const res = await request(app).get(`/api/incidents/${id}`);
      assert.equal(res.status, 400, `id=${id}`);
      assert.deepEqual(fields(res), ['id']);
    }
  });

  it('returns 404 when the incident does not exist', async () => {
    const res = await request(app).get(`/api/incidents/${new mongoose.Types.ObjectId()}`);
    assert.equal(res.status, 404);
  });
});

describe('PATCH /api/incidents/:id', () => {
  it('records a severity change in the timeline', async () => {
    const created = await create();
    const res = await request(app)
      .patch(`/api/incidents/${created.body.id}`)
      .send({ severity: 'warning' });

    assert.equal(res.status, 200);
    assert.equal(res.body.severity, 'warning');
    const entry = res.body.timeline.at(-1);
    assert.equal(entry.type, 'severity_change');
    assert.equal(entry.from, 'critical');
    assert.equal(entry.to, 'warning');
  });

  it('does not add a timeline entry when severity is unchanged', async () => {
    const created = await create();
    const res = await request(app)
      .patch(`/api/incidents/${created.body.id}`)
      .send({ title: 'Checkout API 500s (EU only)', severity: 'critical' });

    assert.equal(res.status, 200);
    assert.equal(res.body.title, 'Checkout API 500s (EU only)');
    assert.equal(res.body.timeline.length, 1);
  });

  it('rejects status', async () => {
    const created = await create();
    const res = await request(app)
      .patch(`/api/incidents/${created.body.id}`)
      .send({ status: 'resolved' });

    assert.equal(res.status, 400);
    assert.deepEqual(fields(res), ['status']);
  });

  it('rejects an empty body with a single "body" detail', async () => {
    const created = await create();
    const res = await request(app).patch(`/api/incidents/${created.body.id}`).send({});
    assert.equal(res.status, 400);
    assert.equal(res.body.error.details.length, 1);
    assert.equal(res.body.error.details[0].field, 'body');
    assert.equal(res.body.error.details[0].message, 'At least one field is required');
  });

  it('returns 404 when the incident does not exist', async () => {
    const res = await request(app)
      .patch(`/api/incidents/${new mongoose.Types.ObjectId()}`)
      .send({ severity: 'info' });
    assert.equal(res.status, 404);
  });
});

describe('DELETE /api/incidents/:id', () => {
  it('deletes the incident, then it is gone', async () => {
    const created = await create();

    const del = await request(app).delete(`/api/incidents/${created.body.id}`);
    assert.equal(del.status, 204);

    const get = await request(app).get(`/api/incidents/${created.body.id}`);
    assert.equal(get.status, 404);
  });

  it('returns 404 when the incident does not exist', async () => {
    const res = await request(app).delete(`/api/incidents/${new mongoose.Types.ObjectId()}`);
    assert.equal(res.status, 404);
  });
});
