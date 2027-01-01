import { test } from 'node:test';
import assert from 'node:assert/strict';
import { berlinDay, isNewYearWindow, showNewYearConfetti, snowPausedOn } from './newYear';

const member = { signedIn: true, demo: false, pathname: '/forum' };

test('the Berlin day, not the UTC day, decides', () => {
  // 2027-01-06 23:30 in Berlin = 22:30 UTC
  assert.equal(berlinDay(new Date('2027-01-06T22:30:00Z')), '2027-01-06');
  // 2027-01-07 00:30 in Berlin = 2027-01-06 23:30 UTC
  assert.equal(berlinDay(new Date('2027-01-06T23:30:00Z')), '2027-01-07');
});

test('window: 1 to 6 January 2027, both days included', () => {
  assert.equal(isNewYearWindow(new Date('2026-12-31T22:59:00Z')), false);
  assert.equal(isNewYearWindow(new Date('2026-12-31T23:00:00Z')), true);
  assert.equal(isNewYearWindow(new Date('2027-01-06T22:59:00Z')), true);
  assert.equal(isNewYearWindow(new Date('2027-01-06T23:00:00Z')), false);
  assert.equal(isNewYearWindow(new Date('2028-01-01T12:00:00Z')), false);
});

test('only a signed-in member, never the demo, never the print page', () => {
  const now = new Date('2027-01-02T12:00:00Z');
  assert.equal(showNewYearConfetti({ now, ...member }), true);
  assert.equal(showNewYearConfetti({ now, ...member, signedIn: false }), false);
  assert.equal(showNewYearConfetti({ now, ...member, demo: true }), false);
  assert.equal(showNewYearConfetti({ now, ...member, pathname: '/schillerkiez/druck' }), false);
  assert.equal(showNewYearConfetti({ now, ...member, pathname: '/schillerkiez/druck/' }), false);
  assert.equal(showNewYearConfetti({ now, ...member, pathname: '/schillerkiez' }), true);
});

test('the snow pauses on the pages where a member writes', () => {
  for (const p of ['/topics/create', '/events/create', '/events/edit/abc', '/events/clip', '/event-clipper', '/marketplace/create/', '/marketplace/edit/abc', '/newsboard/submit']) {
    assert.equal(snowPausedOn(p), true, p);
  }
  for (const p of ['/forum', '/topics/abc', '/calendar', '/marketplace', '/marketplace/abc', '/newsboard', '/blog/creative-post', '/profile', '/entwuerfe']) {
    assert.equal(snowPausedOn(p), false, p);
  }
});
