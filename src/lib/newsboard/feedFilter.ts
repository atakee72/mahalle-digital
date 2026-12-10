// Per-feed keep rules for the daily news fetch (2026-12-07). Pure — no
// imports — so it is unit-tested; `fetchRSS()` in fetch-daily.ts applies it.
//
// Why: three sources joined that day. The Bezirksamt feeds list items that
// are months old (the ticker goes back two years), and Entwicklungsstadt has
// ONE feed for every city it covers (tag and category feeds are switched
// off), so items are picked by what their title and category labels say.
// A feed without a rule behaves exactly as before.

export interface FeedRule {
  /** Drop items published longer ago than this. An item without a readable date is kept. */
  maxAgeDays?: number;
  /** Keep only items whose title or one of whose category labels matches. */
  mustMention?: RegExp;
  /** Keep only items whose link matches (the Bezirksamt press feed also lists its yearly archive pages). */
  linkMustMatch?: RegExp;
  /** Not a keep rule: at most this many articles of the feed's SOURCE NAME are saved per run (applied after scoring). */
  maxPerRun?: number;
}

export interface FeedItemFacts {
  title: string;
  categories: string[];
  pubDate: string;
  link?: string;
}

/** Neukölln and the names around the Schillerkiez, both umlaut spellings. No `g` flag (stateless `.test`). */
export const NEUKOELLN_MENTION =
  /neuk(ö|oe)lln|schillerkiez|schillerpromenade|herrfurth|tempelhofer feld|hermannstra(ß|ss)e|hermannplatz|rixdorf/i;

/** Every `<category>` label of one RSS item, as written in the feed. */
export function feedCategories(itemXml: string): string[] {
  const out: string[] = [];
  const re = /<category[^>]*>\s*(?:<!\[CDATA\[([\s\S]*?)\]\]>|([^<]*))\s*<\/category>/gi;
  for (let m = re.exec(itemXml); m; m = re.exec(itemXml)) {
    const label = (m[1] ?? m[2] ?? '').trim();
    if (label) out.push(label);
  }
  return out;
}

export function keepFeedItem(item: FeedItemFacts, rule: FeedRule | undefined, now: Date = new Date()): boolean {
  if (!rule) return true;
  if (rule.maxAgeDays !== undefined) {
    const t = Date.parse(item.pubDate);
    if (!Number.isNaN(t) && now.getTime() - t > rule.maxAgeDays * 864e5) return false;
  }
  if (rule.mustMention && !rule.mustMention.test([item.title, ...item.categories].join(' \n '))) return false;
  if (rule.linkMustMatch && !rule.linkMustMatch.test(item.link ?? '')) return false;
  return true;
}
