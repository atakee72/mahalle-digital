import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, isSnowWindow, parseSnowSwitch, snowAudience, snowState, switchFor } from './snow';

const at = (iso: string) => new Date(iso);

test('calendar window: 1 to 31 January 2027, Berlin days, both included', () => {
  assert.equal(isSnowWindow('2026-12-31'), false);
  assert.equal(isSnowWindow('2027-01-01'), true);
  assert.equal(isSnowWindow('2027-01-31'), true);
  assert.equal(isSnowWindow('2027-02-01'), false);
  // 31 January 23:30 in Berlin is still in; 1 February 00:30 in Berlin is out
  assert.equal(snowState(at('2027-01-31T22:30:00Z'), null).on, true);
  assert.equal(snowState(at('2027-01-31T23:30:00Z'), null).on, false);
  assert.equal(snowState(at('2028-01-10T12:00:00Z'), null).on, false);
});

test('without a switch the calendar decides', () => {
  assert.deepEqual(snowState(at('2027-01-10T12:00:00Z'), null), { on: true, by: 'calendar', untilDay: '2027-01-31' });
  assert.deepEqual(snowState(at('2027-03-10T12:00:00Z'), null), { on: false, by: 'calendar' });
});

test('the switch wins over the calendar in both directions', () => {
  // off inside the window
  assert.deepEqual(snowState(at('2027-01-10T12:00:00Z'), { mode: 'off', untilDay: '2027-01-31' }), {
    on: false, by: 'switch', untilDay: '2027-01-31',
  });
  // on outside the window
  assert.deepEqual(snowState(at('2027-02-20T12:00:00Z'), { mode: 'on', untilDay: '2027-02-27' }), {
    on: true, by: 'switch', untilDay: '2027-02-27',
  });
});

test('a switched-on snow ends by itself: after its last day the calendar decides again', () => {
  const sw = { mode: 'on' as const, untilDay: '2027-02-27' };
  assert.equal(snowState(at('2027-02-27T22:30:00Z'), sw).on, true); // 23:30 Berlin, last day
  assert.deepEqual(snowState(at('2027-02-27T23:30:00Z'), sw), { on: false, by: 'calendar' });
  // a run-out switch inside the window hands back to the window
  assert.deepEqual(snowState(at('2027-01-20T12:00:00Z'), { mode: 'on', untilDay: '2027-01-15' }), {
    on: true, by: 'calendar', untilDay: '2027-01-31',
  });
  // an old „off" does not reach into a later time
  assert.equal(snowState(at('2027-02-05T12:00:00Z'), { mode: 'off', untilDay: '2027-01-31' }).by, 'calendar');
});

test('what a press stores', () => {
  const feb = at('2027-02-20T12:00:00Z');
  assert.deepEqual(switchFor('on', feb, 3), { mode: 'on', untilDay: '2027-02-23' });
  assert.deepEqual(switchFor('on', feb, 14), { mode: 'on', untilDay: '2027-03-06' });
  assert.deepEqual(switchFor('on', feb), { mode: 'on', untilDay: '2027-02-27' });
  // a number the page does not offer falls back to 7 days — never an endless snow
  assert.deepEqual(switchFor('on', feb, 9999), { mode: 'on', untilDay: '2027-02-27' });
  // off outside the window: nothing to hold back
  assert.equal(switchFor('off', feb), null);
  // off inside the window: through its last day
  assert.deepEqual(switchFor('off', at('2027-01-10T12:00:00Z')), { mode: 'off', untilDay: '2027-01-31' });
  assert.equal(switchFor('calendar', feb), null);
  // the Berlin day counts: 23:30 UTC on the 20th is the 21st in Berlin
  assert.deepEqual(switchFor('on', at('2027-02-20T23:30:00Z'), 3), { mode: 'on', untilDay: '2027-02-24' });
});

test('addDays crosses months and years', () => {
  assert.equal(addDays('2027-01-30', 3), '2027-02-02');
  assert.equal(addDays('2027-12-30', 7), '2028-01-06');
});

test('only a well-formed stored switch counts', () => {
  assert.deepEqual(parseSnowSwitch({ _id: 'snow', mode: 'on', untilDay: '2027-02-27', setAt: new Date() }), {
    mode: 'on', untilDay: '2027-02-27',
  });
  assert.equal(parseSnowSwitch(null), null);
  assert.equal(parseSnowSwitch({ mode: 'auto', untilDay: '2027-02-27' }), null);
  assert.equal(parseSnowSwitch({ mode: 'on' }), null);
  assert.equal(parseSnowSwitch({ mode: 'on', untilDay: 'forever' }), null);
});

test('audience: a signed-in member, never the demo, never the print page', () => {
  const member = { signedIn: true, demo: false, pathname: '/forum' };
  assert.equal(snowAudience(member), true);
  assert.equal(snowAudience({ ...member, signedIn: false }), false);
  assert.equal(snowAudience({ ...member, demo: true }), false);
  assert.equal(snowAudience({ ...member, pathname: '/schillerkiez/druck/' }), false);
});
