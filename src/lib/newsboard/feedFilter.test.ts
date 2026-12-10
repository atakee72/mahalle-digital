import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feedCategories, keepFeedItem, NEUKOELLN_MENTION } from './feedFilter';

const now = new Date('2026-12-07T20:00:00Z');
const daysAgo = (n: number) => new Date(now.getTime() - n * 864e5).toUTCString();

test('feedCategories reads every category, CDATA or plain, entities decoded by the caller later', () => {
  const xml = `<title>x</title>
    <category><![CDATA[News]]></category>
    <category><![CDATA[Berlin]]></category>
    <category>neukölln radwege</category>`;
  assert.deepEqual(feedCategories(xml), ['News', 'Berlin', 'neukölln radwege']);
  assert.deepEqual(feedCategories('<title>x</title>'), []);
});

test('no rule: every item is kept', () => {
  assert.equal(keepFeedItem({ title: 'a', categories: [], pubDate: daysAgo(900) }, undefined, now), true);
});

test('maxAgeDays drops an old item and keeps a fresh one', () => {
  const rule = { maxAgeDays: 14 };
  assert.equal(keepFeedItem({ title: 'a', categories: [], pubDate: daysAgo(3) }, rule, now), true);
  assert.equal(keepFeedItem({ title: 'a', categories: [], pubDate: daysAgo(15) }, rule, now), false);
});

test('maxAgeDays keeps an item whose date is missing or unreadable', () => {
  const rule = { maxAgeDays: 14 };
  assert.equal(keepFeedItem({ title: 'a', categories: [], pubDate: '' }, rule, now), true);
  assert.equal(keepFeedItem({ title: 'a', categories: [], pubDate: 'gestern' }, rule, now), true);
});

test('mustMention looks at the title and at the categories', () => {
  const rule = { mustMention: NEUKOELLN_MENTION };
  assert.equal(keepFeedItem({ title: 'Neukölln: Schillerpromenade wird umgestaltet', categories: ['News'], pubDate: '' }, rule, now), true);
  assert.equal(keepFeedItem({ title: 'Neue Radwege geplant', categories: ['Berlin', 'neukoelln radwege'], pubDate: '' }, rule, now), true);
  assert.equal(keepFeedItem({ title: 'Leipziger Hauptbahnhof', categories: ['Leipzig', 'Berlin'], pubDate: '' }, rule, now), false);
});

test('the Neukölln pattern knows the Kiez names and both spellings', () => {
  for (const s of ['Neukölln', 'NEUKOELLN', 'Schillerkiez', 'Herrfurthplatz', 'Tempelhofer Feld', 'Hermannstraße', 'Hermannstrasse', 'Hermannplatz'])
    assert.equal(NEUKOELLN_MENTION.test(s), true, s);
  for (const s of ['Berlin-Mitte', 'Köln', 'Tempelhof-Schöneberg'])
    assert.equal(NEUKOELLN_MENTION.test(s), false, s);
});

test('both conditions must hold together', () => {
  const rule = { maxAgeDays: 14, mustMention: NEUKOELLN_MENTION };
  assert.equal(keepFeedItem({ title: 'Neukölln baut', categories: [], pubDate: daysAgo(30) }, rule, now), false);
  assert.equal(keepFeedItem({ title: 'Neukölln baut', categories: [], pubDate: daysAgo(1) }, rule, now), true);
});

test('linkMustMatch drops the archive pages of the Bezirksamt press feed', () => {
  const rule = { linkMustMatch: /\.php$/ };
  const base = { title: 'Pressemitteilungen', categories: [], pubDate: '' };
  assert.equal(keepFeedItem({ ...base, link: 'https://www.berlin.de/ba-neukoelln/aktuelles/pressemitteilungen/2026/' }, rule, now), false);
  assert.equal(keepFeedItem({ ...base, link: 'https://www.berlin.de/ba-neukoelln/aktuelles/pressemitteilungen/2026/pressemitteilung.1749443.php' }, rule, now), true);
  assert.equal(keepFeedItem({ ...base }, rule, now), false);
});
