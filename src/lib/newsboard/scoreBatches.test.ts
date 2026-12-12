import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chunk, scoreInGroups, capPerSource, passMarkFor, kiezFirstByScore, KIEZ_PASS_MARK, GENERAL_PASS_MARK } from './scoreBatches';

test('chunk splits into groups of the given size, the rest in the last one', () => {
  assert.deepEqual(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(chunk([], 25), []);
  assert.deepEqual(chunk([1, 2], 25), [[1, 2]]);
});

const items = (n: number) => Array.from({ length: n }, (_, i) => 'a' + i);
const full = (group: string[]) => new Map(group.map((g, i) => [i, g.toUpperCase()]));

test('every article gets its score, in the original order, across groups', async () => {
  let calls = 0;
  const out = await scoreInGroups(items(5), 2, async (g) => { calls++; return full(g); });
  assert.deepEqual(out.scores, ['A0', 'A1', 'A2', 'A3', 'A4']);
  assert.equal(out.unscored, 0);
  assert.deepEqual(out.reasons, []);
  assert.equal(calls, 3);
});

test('a group that answers only part is asked once more for the rest', async () => {
  const seen: string[][] = [];
  const out = await scoreInGroups(items(4), 4, async (g) => {
    seen.push(g);
    return seen.length === 1 ? new Map([[0, 'A0'], [2, 'A2']]) : full(g);
  });
  assert.deepEqual(seen[1], ['a1', 'a3']); // only the missing ones go again
  assert.deepEqual(out.scores, ['A0', 'A1', 'A2', 'A3']);
  assert.equal(out.unscored, 0);
});

test('still missing after the second try: left undefined and counted', async () => {
  const out = await scoreInGroups(items(3), 3, async () => new Map([[0, 'X']]));
  assert.equal(out.scores[0], 'X');
  assert.equal(out.scores[1], 'X'); // second try answered its first item (a1)
  assert.equal(out.scores[2], undefined);
  assert.equal(out.unscored, 1);
  assert.deepEqual(out.reasons, ['incomplete']);
});

test('a group that throws is retried once; a second throw gives its reason, other groups are unaffected', async () => {
  let n = 0;
  const out = await scoreInGroups(items(4), 2, async (g) => {
    if (g[0] === 'a0') { n++; throw new Error('http 500'); }
    return full(g);
  }, (e) => (e as Error).message);
  assert.equal(n, 2);
  assert.deepEqual(out.scores, [undefined, undefined, 'A2', 'A3']);
  assert.equal(out.unscored, 2);
  assert.deepEqual(out.reasons, ['http 500']);
});

test('a throw, then success on the retry: nothing is lost', async () => {
  let n = 0;
  const out = await scoreInGroups(items(2), 2, async (g) => { if (++n === 1) throw new Error('x'); return full(g); });
  assert.deepEqual(out.scores, ['A0', 'A1']);
  assert.equal(out.unscored, 0);
});

test('ids outside the group are ignored', async () => {
  const out = await scoreInGroups(items(2), 2, async () => new Map([[0, 'A'], [1, 'B'], [7, 'Z'], [-1, 'Q']]));
  assert.deepEqual(out.scores, ['A', 'B']);
});

test('capPerSource keeps the order, holds a source to its limit and stops at the total', () => {
  const list = [
    { s: 'amt', t: 1 }, { s: 'amt', t: 2 }, { s: 'tsp', t: 3 }, { s: 'amt', t: 4 }, { s: 'amt', t: 5 }, { s: 'tsp', t: 6 }, { s: 'taz', t: 7 },
  ];
  const out = capPerSource(list, (x) => x.s, { amt: 3 }, 5);
  assert.deepEqual(out.map((x) => x.t), [1, 2, 3, 4, 6]);
});

test('capPerSource without limits is a plain slice', () => {
  assert.deepEqual(capPerSource([1, 2, 3], () => 'x', {}, 2), [1, 2]);
});

test('pass mark: a Kiez source passes at 70, every other source needs 80', () => {
  assert.equal(KIEZ_PASS_MARK, 70);
  assert.equal(GENERAL_PASS_MARK, 80);
  for (const kiez of ['Pro Schillerkiez', 'Facetten Neukölln', 'Kiez und Kneipe', 'Schillerpromenade', 'Bezirksamt Neukölln']) assert.equal(passMarkFor(kiez), 70, kiez);
  for (const general of ['Tagesspiegel', 'Berliner Kurier', 'nd-aktuell', 'Berliner Zeitung', 'taz', 'Entwicklungsstadt', 'bundle_app', 'queer_de', '', undefined]) assert.equal(passMarkFor(general), 80, String(general));
});

test('capPerSource: a source named like an Object property is not capped by accident', () => {
  const items = ['constructor', 'constructor', 'toString', '__proto__'].map((s, i) => ({ s, i }));
  assert.equal(capPerSource(items, (x) => x.s, { Tagesspiegel: 3 }, 20).length, 4);
});

test('selection order: Kiez sources take their places first, so the cap only cuts general articles', () => {
  const a = (sourceName: string, relevanceScore: number) => ({ sourceName, relevanceScore });
  const list = [a('Tagesspiegel', 95), a('Pro Schillerkiez', 70), a('taz', 90), a('Facetten Neukölln', 90), a('Berliner Zeitung', 85)];
  const sorted = [...list].sort(kiezFirstByScore);
  assert.deepEqual(sorted.map((x) => x.sourceName), ['Facetten Neukölln', 'Pro Schillerkiez', 'Tagesspiegel', 'taz', 'Berliner Zeitung']);
  assert.deepEqual(capPerSource(sorted, (x) => x.sourceName, {}, 3).map((x) => x.sourceName), ['Facetten Neukölln', 'Pro Schillerkiez', 'Tagesspiegel']);
});
