import { test } from 'node:test';
import assert from 'node:assert/strict';
import { effectiveReviewAction } from './adminAuthorRule';

test('reject on an admin author is quiet and stays a reject', () => {
  assert.deepEqual(effectiveReviewAction('reject', 'admin'), { action: 'reject', quiet: true });
});

test('reject on a user, unknown or missing role is not quiet', () => {
  for (const role of ['user', 'moderator', '', undefined, null]) {
    assert.deepEqual(effectiveReviewAction('reject', role), { action: 'reject', quiet: false });
  }
});

test('approve and approve_with_warning are unchanged and never quiet', () => {
  for (const role of ['admin', 'user', undefined]) {
    assert.deepEqual(effectiveReviewAction('approve', role), { action: 'approve', quiet: false });
    assert.deepEqual(effectiveReviewAction('approve_with_warning', role), { action: 'approve_with_warning', quiet: false });
  }
});
