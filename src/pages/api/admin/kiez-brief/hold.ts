import type { APIRoute } from 'astro';
import { requireAdminSession } from '../../../../lib/auth';
import { connectDB } from '../../../../lib/mongodb';
import { isDemoDeployment } from '../../../../lib/demo/demoMode';
import { alertKiezBrief } from '../../../../lib/adminAlerts';
import { applyHoldAction } from '../../../../lib/newsletter/kiezBriefStore';

// Hold or lift THIS week's Kiez-Brief (admin only). A hold is a claimed issue row (`skipped: 'held'`):
// the Sunday send, the test copy and the Monday fallback all stay silent for a claimed week.
// POST on purpose — the Telegram link only OPENS the page (/admin/kiez-brief); a GET that changes
// state could be triggered by a mail client or a link scanner.
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export const POST: APIRoute = async ({ request }) => {
  const gate = await requireAdminSession(request);
  if (!gate.ok) return gate.response;
  if (isDemoDeployment()) return json({ error: 'demo' }, 403);

  let action: unknown;
  try {
    action = (await request.json())?.action;
  } catch {
    return json({ error: 'bad_request' }, 400);
  }
  if (action !== 'hold' && action !== 'lift') return json({ error: 'bad_request' }, 400);

  const result = await applyHoldAction(await connectDB(), action, Date.now());
  if (!result.ok) return json({ error: result.error }, 409);
  // The receipt that the press took — only when it changed something (a second press stays silent).
  if (result.changed) await alertKiezBrief({ week: result.week, outcome: action === 'hold' ? 'held' : 'lifted' });
  return json({ week: result.week, state: result.state, changed: result.changed });
};
