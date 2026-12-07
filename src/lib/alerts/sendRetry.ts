/**
 * One retry for an outgoing alert whose network call failed outright. Pure
 * (no imports), so it is unit-tested; `sendAdminAlert()` uses it for Telegram.
 *
 * Why (2026-12-07, Sentry MAHALLE-PROD-Z): the „new member" ping was lost to
 * one `TypeError: fetch failed` — the connection to Telegram did not come up.
 * A second try half a second later normally gets through.
 *
 * NOT retried: our own 10 s abort. On 2026-11-09 the same issue fired as a
 * timeout and the message HAD arrived; a retry there would send it twice.
 */
export function isNetworkBlip(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return err.name !== 'AbortError' && err.name !== 'TimeoutError';
}

const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 500));

/** `send` must start a FRESH attempt each call (its own timeout and abort signal). */
export async function sendWithOneRetry<T>(send: () => Promise<T>, sleep: () => Promise<void> = pause): Promise<T> {
  try {
    return await send();
  } catch (err) {
    if (!isNetworkBlip(err)) throw err;
    await sleep();
    return await send();
  }
}
