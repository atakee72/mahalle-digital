import type { APIRoute } from 'astro';
import { requireAdminSession } from '../../../lib/auth';
import { isDemoDeployment } from '../../../lib/demo/demoMode';
import { snowState, switchFor, SNOW_ON_DAYS } from '../../../lib/seasonal/snow';
import { writeSnowSwitch } from '../../../lib/seasonal/snowSwitch';

// The snow switch of /admin/schnee (admin only): on for 3, 7 or 14 days, off, or back to the
// calendar. Rules: src/lib/seasonal/snow.ts. POST only — a link must never change it.
// No Telegram line: the admin's own actions never alert.
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export const POST: APIRoute = async ({ request }) => {
  const gate = await requireAdminSession(request);
  if (!gate.ok) return gate.response;
  if (isDemoDeployment()) return json({ error: 'demo' }, 403);

  let body: { action?: unknown; days?: unknown } | null;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'bad_request' }, 400);
  }
  const action = body?.action;
  if (action !== 'on' && action !== 'off' && action !== 'calendar') return json({ error: 'bad_request' }, 400);
  let days: number | undefined;
  if (action === 'on') {
    if (typeof body?.days !== 'number' || !(SNOW_ON_DAYS as readonly number[]).includes(body.days)) {
      return json({ error: 'bad_request' }, 400);
    }
    days = body.days;
  }

  const now = new Date();
  const value = switchFor(action, now, days);
  await writeSnowSwitch(value, gate.userId);
  return json({ state: snowState(now, value) });
};
