import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseBlogLikeBody, buildBlogLikePipeline, blogLikeView, isOwnArticle } from './blogLike';

test('parseBlogLikeBody accepts a slug and like/unlike', () => {
  assert.deepEqual(parseBlogLikeBody({ slug: '2026/volkshaus', action: 'like' }), { slug: '2026/volkshaus', action: 'like' });
  assert.deepEqual(parseBlogLikeBody({ slug: 'teil-4', action: 'unlike' }), { slug: 'teil-4', action: 'unlike' });
});

test('parseBlogLikeBody refuses anything else', () => {
  for (const bad of [null, 'x', {}, { slug: '', action: 'like' }, { slug: 'a', action: 'love' }, { slug: 5, action: 'like' }, { slug: { $ne: '' }, action: 'like' }, { slug: 'a'.repeat(201), action: 'like' }]) {
    assert.equal(parseBlogLikeBody(bad), null);
  }
});

// The pipeline is run here against a plain object with the three operators it uses,
// so the test pins the BEHAVIOUR (idempotent, count derived from the list), not the shape.
function run(doc: { likedBy?: string[]; likes?: number }, pipeline: any[]): { likedBy: string[]; likes: number } {
  const cur: any = { ...doc };
  const ev = (e: any): any => {
    if (typeof e === 'string' && e.startsWith('$')) return cur[e.slice(1)];
    if (Array.isArray(e)) return e.map(ev);
    if (e && typeof e === 'object') {
      if ('$ifNull' in e) { const [a, b] = e.$ifNull; return ev(a) ?? ev(b); }
      if ('$setUnion' in e) return [...new Set(e.$setUnion.flatMap(ev))];
      if ('$filter' in e) { const ne = e.$filter.cond.$ne[1]; return ev(e.$filter.input).filter((x: string) => x !== ne); }
      if ('$size' in e) return ev(e.$size).length;
    }
    return e;
  };
  for (const stage of pipeline) for (const [k, v] of Object.entries(stage.$set)) cur[k] = ev(v);
  return cur;
}

test('a like adds the member once, the count follows the list', () => {
  let d = run({}, buildBlogLikePipeline('like', 'u1'));
  assert.deepEqual(d, { likedBy: ['u1'], likes: 1 });
  d = run(d, buildBlogLikePipeline('like', 'u1'));
  assert.deepEqual(d, { likedBy: ['u1'], likes: 1 });
  d = run(d, buildBlogLikePipeline('like', 'u2'));
  assert.equal(d.likes, 2);
});

test('an unlike removes only that member, twice is harmless, drift heals', () => {
  let d = run({ likedBy: ['u1', 'u2'], likes: 7 }, buildBlogLikePipeline('unlike', 'u1'));
  assert.deepEqual(d, { likedBy: ['u2'], likes: 1 });
  d = run(d, buildBlogLikePipeline('unlike', 'u1'));
  assert.deepEqual(d, { likedBy: ['u2'], likes: 1 });
});

const doc = { likedBy: ['u1', 'u2'], likes: 2 };
const base = { isAdmin: false, authorId: 'author', demo: false };

test('blogLikeView: a member can mark and sees only their own mark, never the number', () => {
  assert.deepEqual(blogLikeView(doc, { ...base, userId: 'u1' }), { button: 'toggle', likedByMe: true, count: null });
  assert.deepEqual(blogLikeView(doc, { ...base, userId: 'u3' }), { button: 'toggle', likedByMe: false, count: null });
});

test('blogLikeView: the admin can mark another author\'s article and reads the number', () => {
  assert.deepEqual(blogLikeView(doc, { ...base, userId: 'adm', isAdmin: true }), { button: 'toggle', likedByMe: false, count: 2 });
  assert.deepEqual(blogLikeView(null, { ...base, userId: 'adm', isAdmin: true }), { button: 'toggle', likedByMe: false, count: 0 });
});

test('blogLikeView: the author reads the number of their own article and has no button', () => {
  assert.deepEqual(blogLikeView(doc, { ...base, userId: 'author' }), { button: 'none', likedByMe: false, count: 2 });
  assert.deepEqual(blogLikeView(doc, { ...base, userId: 'author', isAdmin: true }), { button: 'none', likedByMe: false, count: 2 });
});

test('blogLikeView: a visitor gets the door to the login, and no data', () => {
  assert.deepEqual(blogLikeView(doc, { ...base, userId: null }), { button: 'login', likedByMe: false, count: null });
});

test('blogLikeView: on the demo the button only plays, for visitor and demo guest alike, and no data', () => {
  assert.deepEqual(blogLikeView(doc, { ...base, userId: null, demo: true }), { button: 'demo', likedByMe: false, count: null });
  assert.deepEqual(blogLikeView(doc, { ...base, userId: 'u1', demo: true }), { button: 'demo', likedByMe: false, count: null });
  assert.deepEqual(blogLikeView(doc, { ...base, userId: 'adm', isAdmin: true, demo: true }), { button: 'demo', likedByMe: false, count: null });
});

test('isOwnArticle: only a known author id that equals the member', () => {
  assert.equal(isOwnArticle('a', 'a'), true);
  assert.equal(isOwnArticle('a', 'b'), false);
  assert.equal(isOwnArticle('a', null), false);
});
