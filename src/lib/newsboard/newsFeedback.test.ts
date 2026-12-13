import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseNewsFeedback,
  NEWS_FEEDBACK_REASONS,
  NEWS_FEEDBACK_NOTE_MAX,
  NEWS_FEEDBACK_LABEL_DE,
} from './newsFeedback';

const ID = 'a'.repeat(24);

test('accepts a valid body without note', () => {
  assert.deepEqual(parseNewsFeedback({ newsId: ID, reason: 'not_kiez' }), { ok: true, newsId: ID, reason: 'not_kiez' });
});

test('trims the note, empty note becomes undefined', () => {
  const a = parseNewsFeedback({ newsId: ID, reason: 'same_story', note: '  hi  ' });
  assert.ok(a.ok && a.note === 'hi');
  const b = parseNewsFeedback({ newsId: ID, reason: 'same_story', note: '   ' });
  assert.ok(b.ok && b.note === undefined);
});

test('note at max ok, over max invalid, non-string invalid', () => {
  assert.ok(parseNewsFeedback({ newsId: ID, reason: 'bad_summary', note: 'x'.repeat(NEWS_FEEDBACK_NOTE_MAX) }).ok);
  assert.deepEqual(parseNewsFeedback({ newsId: ID, reason: 'bad_summary', note: 'x'.repeat(NEWS_FEEDBACK_NOTE_MAX + 1) }), { ok: false, error: 'invalid' });
  assert.equal(parseNewsFeedback({ newsId: ID, reason: 'bad_summary', note: 5 }).ok, false);
});

test('rejects bad id, bad reason, non-objects', () => {
  assert.equal(parseNewsFeedback({ newsId: 'abc', reason: 'not_kiez' }).ok, false);
  assert.equal(parseNewsFeedback({ newsId: 'g'.repeat(24), reason: 'not_kiez' }).ok, false);
  assert.equal(parseNewsFeedback({ newsId: ID, reason: 'spam' }).ok, false);
  assert.equal(parseNewsFeedback(null).ok, false);
  assert.equal(parseNewsFeedback('x').ok, false);
});

test('every reason has a German label', () => {
  for (const r of NEWS_FEEDBACK_REASONS) assert.ok(NEWS_FEEDBACK_LABEL_DE[r]);
  assert.equal(NEWS_FEEDBACK_LABEL_DE.not_kiez, 'Nicht aus dem Kiez');
});
