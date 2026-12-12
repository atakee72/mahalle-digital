// The same story from two sources, or twice from one paper under a changed headline
// (2026-12-11). Pure, tested. Used by fetch-daily.ts so the board prints a story once.
//
// Rule, measured on the 1,091 articles of 45 days (read-only, scratchpad/dup-audit.mjs):
// same title once punctuation, quotes and case are gone — or the same OPENING quoted name
// of three or more words (an event's name) — or at least 60 % of the longer
// words shared (Jaccard over words of 4+ letters, both titles with 4+ such words).
// Found 18 pairs, all 18 the same story, no wrong match. The owner's first idea, the AI,
// was not used: the scoring runs in groups of 25 and never sees what is already saved.
// Widened 2026-12-12 after „Drogentaxis" / „Drogen-Taxis" got through in one run: a joined
// word equals its hyphenated or split spelling, a soft hyphen is no word break, and two forms
// of one word („Berlin" / „Berliner": 5+ letters, one the start of the other, at most two
// letters longer) count as shared. Measured the same way on 1,086 articles of 45 days:
// 5 more pairs, all 5 the same story (scratchpad/dup-variants.mts).
// Known risk: a series with near-identical titles („Wochenmarkt … im Dezember" /
// „… im Januar") is skipped inside the comparison window (7 days in the route).

const MIN_WORDS = 4;
const SHARE = 0.6;

function norm(title: string): string {
  return String(title ?? '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/\u00ad/g, '')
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

interface Key { norm: string; tokens: string[]; quote: string | null }
function keyOf(title: string): Key {
  const n = norm(title);
  return { norm: n, tokens: n ? n.split(' ') : [], quote: openingQuote(title) };
}

const MIN_JOINED = 7;
const MIN_FORM = 5;
const FORM_SLACK = 2;

/** „drogen taxis" becomes „drogentaxis" when the other title writes it as one word. */
function joinLike(tokens: string[], other: string[]): string[] {
  const theirs = new Set(other);
  const out: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const joined = i + 1 < tokens.length ? tokens[i] + tokens[i + 1] : '';
    if (joined.length >= MIN_JOINED && theirs.has(joined)) { out.push(joined); i++; } else out.push(tokens[i]);
  }
  return out;
}

/** The same word, or two forms of it („berlin" / „berliner"). */
function sameWord(x: string, y: string): boolean {
  if (x === y) return true;
  if (Math.min(x.length, y.length) < MIN_FORM || Math.abs(x.length - y.length) > FORM_SLACK) return false;
  return x.startsWith(y) || y.startsWith(x);
}

const longWords = (tokens: string[]) => [...new Set(tokens.filter((w) => w.length > 3))];

function sameKey(a: Key, b: Key): boolean {
  if (!a.norm || !b.norm) return false;
  if (a.norm === b.norm) return true;
  if (a.quote && a.quote === b.quote) return true;
  const ta = joinLike(a.tokens, b.tokens);
  const wa = longWords(ta);
  const wb = longWords(joinLike(b.tokens, ta));
  if (wa.length < MIN_WORDS || wb.length < MIN_WORDS) return false;
  const used = new Set<number>();
  let shared = 0;
  for (const w of wa) {
    const j = wb.findIndex((x, i) => !used.has(i) && sameWord(w, x));
    if (j >= 0) { used.add(j); shared++; }
  }
  return shared / (wa.length + wb.length - shared) >= SHARE;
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
