import type { APIRoute } from 'astro';
import { ObjectId } from 'mongodb';
import { connectDB } from '../../../../lib/mongodb';
import { requireAdminSession } from '../../../../lib/auth';
import { MAX_PINS, sameIdSet } from '../../../../lib/announcements/pinRules';

// POST /api/admin/announcements/order — body `{ ids: string[] }`: the
// currently pinned official announcements, top first. Stores the place as
// `pinOrder` and touches nothing else: no pin end date, no edit counter,
// no notification. The list must name exactly the pins that are live now,
// otherwise 409 (the page reloads its list and the admin tries again).

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export const POST: APIRoute = async ({ request }) => {
  const guard = await requireAdminSession(request);
  if (!guard.ok) return guard.response;

  let ids: unknown;
  try {
    ids = (await request.json())?.ids;
  } catch {
    return json({ error: 'Invalid body' }, 400);
  }
  if (
    !Array.isArray(ids) ||
    ids.length === 0 ||
    ids.length > MAX_PINS ||
    !ids.every((id) => typeof id === 'string' && ObjectId.isValid(id))
  ) {
    return json({ error: 'Invalid ids' }, 400);
  }
  const wanted = ids as string[];

  try {
    const db = await connectDB();
    const collection = db.collection('announcements');
    const live = await collection
      .find({ isOfficial: true, pinnedUntil: { $gt: new Date() } }, { projection: { _id: 1 } })
      .toArray();
    if (!sameIdSet(wanted, live.map((d) => String(d._id)))) {
      return json({ error: 'pins_changed' }, 409);
    }
    await collection.bulkWrite(
      wanted.map((id, i) => ({
        updateOne: { filter: { _id: new ObjectId(id) }, update: { $set: { pinOrder: i } } },
      })),
    );
    return json({ ok: true }, 200);
  } catch (error) {
    console.error('Admin announcement order error:', error);
    return json({ error: 'Internal server error' }, 500);
  }
};
