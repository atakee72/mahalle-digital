import type { APIRoute } from 'astro';
import { requireMemberSession } from '../../../lib/auth';
import { connectDB } from '../../../lib/mongodb';
import { findBlogCommentParent } from '../../../lib/blog/blogCommentParent';
import { buildBlogLikePipeline, isOwnArticle, parseBlogLikeBody } from '../../../lib/blog/blogLike';
import { notifyBlogLike } from '../../../lib/likeNotify';

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

/**
 * POST { slug, action: 'like' | 'unlike' } — „Gern gelesen" under a blog article.
 * Members only (session, then live ban check). Answers the caller's own state and
 * nothing else: no count, no list (rules in src/lib/blog/blogLike.ts).
 */
export const POST: APIRoute = async ({ request }) => {
  const gate = await requireMemberSession(request);
  if (!gate.ok) return gate.response;
  const { userId } = gate;

  let body: unknown;
  try { body = await request.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }
  const input = parseBlogLikeBody(body);
  if (!input) return json({ error: 'Invalid request' }, 400);

  // The slug must be a published post (same draft gate as the article page) — also for an unlike,
  // so no row can ever be created or probed for a made-up slug.
  const db = await connectDB();
  const post = await findBlogCommentParent(db, input.slug);
  if (!post) return json({ error: 'Post not found' }, 404);
  // The author never marks their own text.
  if (isOwnArticle(userId, post.author ? String(post.author) : null)) return json({ error: 'own_article' }, 400);

  await db.collection<{ _id: string }>('blogLikes').updateOne(
    { _id: post.slug },
    buildBlogLikePipeline(input.action, userId),
    { upsert: input.action === 'like' },
  );
  // Quiet bell line for the author (never throws).
  await notifyBlogLike({ action: input.action, likerId: userId, slug: post.slug });
  return json({ likedByMe: input.action === 'like' });
};
