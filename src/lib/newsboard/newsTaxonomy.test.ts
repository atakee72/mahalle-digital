// Run: npx tsx --test src/lib/newsboard/newsTaxonomy.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveSektion, quelleDisplay } from './newsTaxonomy';

// GPT's category list in fetch-daily.ts: local, city, regional, culture,
// environment, politics, health, education, housing, transport, community —
// plus the off-list values it returns in practice (sport, crime, technology,
// entertainment). Each must land where a reader expects it.
test('GPT "transport" is Verkehr, not Sport (2026-10-01: 11 of 100 prod items showed as SPORT)', () => {
  assert.equal(resolveSektion('transport'), 'verkehr');
  assert.equal(resolveSektion('Transport'), 'verkehr');
});

test('genuine sport stays sport', () => {
  assert.equal(resolveSektion('sport'), 'sport');
  assert.equal(resolveSektion('sports'), 'sport');
  assert.equal(resolveSektion('Fußball'), 'sport');
});

test('the rest of the GPT list', () => {
  assert.equal(resolveSektion('politics'), 'politik');
  assert.equal(resolveSektion('culture'), 'kultur');
  assert.equal(resolveSektion('environment'), 'klima');
  for (const c of ['local', 'city', 'regional', 'health', 'education', 'housing', 'community', 'crime', null, undefined, '']) {
    assert.equal(resolveSektion(c), 'lokales', String(c));
  }
});

test('quelleDisplay: a source the board knows keeps its own mark and name', () => {
  assert.deepEqual(quelleDisplay('Tagesspiegel', 'ai_fetched'), { key: 'tsp', name: 'Tagesspiegel', short: 'TS', token: '--quelle-tsp' });
  assert.equal(quelleDisplay('Bezirksamt Neukölln', 'user_submitted').key, 'user');
});

test('quelleDisplay: an unknown source prints its REAL name, never "NewsData"', () => {
  assert.deepEqual(quelleDisplay('Bezirksamt Neukölln', 'ai_fetched'), { key: 'newsdata', name: 'Bezirksamt Neukölln', short: 'BN', token: '--quelle-newsdata' });
  assert.equal(quelleDisplay('Pro Schillerkiez', 'ai_fetched').short, 'PS');
  assert.equal(quelleDisplay('Kiez und Kneipe', 'ai_fetched').short, 'KK');
  assert.equal(quelleDisplay('Entwicklungsstadt', 'ai_fetched').short, 'EN');
});

test('quelleDisplay: a raw id from the news API prints its mark alone', () => {
  assert.deepEqual(quelleDisplay('bundle_app', 'ai_fetched'), { key: 'newsdata', name: '', short: 'NB', token: '--quelle-newsdata' });
  assert.deepEqual(quelleDisplay('queer_de', 'ai_fetched'), { key: 'newsdata', name: '', short: 'QD', token: '--quelle-newsdata' });
  assert.equal(quelleDisplay('lomazoma', 'ai_fetched').short, 'LO');
  assert.equal(quelleDisplay('lomazoma', 'ai_fetched').name, '');
  assert.equal(quelleDisplay('Entwicklungsstadt', 'ai_fetched').name, 'Entwicklungsstadt');
});

test('quelleDisplay: without a source name the neutral label stays', () => {
  assert.deepEqual(quelleDisplay('', 'ai_fetched'), { key: 'newsdata', name: 'NewsData', short: 'ND·', token: '--quelle-newsdata' });
  assert.equal(quelleDisplay(null, null).name, 'NewsData');
  assert.equal(quelleDisplay('   ', 'ai_fetched').name, 'NewsData');
});

test('quelleDisplay: a source id that is also an Object property name gets a plain mark, never a function', () => {
  for (const id of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
    const d = quelleDisplay(id, 'ai_fetched');
    assert.equal(typeof d.short, 'string', id);
    assert.equal(d.short.length, 2, id);
  }
});
