import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { STATUSES, SEVERITIES, ENVIRONMENTS, TIMELINE_TYPES } from '../src/utils/constants.js';
import { ALLOWED, canTransition } from '../src/utils/transitions.js';

describe('canTransition', () => {
  describe('allowed transitions', () => {
    for (const [from, to] of [
      ['triggered', 'acknowledged'],
      ['acknowledged', 'resolved'],
      ['resolved', 'triggered'], // reopen
    ]) {
      it(`${from} -> ${to}`, () => {
        assert.equal(canTransition(from, to), true);
      });
    }
  });

  describe('skipping a step', () => {
    it('triggered -> resolved is not allowed', () => {
      assert.equal(canTransition('triggered', 'resolved'), false);
    });
  });

  describe('moving backwards', () => {
    it('acknowledged -> triggered is not allowed', () => {
      assert.equal(canTransition('acknowledged', 'triggered'), false);
    });

    it('resolved -> acknowledged is not allowed', () => {
      assert.equal(canTransition('resolved', 'acknowledged'), false);
    });
  });

  describe('unknown statuses', () => {
    it('unknown from', () => {
      assert.equal(canTransition('closed', 'acknowledged'), false);
    });

    it('unknown to', () => {
      assert.equal(canTransition('triggered', 'closed'), false);
    });

    it('both unknown', () => {
      assert.equal(canTransition('open', 'closed'), false);
    });

    it('undefined and null', () => {
      assert.equal(canTransition(undefined, 'acknowledged'), false);
      assert.equal(canTransition('triggered', undefined), false);
      assert.equal(canTransition(null, null), false);
      assert.equal(canTransition(), false);
    });

    it('is case-sensitive', () => {
      assert.equal(canTransition('Triggered', 'Acknowledged'), false);
    });

    it('prototype keys do not match', () => {
      for (const key of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
        assert.equal(canTransition(key, 'acknowledged'), false, `from=${key}`);
        assert.equal(canTransition('triggered', key), false, `to=${key}`);
      }
    });
  });

  describe('self-transition', () => {
    for (const status of STATUSES) {
      it(`${status} -> ${status} is not allowed`, () => {
        assert.equal(canTransition(status, status), false);
      });
    }
  });
});

describe('shared lists', () => {
  it('ALLOWED only uses known statuses, and every status has an entry', () => {
    assert.deepEqual(Object.keys(ALLOWED).sort(), [...STATUSES].sort());
    for (const [from, targets] of Object.entries(ALLOWED)) {
      for (const to of targets) {
        assert.ok(STATUSES.includes(to), `${from} -> ${to}: unknown target`);
      }
    }
  });

  it('lists and rules are frozen', () => {
    for (const list of [STATUSES, SEVERITIES, ENVIRONMENTS, TIMELINE_TYPES, ALLOWED]) {
      assert.ok(Object.isFrozen(list));
    }
    for (const targets of Object.values(ALLOWED)) {
      assert.ok(Object.isFrozen(targets));
    }
  });
});
