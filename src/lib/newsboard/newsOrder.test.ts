// Run: npx tsx --test src/lib/newsboard/newsOrder.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isKiezSource } from './newsTaxonomy';
import { orderBoard } from './newsFormat';

test('Kiez sources by name, case-insensitive, umlaut variants', () => {
  for (const s of ['Pro Schillerkiez', 'Facetten Neukölln', 'facettenneukoelln', 'Kiez und Kneipe', 'Schillerpromenade', 'Neuköllner Wochenkurier', 'neukoellner.net', 'Nachbarschaftstreff Schillerkiez'])
    assert.equal(isKiezSource(s), true, s);
  for (const s of ['Tagesspiegel', 'Berliner Zeitung', 'rbb24', 'taz', '', undefined, null])
    assert.equal(isKiezSource(s as any), false, String(s));
});

test('orderBoard: today by score desc (publishedAt tiebreak), yesterday/older by time, lead = today\'s top score', () => {
  const now = new Date('2026-09-22T09:00:00Z');
  const t1 = { id: 't1', score: 85, publishedAt: '2026-09-22T04:54:00Z' };
  const t2 = { id: 't2', score: 90, publishedAt: '2026-09-22T06:33:00Z' };
  const t3 = { id: 't3', score: 90, publishedAt: '2026-09-22T03:00:00Z' };
  const y1 = { id: 'y1', score: 0, publishedAt: '2026-09-21T20:00:00Z' };
  const y2 = { id: 'y2', score: 0, publishedAt: '2026-09-21T10:00:00Z' };
  const o1 = { id: 'o1', score: 0, publishedAt: '2026-09-18T07:15:00Z' };

  // shuffled input order
  const input = [y2, t1, o1, y1, t3, t2];

  const withLead = orderBoard(input, now);
  assert.equal(withLead.lead?.id, 't2'); // score 90, newer than t3 (also score 90)
  assert.deepEqual(withLead.today.map((x) => x.id), ['t3', 't1']);
  assert.deepEqual(withLead.yesterday.map((x) => x.id), ['y1', 'y2']);
  assert.deepEqual(withLead.older.map((x) => x.id), ['o1']);

  const noLead = orderBoard(input, now, false);
  assert.equal(noLead.lead, undefined);
  assert.deepEqual(noLead.today.map((x) => x.id), ['t2', 't3', 't1']);

  const empty = orderBoard([], now);
  assert.equal(empty.lead, undefined);
  assert.deepEqual(empty.today, []);
  assert.deepEqual(empty.yesterday, []);
  assert.deepEqual(empty.older, []);

  const onlyOlder = orderBoard([o1], now);
  assert.equal(onlyOlder.lead, undefined);
  assert.deepEqual(onlyOlder.older.map((x) => x.id), ['o1']);

  const onlyYesterday = orderBoard([y2, y1], now);
  assert.equal(onlyYesterday.lead?.id, 'y1');
  assert.deepEqual(onlyYesterday.yesterday.map((x) => x.id), ['y2']);
});

test('Kiez first: inside each day the Kiez sources come before the others', () => {
  const now = new Date('2026-12-11T20:00:00Z');
  const it = (id: string, at: string, score: number, kiez: boolean) => ({ id, publishedAt: at, score, kiez });
  const b = orderBoard([
    it('t-gen-95', '2026-12-11T10:00:00Z', 95, false),
    it('t-kiez-90', '2026-12-11T08:00:00Z', 90, true),
    it('t-kiez-70', '2026-12-11T09:00:00Z', 70, true),
    it('y-gen-late', '2026-12-10T22:00:00Z', 90, false),
    it('y-kiez-early', '2026-12-10T06:00:00Z', 70, true),
    it('o-gen-9', '2026-12-09T12:00:00Z', 90, false),
    it('o-kiez-9', '2026-12-09T07:00:00Z', 70, true),
    it('o-kiez-7', '2026-12-07T23:00:00Z', 90, true),
    it('o-gen-8', '2026-12-08T12:00:00Z', 90, false),
  ], now, false);
  // today: Kiez first (by score among themselves), then the rest by score
  assert.deepEqual(b.today.map((x) => x.id), ['t-kiez-90', 't-kiez-70', 't-gen-95']);
  assert.deepEqual(b.yesterday.map((x) => x.id), ['y-kiez-early', 'y-gen-late']);
  // older: a newer DAY always stays above an older one — Kiez leads only inside its own day
  assert.deepEqual(b.older.map((x) => x.id), ['o-kiez-9', 'o-gen-9', 'o-gen-8', 'o-kiez-7']);
});

test('Kiez first: items without the flag keep the old order', () => {
  const now = new Date('2026-12-11T20:00:00Z');
  const b = orderBoard([
    { id: 'a', publishedAt: '2026-12-11T08:00:00Z', score: 80 },
    { id: 'b', publishedAt: '2026-12-11T09:00:00Z', score: 90 },
  ], now, false);
  assert.deepEqual(b.today.map((x) => x.id), ['b', 'a']);
});
