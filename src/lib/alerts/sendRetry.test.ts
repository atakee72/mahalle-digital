import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isNetworkBlip, sendWithOneRetry } from './sendRetry';

const noSleep = async () => {};
const named = (name: string, message = 'x') => Object.assign(new Error(message), { name });

test('a plain network failure is a blip', () => {
  assert.equal(isNetworkBlip(new TypeError('fetch failed')), true);
});

test('our own 10 s abort is not a blip (the message may have arrived)', () => {
  assert.equal(isNetworkBlip(named('AbortError')), false);
  assert.equal(isNetworkBlip(named('TimeoutError')), false);
});

test('things that are not errors are not blips', () => {
  assert.equal(isNetworkBlip('fetch failed'), false);
  assert.equal(isNetworkBlip(null), false);
});

test('success on the first try: one attempt', async () => {
  let n = 0;
  const out = await sendWithOneRetry(async () => { n++; return 'ok'; }, noSleep);
  assert.equal(out, 'ok');
  assert.equal(n, 1);
});

test('a blip, then success: two attempts, with a pause between', async () => {
  let n = 0;
  let slept = 0;
  const out = await sendWithOneRetry(
    async () => { if (++n === 1) throw new TypeError('fetch failed'); return 'ok'; },
    async () => { slept++; },
  );
  assert.equal(out, 'ok');
  assert.equal(n, 2);
  assert.equal(slept, 1);
});

test('two blips: gives up with the second error after exactly two attempts', async () => {
  let n = 0;
  await assert.rejects(
    sendWithOneRetry(async () => { n++; throw new TypeError('fetch failed ' + n); }, noSleep),
    /fetch failed 2/,
  );
  assert.equal(n, 2);
});

test('an abort is never retried', async () => {
  let n = 0;
  await assert.rejects(sendWithOneRetry(async () => { n++; throw named('AbortError'); }, noSleep));
  assert.equal(n, 1);
});
