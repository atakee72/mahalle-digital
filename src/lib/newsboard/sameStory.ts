// The same story from two sources, or twice from one paper under a changed headline
// (2026-12-11). Pure, tested. Used by fetch-daily.ts so the board prints a story once.
//
// Rule, measured on the 1,091 articles of 45 days (read-only, scratchpad/dup-audit.mjs):
// same title once punctuation, quotes and case are gone — or the same OPENING quoted name
// of three or more words (an event's name) — or at least 60 % of the longer
// words shared (Jaccard over words of 4+ letters, both titles with 4+ such words).
// Found 18 pairs, all 18 the same story, no wrong match. The owner's first idea, the AI,
// was not used: the scoring runs in groups of 25 and never sees what is already saved.
// Known risk: a series with near-identical titles („Wochenmarkt … im Dezember" /
// „… im Januar") is skipped inside the comparison window (7 days in the route).

const MIN_WORDS = 4;
const SHARE = 0.6;

function norm(title: string): string {
  return String(title ?? '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** The quoted name a title OPENS with („Einmal X-mas und zurück"), cleaned — only when it has 3+ words. */
function openingQuote(title: string): string | null {
  const m = String(title ?? '').match(/^\s*[„“"”«»‚‘']([^„“"”«»]{6,}?)[“”"«»‘']/);
  if (!m) return null;
  const q = norm(m[1]);
  return q.split(' ').length >= 3 ? q : null;
}

interface Key { norm: string; words: Set<string>; quote: string | null }
function keyOf(title: string): Key {
  const n = norm(title);
  return { norm: n, words: new Set(n.split(' ').filter((w) => w.length > 3)), quote: openingQuote(title) };
}

function sameKey(a: Key, b: Key): boolean {
  if (!a.norm || !b.norm) return false;
  if (a.norm === b.norm) return true;
  if (a.quote && a.quote === b.quote) return true;
  if (a.words.size < MIN_WORDS || b.words.size < MIN_WORDS) return false;
  let shared = 0;
  for (const w of a.words) if (b.words.has(w)) shared++;
  return shared / (a.words.size + b.words.size - shared) >= SHARE;
}

export function isSameStory(a: string, b: string): boolean {
  return sameKey(keyOf(a), keyOf(b));
}

/**
 * Keeps the FIRST item of every story, in the order given, and drops an item that tells a
 * story already in `against` (titles on the board) or already kept.
 */
export function dropSameStories<T>(items: T[], titleOf: (item: T) => string, against: string[] = []): { kept: T[]; dropped: number } {
  const seen: Key[] = against.map(keyOf);
  const kept: T[] = [];
  for (const item of items) {
    const k = keyOf(titleOf(item));
    if (seen.some((s) => sameKey(s, k))) continue;
    seen.push(k);
    kept.push(item);
  }
  return { kept, dropped: items.length - kept.length };
}
