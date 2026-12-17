import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sentryHookAlerts } from './sentryHook';

test('a new or reopened issue alerts', () => {
  assert.equal(sentryHookAlerts({ action: 'created', data: { issue: {} } }), true);
  assert.equal(sentryHookAlerts({ action: 'unresolved', data: { issue: {} } }), true);
});

test('an issue the admin resolved, archived or assigned stays silent', () => {
  for (const action of ['resolved', 'archived', 'assigned']) {
    assert.equal(sentryHookAlerts({ action, data: { issue: {} } }), false, action);
  }
});

test('alert-rule deliveries alert, a recovered metric alert does not', () => {
  assert.equal(sentryHookAlerts({ action: 'triggered', data: { event: {} } }), true);
  assert.equal(sentryHookAlerts({ action: 'critical', data: { metric_alert: {} } }), true);
  assert.equal(sentryHookAlerts({ action: 'warning', data: { metric_alert: {} } }), true);
  assert.equal(sentryHookAlerts({ action: 'resolved', data: { metric_alert: {} } }), false);
});

test('an unknown or unreadable delivery still alerts', () => {
  assert.equal(sentryHookAlerts({ action: 'something-new' }), true);
  assert.equal(sentryHookAlerts({}), true);
  assert.equal(sentryHookAlerts(null), true);
  assert.equal(sentryHookAlerts('text'), true);
  assert.equal(sentryHookAlerts({ action: 7 }), true);
});
