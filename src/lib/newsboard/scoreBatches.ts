// Group scoring for the daily news fetch (2026-12-10). Pure — the GPT call is
// handed in — so it is unit-tested; `scoreArticlesWithGPT()` in fetch-daily.ts
// uses it.
//
// Why: all new articles of a run (about 150) went to GPT in ONE request, and
// GPT answered for about a dozen of them. An article without an answer counted
// as 50, below the threshold, and was dropped without any error. Measured on
// the batch of 2026-12-10: 12 of 149 answered in one request, 144 of 144 in
// groups of 25. Whole feeds at the end of the list never got a score.

import { isKiezSource } from './newsTaxonomy';

/**
 * The score an article needs to be saved (owner, 2026-12-11: „ok, do both"). Kiez sources
 * (`isKiezSource`: the Kiez blogs, Bezirksamt Neukölln) pass at 70 as before; every other
 * source needs 80. GPT gives almost only 70, 80, 85 or 90, so 80 removes exactly the 70s —
 * measured on the week before: 11 of 162 general articles, all off-topic (a weather report,
 * Russia, Kyritz, Königs Wusterhausen). 85 would have removed 85 of them: do not raise it
 * without measuring again (`scratchpad/local-options.mts`).
 */
export const KIEZ_PASS_MARK = 70;
export const GENERAL_PASS_MARK = 80;
export function passMarkFor(sourceName?: string | null): number {
  return isKiezSource(sourceName) ? KIEZ_PASS_MARK : GENERAL_PASS_MARK;
}

/**
 * The order in which articles take the places of a run (owner, 2026-12-11): Kiez sources
 * first, then by score. The scores are coarse — many articles share 80, 85 or 90 — so
 * without this a smaller cap could cut a Kiez article in a tie; with it the cap only ever
 * cuts general articles.
 */
export function kiezFirstByScore<T extends { sourceName: string; relevanceScore: number }>(a: T, b: T): number {
  return Number(isKiezSource(b.sourceName)) - Number(isKiezSource(a.sourceName)) || b.relevanceScore - a.relevanceScore;
}

export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export interface GroupScoring<S> {
  /** One entry per article, in the order given; `undefined` = no score even after the second try. */
  scores: Array<S | undefined>;
  unscored: number;
  /** One short reason per group that stayed incomplete (`incomplete` or the failure class). */
  reasons: string[];
}

/**
 * Scores `articles` in groups of `size`, all groups side by side. `scoreGroup`
 * gets one group and returns a map from the POSITION in that group to its
 * score. Whatever a group leaves out — or the whole group, if the call threw —
 * is asked exactly once more. Never throws.
 */
export async function scoreInGroups<A, S>(
  articles: A[],
  size: number,
  scoreGroup: (group: A[]) => Promise<Map<number, S>>,
  reasonOf: (err: unknown) => string = () => 'error',
): Promise<GroupScoring<S>> {
  const scores: Array<S | undefined> = new Array(articles.length).fill(undefined);
  const reasons: string[] = [];

  // One attempt for the given positions (indexes into `articles`); returns the positions still open.
  async function attempt(positions: number[]): Promise<{ open: number[]; reason?: string }> {
    try {
      const answer = await scoreGroup(positions.map((p) => articles[p]));
      for (const [k, s] of answer) {
        if (Number.isInteger(k) && k >= 0 && k < positions.length) scores[positions[k]] = s;
      }
      const open = positions.filter((p) => scores[p] === undefined);
      return { open, reason: open.length ? 'incomplete' : undefined };
    } catch (err) {
      return { open: positions, reason: reasonOf(err) };
    }
  }

  const all = articles.map((_, i) => i);
  await Promise.all(
    chunk(all, size).map(async (positions) => {
      const first = await attempt(positions);
      if (first.open.length === 0) return;
      const second = await attempt(first.open);
      if (second.open.length > 0) reasons.push(second.reason ?? 'incomplete');
    }),
  );

  return { scores, unscored: scores.filter((s) => s === undefined).length, reasons };
}

/**
 * The first `max` items of an already sorted list, where a source named in
 * `limits` contributes at most that many. Items over a source's limit are
 * skipped, not saved — they are still new at the next run and get their turn.
 */
export function capPerSource<T>(sorted: T[], sourceOf: (item: T) => string, limits: Record<string, number>, max: number): T[] {
  const taken: Record<string, number> = {};
  const out: T[] = [];
  for (const item of sorted) {
    if (out.length >= max) break;
    const s = sourceOf(item);
    const limit = Object.hasOwn(limits, s) ? limits[s] : undefined; // the name comes from outside
    if (limit !== undefined && (taken[s] ?? 0) >= limit) continue;
    taken[s] = (taken[s] ?? 0) + 1;
    out.push(item);
  }
  return out;
}
