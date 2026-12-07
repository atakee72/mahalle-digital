import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sortPins, movePin, sameIdSet } from './pinRules';

const day = (n: number) => new Date(Date.UTC(2030, 0, n)).toISOString();

test('without a stored order: latest pin end first (the old rule)', () => {
  const out = sortPins([
    { _id: 'a', pinnedUntil: day(1) },
    { _id: 'b', pinnedUntil: day(3) },
    { _id: 'c', pinnedUntil: day(2) },
  ]);
  assert.deepEqual(out.map((x) => x._id), ['b', 'c', 'a']);
});

test('a stored order wins over the pin end date', () => {
  const out = sortPins([
    { _id: 'a', pinnedUntil: day(1), pinOrder: 0 },
    { _id: 'b', pinnedUntil: day(3), pinOrder: 2 },
    { _id: 'c', pinnedUntil: day(2), pinOrder: 1 },
  ]);
  assert.deepEqual(out.map((x) => x._id), ['a', 'c', 'b']);
});

test('a pin without an order (new or re-pinned) stands above the ordered ones', () => {
  const out = sortPins([
    { _id: 'a', pinnedUntil: day(5), pinOrder: 0 },
    { _id: 'b', pinnedUntil: day(1) },
    { _id: 'c', pinnedUntil: day(4), pinOrder: 1 },
  ]);
  assert.deepEqual(out.map((x) => x._id), ['b', 'a', 'c']);
});

test('sortPins does not change its input', () => {
  const input = [
    { _id: 'a', pinnedUntil: day(1) },
    { _id: 'b', pinnedUntil: day(3) },
  ];
  sortPins(input);
  assert.deepEqual(input.map((x) => x._id), ['a', 'b']);
});

test('movePin moves one id to a new place', () => {
  assert.deepEqual(movePin(['a', 'b', 'c'], 'c', 0), ['c', 'a', 'b']);
  assert.deepEqual(movePin(['a', 'b', 'c'], 'a', 2), ['b', 'c', 'a']);
  assert.deepEqual(movePin(['a', 'b', 'c'], 'b', 1), ['a', 'b', 'c']);
});

test('movePin clamps the target and ignores an unknown id', () => {
  assert.deepEqual(movePin(['a', 'b', 'c'], 'a', 9), ['b', 'c', 'a']);
  assert.deepEqual(movePin(['a', 'b', 'c'], 'a', -1), ['a', 'b', 'c']);
  assert.deepEqual(movePin(['a', 'b', 'c'], 'x', 0), ['a', 'b', 'c']);
});

test('sameIdSet: same members in any order, no duplicates', () => {
  assert.equal(sameIdSet(['a', 'b'], ['b', 'a']), true);
  assert.equal(sameIdSet(['a', 'b'], ['a']), false);
  assert.equal(sameIdSet(['a', 'a'], ['a', 'b']), false);
  assert.equal(sameIdSet([], []), true);
});
