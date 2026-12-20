import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resubmitOutcome, postChanged, eventChanged, listingChanged, sameImages, sameDate } from './resubmitRule';

const base = { hasWarningLabel: false, isAdmin: false, changed: true };

test('approved item keeps the normal path', () => {
  assert.equal(resubmitOutcome({ ...base, moderationStatus: 'approved' }), 'normal');
  assert.equal(resubmitOutcome({ ...base, moderationStatus: 'approved', isAdmin: true }), 'normal');
});

test('pending and missing status stay blocked, for an admin too', () => {
  for (const s of ['pending', undefined, null, '']) {
    assert.equal(resubmitOutcome({ ...base, moderationStatus: s }), 'blocked');
    assert.equal(resubmitOutcome({ ...base, moderationStatus: s, isAdmin: true }), 'blocked');
  }
});

test('a warning label blocks, rejected or approved', () => {
  assert.equal(resubmitOutcome({ ...base, moderationStatus: 'approved', hasWarningLabel: true }), 'blocked');
  assert.equal(resubmitOutcome({ ...base, moderationStatus: 'rejected', hasWarningLabel: true }), 'blocked');
});

test('rejected: member resubmits only when something changed, admin always republishes', () => {
  assert.equal(resubmitOutcome({ ...base, moderationStatus: 'rejected' }), 'resubmit');
  assert.equal(resubmitOutcome({ ...base, moderationStatus: 'rejected', changed: false }), 'unchanged');
  assert.equal(resubmitOutcome({ ...base, moderationStatus: 'rejected', isAdmin: true }), 'republish');
  assert.equal(resubmitOutcome({ ...base, moderationStatus: 'rejected', isAdmin: true, changed: false }), 'republish');
});

test('postChanged: equal content is unchanged, whitespace at the ends is ignored', () => {
  const a = { title: 'Hallo', body: 'Text', tags: ['a', 'b'], images: [{ url: 'u1', publicId: 'p1' }] };
  assert.equal(postChanged(a, { ...a, title: ' Hallo ', images: [{ url: 'u1', publicId: 'other' }] }), false);
});

test('postChanged: title, body, tag order and image order count', () => {
  const a = { title: 'Hallo', body: 'Text', tags: ['a', 'b'], images: [{ url: 'u1' }, { url: 'u2' }] };
  assert.equal(postChanged(a, { ...a, title: 'Hallo!' }), true);
  assert.equal(postChanged(a, { ...a, body: 'Text.' }), true);
  assert.equal(postChanged(a, { ...a, tags: ['b', 'a'] }), true);
  assert.equal(postChanged(a, { ...a, images: [{ url: 'u2' }, { url: 'u1' }] }), true);
  assert.equal(postChanged(a, { ...a, images: [] }), true);
});

test('postChanged: missing fields equal empty ones', () => {
  assert.equal(postChanged({ title: 'x', body: undefined, tags: undefined, images: undefined }, { title: 'x', body: '', tags: [], images: [] }), false);
});

test('eventChanged: location and dates count, equal Date vs ISO string does not', () => {
  const a = { title: 't', body: 'b', tags: [], location: 'Hof', startDate: new Date('2026-12-20T10:00:00Z'), endDate: new Date('2026-12-20T12:00:00Z') };
  assert.equal(eventChanged(a, { ...a, startDate: '2026-12-20T10:00:00.000Z' }), false);
  assert.equal(eventChanged(a, { ...a, location: 'Park' }), true);
  assert.equal(eventChanged(a, { ...a, endDate: '2026-12-20T13:00:00.000Z' }), true);
});

test('eventChanged: category, second category, capacity, visibility and all-day count', () => {
  const a = { title: 't', body: 'b', tags: [], location: 'Hof', startDate: '2026-12-20T10:00:00.000Z', endDate: '2026-12-20T12:00:00.000Z', category: 'kiez', category2: undefined, capacity: undefined, visibility: 'public', allDay: false };
  assert.equal(eventChanged(a, { ...a }), false);
  assert.equal(eventChanged(a, { ...a, category: 'sport' }), true);
  assert.equal(eventChanged(a, { ...a, category2: 'sport' }), true);
  assert.equal(eventChanged(a, { ...a, capacity: 10 }), true);
  assert.equal(eventChanged(a, { ...a, visibility: 'private' }), true);
  assert.equal(eventChanged(a, { ...a, allDay: true }), true);
  assert.equal(eventChanged(a, { ...a, allDay: undefined }), false);
});

test('listingChanged', () => {
  const a = { title: 'Fahrrad', description: '<p>x</p>', descriptionPlainText: 'x', price: 10, images: ['u1'] };
  assert.equal(listingChanged(a, { ...a }), false);
  assert.equal(listingChanged(a, { ...a, price: 12 }), true);
  assert.equal(listingChanged(a, { ...a, images: ['u1', 'u2'] }), true);
  assert.equal(listingChanged(a, { ...a, priceUnit: 'stunde' }), true);
});

test('helpers: images accept strings and objects, null dates are equal', () => {
  assert.equal(sameImages(['u1'], [{ url: 'u1' }]), true);
  assert.equal(sameDate(null, undefined), true);
});
