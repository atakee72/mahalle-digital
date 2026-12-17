import { test } from 'node:test';
import assert from 'node:assert/strict';
import { effectiveReviewAction } from './adminAuthorRule';

test('reject on an admin author\'s REPORTED content closes the report only', () => {
  assert.deepEqual(effectiveReviewAction('reject', 'admin', 'user_report'), { action: 'approve', closedOnly: true });
});

test('reject on an admin author outside a member report stays a reject (never-published content)', () => {
  for (const source of ['ai_moderation', '', undefined, null]) {
    assert.deepEqual(effectiveReviewAction('reject', 'admin', source), { action: 'reject', closedOnly: false });
  }
});

test('reject on a user, unknown or missing role stays a reject', () => {
  for (const role of ['user', 'moderator', '', undefined, null]) {
    assert.deepEqual(effectiveReviewAction('reject', role, 'user_report'), { action: 'reject', closedOnly: false });
  }
});

test('approve and approve_with_warning are unchanged for every role', () => {
  for (const role of ['admin', 'user', undefined]) {
    assert.deepEqual(effectiveReviewAction('approve', role, 'user_report'), { action: 'approve', closedOnly: false });
    assert.deepEqual(effectiveReviewAction('approve_with_warning', role, 'user_report'), { action: 'approve_with_warning', closedOnly: false });
  }
});
