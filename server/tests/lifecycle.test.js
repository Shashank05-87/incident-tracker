import { setupTestDb } from './helpers/db.js'; // first: sets NODE_ENV=test

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import request from 'supertest';

import app from '../src/app.js';
import Incident from '../src/models/Incident.js';

setupTestDb();

const base = { title: 'Checkout API 500s', service: 'checkout' };

async function createIncident(severity = 'critical') {
  const res = await request(app).post('/api/incidents').send({ ...base, severity });
  assert.equal(res.status, 201);
  return res.body.id;
}

const post = (id, action, body) => {
  const req = request(app).post(`/api/incidents/${id}/${action}`);
  return body === undefined ? req : req.send(body);
};

const last = (res) => res.body.timeline.at(-1);
const fields = (res) => res.body.error.details.map((d) => d.field);

async function acknowledged(severity) {
  const id = await createIncident(severity);
  assert.equal((await post(id, 'acknowledge', { assignee: 'alice' })).status, 200);
  return id;
}

async function resolved() {
  const id = await acknowledged('critical');
  const res = await post(id, 'resolve', { author: 'alice', summary: 'Bad deploy', rootCause: 'Config typo' });
  assert.equal(res.status, 200);
  return id;
}

describe('incident lifecycle', () => {
  it('runs the full flow triggered → acknowledged → resolved → reopened', async () => {
    const id = await createIncident();

    const ack = await post(id, 'acknowledge', { assignee: '  alice  ' });
    assert.equal(ack.status, 200);
    assert.equal(ack.body.status, 'acknowledged');
    assert.equal(ack.body.assignee, 'alice');
    assert.ok(ack.body.acknowledgedAt);
    assert.equal(ack.body.resolvedAt, undefined);
    assert.equal(ack.body.timeline.length, 2);
    assert.deepEqual(
      { type: last(ack).type, from: last(ack).from, to: last(ack).to, author: last(ack).author },
      { type: 'status_change', from: 'triggered', to: 'acknowledged', author: 'alice' },
    );

    const res = await post(id, 'resolve', { author: 'alice', summary: 'Bad deploy', rootCause: 'Config typo' });
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'resolved');
    assert.ok(res.body.resolvedAt);
    assert.ok(new Date(res.body.resolvedAt) >= new Date(ack.body.acknowledgedAt));
    assert.equal(res.body.acknowledgedAt, ack.body.acknowledgedAt);
    assert.equal(res.body.assignee, 'alice');
    assert.deepEqual(res.body.postmortem, { summary: 'Bad deploy', rootCause: 'Config typo' });
    assert.equal(res.body.timeline.length, 3);
    assert.equal(last(res).from, 'acknowledged');
    assert.equal(last(res).to, 'resolved');
    assert.equal(last(res).author, 'alice');

    const reopen = await post(id, 'reopen', { author: 'bob', reason: 'Errors are back' });
    assert.equal(reopen.status, 200);
    assert.equal(reopen.body.status, 'triggered');
    assert.equal(reopen.body.timeline.length, 4);
    assert.equal(last(reopen).type, 'status_change');
    assert.equal(last(reopen).from, 'resolved');
    assert.equal(last(reopen).to, 'triggered');
    assert.equal(last(reopen).author, 'bob');
    assert.equal(last(reopen).message, 'Errors are back');

    // A reopened incident can go through the cycle again.
    assert.equal((await post(id, 'acknowledge', { assignee: 'bob' })).status, 200);
  });

  it('returns 409 when skipping a step (resolving a triggered incident)', async () => {
    const id = await createIncident();
    const res = await post(id, 'resolve', { summary: 's', rootCause: 'r' });
    assert.equal(res.status, 409);
    assert.equal(res.body.error.message, 'Cannot move incident from triggered to resolved');
    assert.equal((await Incident.findById(id)).status, 'triggered');
  });

  it('returns 409 for a critical triggered incident even without a postmortem', async () => {
    const id = await createIncident('critical');
    const res = await post(id, 'resolve', {});
    assert.equal(res.status, 409);
  });

  it('returns 409 when acknowledging twice', async () => {
    const id = await acknowledged();
    const res = await post(id, 'acknowledge', { assignee: 'bob' });
    assert.equal(res.status, 409);
    assert.equal(res.body.error.message, 'Cannot move incident from acknowledged to acknowledged');
    assert.equal((await Incident.findById(id)).assignee, 'alice');
  });

  it('returns 409 when reopening an incident that is not resolved', async () => {
    const id = await createIncident();
    const res = await post(id, 'reopen');
    assert.equal(res.status, 409);
    assert.equal(res.body.error.message, 'Cannot move incident from triggered to triggered');
  });

  it('requires summary and rootCause to resolve a critical incident', async () => {
    const id = await acknowledged('critical');

    const res = await post(id, 'resolve', { summary: 'Bad deploy' });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.message, 'Validation failed');
    assert.deepEqual(fields(res), ['rootCause']);

    const none = await post(id, 'resolve');
    assert.equal(none.status, 400);
    assert.deepEqual(fields(none).sort(), ['rootCause', 'summary']);

    const blank = await post(id, 'resolve', { summary: 'Bad deploy', rootCause: '   ' });
    assert.equal(blank.status, 400);
    assert.deepEqual(fields(blank), ['rootCause']);

    assert.equal((await Incident.findById(id)).status, 'acknowledged');
  });

  it('resolves a warning incident without a postmortem', async () => {
    const id = await acknowledged('warning');
    const res = await post(id, 'resolve');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'resolved');
    assert.ok(res.body.resolvedAt);
  });

  it('rejects resolve fields longer than 2000 characters', async () => {
    const id = await acknowledged('warning');
    const res = await post(id, 'resolve', { summary: 'x'.repeat(2001) });
    assert.equal(res.status, 400);
    assert.deepEqual(fields(res), ['summary']);
  });

  it('reopen clears assignee, timestamps and postmortem but keeps the timeline', async () => {
    const id = await resolved();
    const before = (await Incident.findById(id)).timeline.length;

    const res = await post(id, 'reopen', { reason: 'Regression' });
    assert.equal(res.status, 200);
    assert.equal(res.body.assignee, undefined);
    assert.equal(res.body.acknowledgedAt, undefined);
    assert.equal(res.body.resolvedAt, undefined);
    assert.equal(res.body.postmortem, undefined);
    assert.equal(res.body.timeline.length, before + 1);
    assert.deepEqual(
      res.body.timeline.map((e) => e.type),
      ['created', 'status_change', 'status_change', 'status_change'],
    );

    const stored = await Incident.findById(id).lean();
    assert.equal(stored.assignee, undefined);
    assert.equal(stored.acknowledgedAt, undefined);
    assert.equal(stored.resolvedAt, undefined);
    assert.equal(stored.postmortem, undefined);
  });

  it('acknowledge requires an assignee of 1–60 characters', async () => {
    const id = await createIncident();
    assert.deepEqual(fields(await post(id, 'acknowledge', {})), ['assignee']);
    assert.deepEqual(fields(await post(id, 'acknowledge', { assignee: '   ' })), ['assignee']);
    assert.deepEqual(fields(await post(id, 'acknowledge', { assignee: 'a'.repeat(61) })), ['assignee']);
    assert.deepEqual(fields(await post(id, 'acknowledge', { assignee: 'a', extra: 1 })), ['extra']);
  });

  it('returns 400 for a malformed id and 404 for an unknown one', async () => {
    const bad = await post('not-an-id', 'acknowledge', { assignee: 'alice' });
    assert.equal(bad.status, 400);
    assert.deepEqual(fields(bad), ['id']);

    const missing = await post(new mongoose.Types.ObjectId().toString(), 'acknowledge', { assignee: 'alice' });
    assert.equal(missing.status, 404);
    assert.equal(missing.body.error.message, 'Incident not found');
  });

  it('lets exactly one of two simultaneous acknowledges win', async () => {
    const id = await createIncident();
    const [a, b] = await Promise.all([
      post(id, 'acknowledge', { assignee: 'alice' }),
      post(id, 'acknowledge', { assignee: 'bob' }),
    ]);

    assert.deepEqual([a.status, b.status].sort(), [200, 409]);
    const winner = a.status === 200 ? a : b;
    const stored = await Incident.findById(id);
    assert.equal(stored.assignee, winner.body.assignee);
    assert.equal(stored.timeline.filter((e) => e.type === 'status_change').length, 1);
  });
});

describe('POST /api/incidents/:id/notes', () => {
  it('appends a note and returns 201', async () => {
    const id = await createIncident();
    const res = await post(id, 'notes', { message: '  Rolled back to v41  ', author: 'alice' });
    assert.equal(res.status, 201);
    assert.equal(res.body.timeline.length, 2);
    assert.equal(last(res).type, 'note');
    assert.equal(last(res).message, 'Rolled back to v41');
    assert.equal(last(res).author, 'alice');
    assert.ok(last(res).at);
    assert.equal(res.body.status, 'triggered');

    const second = await post(id, 'notes', { message: 'Monitoring' });
    assert.equal(second.status, 201);
    assert.deepEqual(
      second.body.timeline.map((e) => e.message),
      ['Incident created', 'Rolled back to v41', 'Monitoring'],
    );
  });

  it('rejects an empty or missing message', async () => {
    const id = await createIncident();
    for (const body of [{ message: '' }, { message: '   ' }, {}, { message: 'x'.repeat(1001) }]) {
      const res = await post(id, 'notes', body);
      assert.equal(res.status, 400);
      assert.deepEqual(fields(res), ['message']);
    }
  });

  it('returns 404 for an unknown incident', async () => {
    const res = await post(new mongoose.Types.ObjectId().toString(), 'notes', { message: 'hello' });
    assert.equal(res.status, 404);
  });
});
