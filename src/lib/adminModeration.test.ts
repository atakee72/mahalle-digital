import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeBulkDeltas, type FlaggedItem } from './adminModeration';

const mk = (id: string, authorId: string, strikes: number, admin = false) =>
  ({ _id: id, authorId, authorStrikes: strikes, authorIsBanned: false, authorIsAdmin: admin, contentType: 'topic', title: id }) as unknown as FlaggedItem;

test('admin author: unchanged count, no ban, closedOnly, running total not advanced', () => {
  const rows = computeBulkDeltas([mk('a', 'adm', 2, true), mk('b', 'adm', 2, true)]);
  for (const r of rows) {
    assert.equal(r.from, 2);
    assert.equal(r.to, 2);
    assert.equal(r.ban, false);
    assert.equal(r.closedOnly, true);
  }
});

test('member strike math is unchanged', () => {
  const rows = computeBulkDeltas([mk('a', 'u', 1), mk('b', 'u', 1)]);
  assert.deepEqual(rows.map((r) => [r.from, r.to, r.ban]), [[1, 2, false], [2, 3, true]]);
  assert.equal(rows[0].closedOnly, undefined);
});
