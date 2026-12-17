// Which Sentry webhook deliveries become a Telegram alert (pure, tested).
// Sentry posts to /api/hooks/sentry for every CHANGE of an issue, not only for a new error:
// `action` is created | resolved | assigned | archived | unresolved on an issue delivery,
// `triggered` on an alert rule, critical | warning | resolved on a metric alert
// (docs.sentry.io → integration platform → webhooks). Until 2026-12-17 the route forwarded all
// of them, so resolving an issue in Sentry rang the admin a second time with the old error.
// Deny-list on purpose: an action we do not know still alerts.
const QUIET_ACTIONS: ReadonlySet<string> = new Set(['resolved', 'archived', 'assigned']);

export function sentryHookAlerts(body: unknown): boolean {
  const action = (body as { action?: unknown } | null)?.action;
  return !(typeof action === 'string' && QUIET_ACTIONS.has(action));
}
