import { test } from 'node:test';
import assert from 'node:assert/strict';
import { effectiveReviewAction } from './adminAuthorRule';

test('reject on an admin author closes the report only', () => {
  assert.deepEqual(effectiveReviewAction('reject', 'admin'), { action: 'approve', closedOnly: true });
});

test('reject on a user, unknown or missing role stays a reject', () => {
  for (const role of ['user', 'moderator', '', undefined, null]) {
    assert.deepEqual(effectiveReviewAction('reject', role), { action: 'reject', closedOnly: false });
  }
});

test('approve and approve_with_warning are unchanged for every role', () => {
  for (const role of ['admin', 'user', undefined]) {
    assert.deepEqual(effectiveReviewAction('approve', role), { action: 'approve', closedOnly: false });
    assert.deepEqual(effectiveReviewAction('approve_with_warning', role), { action: 'approve_with_warning', closedOnly: false });
  }
});
