// „Gern gelesen" under a blog article (2026-12-11). Pure rules, no imports — tested.
//
// An article is an MDX file, not a Mongo document, so its marks live in their own
// collection: `blogLikes` = { _id: <post slug>, likedBy: [userId], likes }.
// Owner's rules: NO number is shown to members or visitors (with ~90 members a
// visible count would read 0 or 1); a member sees only their own mark; the count
// goes to the article's AUTHOR and to an admin session. The author gets a bell line
// (likeNotify.ts → notifyBlogLike) and no button on their own text. The list of who
// marked never reaches a browser.

export type BlogLikeAction = 'like' | 'unlike';

export function parseBlogLikeBody(body: unknown): { slug: string; action: BlogLikeAction } | null {
  if (!body || typeof body !== 'object') return null;
  const { slug, action } = body as { slug?: unknown; action?: unknown };
  if (typeof slug !== 'string' || slug.length === 0 || slug.length > 200) return null;
  if (action !== 'like' && action !== 'unlike') return null;
  return { slug, action };
}

/** Same idea as the forum's like pipeline: idempotent, and `likes` is always derived from the list. */
export function buildBlogLikePipeline(action: BlogLikeAction, userId: string): Record<string, unknown>[] {
  const list = { $ifNull: ['$likedBy', []] };
  const next = action === 'like'
    ? { $setUnion: [list, [userId]] }
    : { $filter: { input: list, cond: { $ne: ['$$this', userId] } } };
  return [
    { $set: { likedBy: next } },
    { $set: { likes: { $size: { $ifNull: ['$likedBy', []] } } } },
  ];
}

export interface BlogLikeView {
  /**
   * toggle = a member marks and unmarks; login = a visitor's button leads to the login page;
   * demo = the button only plays (the demo is read-only, nothing is saved);
   * none = the article's own author: no button, only the number.
   */
  button: 'toggle' | 'login' | 'demo' | 'none';
  likedByMe: boolean;
  /** The number of marks — for the article's author and for an admin session only, else null. */
  count: number | null;
}

/** The author never marks their own text (the route refuses it too). */
export function isOwnArticle(userId: string, authorId: string | null | undefined): boolean {
  return !!authorId && authorId === userId;
}

export function blogLikeView(
  doc: { likedBy?: unknown[]; likes?: number } | null | undefined,
  viewer: { userId: string | null; isAdmin: boolean; authorId: string | null; demo: boolean },
): BlogLikeView {
  if (viewer.demo) return { button: 'demo', likedByMe: false, count: null };
  if (!viewer.userId) return { button: 'login', likedByMe: false, count: null };
  const list = Array.isArray(doc?.likedBy) ? doc!.likedBy!.map(String) : [];
  if (isOwnArticle(viewer.userId, viewer.authorId)) return { button: 'none', likedByMe: false, count: list.length };
  return {
    button: 'toggle',
    likedByMe: list.includes(viewer.userId),
    count: viewer.isAdmin ? list.length : null,
  };
}
