// Run: npx tsx --test src/lib/moderation/queueRowContent.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rowImageUrls, listingRowBody, eventRowInfo, LISTING_PLAIN_DIFFERS } from './queueRowContent';

test('rowImageUrls: objects and strings become urls, empty entries and non-lists are dropped', () => {
  assert.deepEqual(rowImageUrls([{ url: 'a' }, 'b', { url: '' }, {}, ' ']), ['a', 'b']);
  assert.deepEqual(rowImageUrls(undefined), []);
});

test('listingRowBody: equal texts once, the published description first', () => {
  assert.equal(listingRowBody('same', ' same '), 'same');
  assert.equal(listingRowBody('rendered', ''), 'rendered');
});

test('listingRowBody: a differing card text is shown too, marked', () => {
  assert.equal(listingRowBody('bad text', 'harmless text'), `bad text\n\n${LISTING_PLAIN_DIFFERS} harmless text`);
});

test('listingRowBody: a missing or non-string description falls back to the plain text', () => {
  assert.equal(listingRowBody(undefined, 'plain'), 'plain');
  assert.equal(listingRowBody({ type: 'doc' }, 'plain'), 'plain');
});

test('eventRowInfo: place and time are kept, empty and invalid values left out', () => {
  const info = eventRowInfo({ location: ' Herrfurthplatz ', startDate: '2026-12-24T17:00:00Z', endDate: 'nonsense', allDay: false });
  assert.deepEqual(info, { location: 'Herrfurthplatz', startDate: new Date('2026-12-24T17:00:00Z') });
  assert.deepEqual(eventRowInfo({ location: null, allDay: true }), { allDay: true });
});
