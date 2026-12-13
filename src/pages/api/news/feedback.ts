import type { APIRoute } from 'astro';
import { ObjectId } from 'mongodb';
import { requireMemberSession } from '../../../lib/auth';
import { connectDB } from '../../../lib/mongodb';
import { consumeRateLimit } from '../../../lib/auth/rateLimit';
import { alertNewsFeedback } from '../../../lib/adminAlerts';
import { parseNewsFeedback, NEWS_FEEDBACK_LABEL_DE } from '../../../lib/newsboard/newsFeedback';

// Feedback only: the article is never hidden or changed, no moderation queue,
// no strikes. One entry per member per article; a second send replaces it.

const LIMIT_PER_HOUR = 20;

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
  });

export const POST: APIRoute = async ({ request }) => {
  try {
    const gate = await requireMemberSession(request);
    if (!gate.ok) return gate.response;
    const { session, userId } = gate;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return json({ error: 'invalid' }, 400);
    }
    const parsed = parseNewsFeedback(body);
    if (!parsed.ok) return json({ error: 'invalid' }, 400);

    const cap = await consumeRateLimit(`newsfb:${userId}`, LIMIT_PER_HOUR, 60 * 60 * 1000);
    if (cap.limited) return json({ error: 'throttled' }, 429);

    const db = await connectDB();
    const newsId = new ObjectId(parsed.newsId);
    const article = await db.collection('news').findOne({ _id: newsId });
    if (!article || article.moderationStatus !== 'approved') return json({ error: 'not_found' }, 404);
    if (article.source !== 'ai_fetched') return json({ error: 'not_fetched' }, 400);

    const now = new Date();
    const set: Record<string, unknown> = {
      reason: parsed.reason,
      title: article.title,
      sourceName: article.sourceName,
      updatedAt: now
    };
    const update: Record<string, unknown> = { $set: set, $setOnInsert: { createdAt: now } };
    if (parsed.note !== undefined) set.note = parsed.note;
    else update.$unset = { note: '' };

    const result = await db
      .collection('newsFeedback')
      .updateOne({ newsId, userId }, update, { upsert: true });

    if (result.upsertedId && (session.user as any)?.role !== 'admin') {
      await alertNewsFeedback({
        title: article.title,
        sourceName: article.sourceName,
        reason: NEWS_FEEDBACK_LABEL_DE[parsed.reason],
        note: parsed.note
      });
    }

    return json({ success: true }, 200);
  } catch (error) {
    console.error('news feedback error:', error);
    return json({ error: 'Internal server error' }, 500);
  }
};
