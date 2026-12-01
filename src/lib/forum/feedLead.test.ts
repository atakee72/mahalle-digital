import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isWideLead, LEAD_MAX_AGE_MS } from './feedLead';

const now = Date.parse('2026-12-01T22:00:00+01:00');
const ago = (ms: number) => new Date(now - ms).toISOString();

test('the newest post is wide while it is younger than two days', () => {
  assert.equal(isWideLead({ index: 0, date: ago(60_000), now, ownStatus: null }), true);
  assert.equal(isWideLead({ index: 0, date: ago(LEAD_MAX_AGE_MS - 1), now, ownStatus: null }), true);
  assert.equal(isWideLead({ index: 0, date: ago(LEAD_MAX_AGE_MS), now, ownStatus: null }), false);
});

test('only the first card of the list can be wide', () => {
  assert.equal(isWideLead({ index: 1, date: ago(60_000), now, ownStatus: null }), false);
});

test('an own card that wears a status banner keeps its one slot', () => {
  for (const s of ['pending', 'rejected', 'reported'] as const) {
    assert.equal(isWideLead({ index: 0, date: ago(60_000), now, ownStatus: s }), false);
  }
});

test('a missing, broken or future date is never wide', () => {
  assert.equal(isWideLead({ index: 0, date: undefined, now, ownStatus: null }), false);
  assert.equal(isWideLead({ index: 0, date: 'nonsense', now, ownStatus: null }), false);
  assert.equal(isWideLead({ index: 0, date: ago(-3_600_000), now, ownStatus: null }), false);
});
