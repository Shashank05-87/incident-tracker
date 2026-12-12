import { describe, expect, it } from 'vitest';

import { EMPTY, formatDateTime, formatDuration, timeAgo } from './format.js';

const S = 1000;
const M = 60 * S;
const H = 60 * M;
const D = 24 * H;

describe('formatDuration', () => {
  it.each([null, undefined, NaN, -1, Infinity, '5000'])('returns — for %s', (value) => {
    expect(formatDuration(value)).toBe(EMPTY);
  });

  it.each([
    [0, '0s'],
    [999, '0s'],
    [47 * S, '47s'],
    [M - 1, '59s'],
    [M, '1m'],
    [29 * M + 59 * S, '29m'],
    [H - 1, '59m'],
    [H, '1h'],
    [2 * H, '2h'],
    [2 * H + 33 * M, '2h 33m'],
    [D - 1, '23h 59m'],
    [D, '1d'],
    [3 * D, '3d'],
    [3 * D + 4 * H + 59 * M, '3d 4h'],
    [400 * D, '400d'],
  ])('formats %i ms as %s', (ms, expected) => {
    expect(formatDuration(ms)).toBe(expected);
  });
});

describe('formatDateTime', () => {
  it.each([null, undefined, '', 'not a date'])('returns — for %s', (value) => {
    expect(formatDateTime(value)).toBe(EMPTY);
  });

  it('formats ISO strings, Dates and epoch ms the same way, as local time', () => {
    const iso = '2026-12-12T09:30:15.000Z';
    const expected = new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'medium' });
    expect(formatDateTime(iso)).toBe(expected);
    expect(formatDateTime(new Date(iso))).toBe(expected);
    expect(formatDateTime(new Date(iso).getTime())).toBe(expected);
  });
});

describe('timeAgo', () => {
  const now = new Date('2026-12-12T12:00:00.000Z').getTime();
  const ago = (ms) => new Date(now - ms);

  it.each([null, undefined, '', 'not a date'])('returns — for %s', (value) => {
    expect(timeAgo(value, now)).toBe(EMPTY);
  });

  it('says "just now" under a minute and for future times (clock skew)', () => {
    expect(timeAgo(ago(0), now)).toBe('just now');
    expect(timeAgo(ago(30 * S), now)).toBe('just now');
    expect(timeAgo(ago(M - 1), now)).toBe('just now');
    expect(timeAgo(new Date(now + 5 * M), now)).toBe('just now');
  });

  it.each([
    [M, '1m ago'],
    [5 * M + 30 * S, '5m ago'],
    [H - 1, '59m ago'],
    [H, '1h ago'],
    [3 * H, '3h ago'],
    [D - 1, '23h ago'],
    [D, '1d ago'],
    [12 * D, '12d ago'],
  ])('formats %i ms ago as %s', (ms, expected) => {
    expect(timeAgo(ago(ms), now)).toBe(expected);
  });

  it('accepts ISO strings and epoch milliseconds', () => {
    expect(timeAgo('2026-12-12T09:00:00.000Z', now)).toBe('3h ago');
    expect(timeAgo(now - 5 * M, now)).toBe('5m ago');
  });

  it('defaults "now" to the current time', () => {
    expect(timeAgo(new Date(Date.now() - 2 * H))).toBe('2h ago');
  });
});
