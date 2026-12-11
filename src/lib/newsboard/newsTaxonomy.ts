// src/lib/newsboard/newsTaxonomy.ts
//
// PURE module — no server-only imports. Imported by both Astro pages (server)
// and Svelte islands (client). Maps the real DB free-string fields
// (aiCategory / sourceName / source) onto the design's fixed taxonomy.
//
// Source of truth for the taxonomy values: design handoff
// jsx/kiosk-newsboard.jsx (`news.sektion` + `news.quelle`).

export type SektionKey =
  | 'politik' | 'kultur' | 'lokales' | 'wirtschaft'
  | 'verkehr' | 'klima' | 'sport';

export type QuelleKey =
  | 'rbb' | 'tsp' | 'taz' | 'bzb' | 'bmp'
  | 'nwk' | 'nkn' | 'nd' | 'newsdata' | 'user';

export const SEKTION_KEYS: SektionKey[] = [
  'politik', 'kultur', 'lokales', 'wirtschaft', 'verkehr', 'klima', 'sport',
];

// CSS-var token name per sektion (defined in tokens-newsboard.css).
export const SEKTION_TOKEN: Record<SektionKey, string> = {
  politik: '--sektion-politik',
  kultur: '--sektion-kultur',
  lokales: '--sektion-lokales',
  wirtschaft: '--sektion-wirtschaft',
  verkehr: '--sektion-verkehr',
  klima: '--sektion-klima',
  sport: '--sektion-sport',
};

// Quelle display: short letter-mark + full name + accent token.
export const QUELLE_META: Record<QuelleKey, { name: string; short: string; token: string }> = {
  rbb:      { name: 'rbb24',                   short: 'rbb', token: '--quelle-rbb' },
  tsp:      { name: 'Tagesspiegel',            short: 'TS',  token: '--quelle-tsp' },
  taz:      { name: 'taz',                     short: 'taz', token: '--quelle-taz' },
  bzb:      { name: 'BZ Berlin',               short: 'BZ',  token: '--quelle-bzb' },
  bmp:      { name: 'Berliner Morgenpost',     short: 'BM',  token: '--quelle-bmp' },
  nwk:      { name: 'Neuköllner Wochenkurier', short: 'NWK', token: '--quelle-nwk' },
  nkn:      { name: 'neukoellner.net',         short: 'n.n', token: '--quelle-nkn' },
  nd:       { name: 'Neues Deutschland',       short: 'ND',  token: '--quelle-nd' },
  newsdata: { name: 'NewsData',                short: 'ND·', token: '--quelle-newsdata' },
  user:     { name: 'eingereicht',             short: 'u·',  token: '--quelle-user' },
};

// Read-decay opacity scale (mirrors tokens-newsboard.css). Phase 1 always
// renders 'fresh'; Phase 3 wires the others.
export const READ_DECAY: Record<'fresh' | 'seen' | 'archived', number> = {
  fresh: 1,
  seen: 0.55,
  archived: 0.32,
};

// Heat threshold — chip appears at >= this many linking forum posts.
export const HEAT_THRESHOLD = 2;

// ── Resolvers ──────────────────────────────────────────────────────────────

// Map free-string aiCategory → one of the 7 sektions. Best-effort substring
// match; defaults to 'lokales' (the catch-all for neighborhood news).
// The values come from GPT's list in fetch-daily.ts (local, city, regional,
// culture, environment, politics, health, education, housing, transport,
// community — plus off-list ones like sport/crime) or from the submit form's
// SektionKey. Keep every GPT word covered here and keep the sport rule LAST
// and word-anchored: until 2026-10-01 „transport" fell through to the bare
// /sport/ substring and every traffic article printed as SPORT.
export function resolveSektion(aiCategory?: string | null): SektionKey {
  const c = (aiCategory ?? '').toLowerCase();
  if (/(polit|senat|wahl|bvv|bezirksverordnet)/.test(c)) return 'politik';
  if (/(kultur|kunst|musik|festival|karneval|kino|theater|culture)/.test(c)) return 'kultur';
  if (/(verkehr|transport|transit|u-?bahn|fahrrad|stra(ss|ß)e|mobilit)/.test(c)) return 'verkehr';
  if (/(wirtschaft|economy|gewerbe|markt|handel|business)/.test(c)) return 'wirtschaft';
  if (/(klima|umwelt|climate|environment|feinstaub|luft|energie)/.test(c)) return 'klima';
  if (/(\bsport|fu(ss|ß)ball|verein|liga)/.test(c)) return 'sport';
  return 'lokales';
}

// Map (sourceName, source) → quelle key. user_submitted always wins.
export function resolveQuelle(sourceName?: string | null, source?: string | null): QuelleKey {
  if (source === 'user_submitted') return 'user';
  const s = (sourceName ?? '').toLowerCase();
  if (s.includes('rbb')) return 'rbb';
  if (s.includes('tagesspiegel')) return 'tsp';
  if (s.includes('taz')) return 'taz';
  if (s.includes('bz') && s.includes('berlin')) return 'bzb';
  if (s.includes('morgenpost')) return 'bmp';
  if (s.includes('wochenkurier')) return 'nwk';
  if (s.includes('neukoellner') || s.includes('neuköllner.net')) return 'nkn';
  if (s.includes('neues deutschland') || s === 'nd' || s.includes('nd-aktuell')) return 'nd';
  // Unknown RSS / API source → render with the neutral NewsData styling.
  return 'newsdata';
}

/**
 * What the source chip prints (2026-12-11). A source the board knows keeps its mark and name;
 * every OTHER source prints its real name with a two-letter mark made from it. Until then all
 * of them — the Kiez blogs, Berliner Zeitung, Berliner Kurier, Bezirksamt Neukölln — were
 * labelled „NewsData", so the owner could not find the Bezirksamt articles on his own board.
 */
export function quelleDisplay(sourceName?: string | null, source?: string | null): { key: QuelleKey; name: string; short: string; token: string } {
  const key = resolveQuelle(sourceName, source);
  const meta = QUELLE_META[key];
  const name = (sourceName ?? '').trim();
  if (key !== 'newsdata' || !name) return { key, ...meta };
  const words = name.split(/[\s_\-.]+/).filter((w) => w && !/^(und|and|der|die|das)$/i.test(w));
  // Object.hasOwn: the name comes from outside — „constructor" must not read Object.prototype.
  const short = Object.hasOwn(RAW_ID_MARK, name)
    ? RAW_ID_MARK[name]
    : (words.length >= 2 ? words[0][0] + words[1][0] : (words[0] ?? name).slice(0, 2)).toUpperCase();
  // An article from the news API carries the API's internal id („bundle_app", „queer_de"), not
  // a name: the chip then prints the mark alone (owner, 2026-12-11: „just QD and NB").
  return { key, name: isRawSourceId(name) ? '' : name, short, token: quelleTone(name) };
}

/**
 * The colour of a source without a mark of its own (owner, 2026-12-11: „all tags look alike …
 * subtly differentiated"). Eight muted tones (`--quelle-tone-1…8`, tokens-newsboard.css). Our
 * own feeds each hold a fixed, different one; any other source (news API) gets one by its
 * name, the same one every time. A new feed: give it a free tone here, or it falls to the hash.
 */
const FEED_TONE: Record<string, number> = {
  'bezirksamt neukölln': 6, // slate
  'pro schillerkiez': 3, // moss
  'facetten neukölln': 2, // plum
  'kiez und kneipe': 4, // rust
  'schillerpromenade': 1, // teal
  'entwicklungsstadt': 5, // wine
  'berliner kurier': 7, // bronze
  'berliner zeitung': 8, // ink
};
function quelleTone(name: string): string {
  const n = name.toLowerCase();
  if (Object.hasOwn(FEED_TONE, n)) return `--quelle-tone-${FEED_TONE[n]}`;
  let h = 0;
  for (const c of n) h = (h * 37 + c.charCodeAt(0)) >>> 0;
  return `--quelle-tone-${(h % 8) + 1}`;
}

/** The news API's ids are lowercase words joined by „_" or „-"; our own feed names are written out. */
function isRawSourceId(name: string): boolean {
  return /^[a-z0-9]+([_-][a-z0-9]+)*$/.test(name);
}

/** Marks the owner chose for an id whose own letters say nothing („bundle_app" = News Bundle). */
const RAW_ID_MARK: Record<string, string> = { bundle_app: 'NB' };

// „Aus dem Kiez" (2026-09-22, user decision): articles from Kiez / Neukölln
// sources are printed as INK cards on the board so they stay visible now that
// the day is ordered by publish time instead of the GPT score. ONE list, by
// sourceName only — a member-submitted Tagesspiegel link is not Kiez. Edit
// freely; lowercase substrings, umlaut variants spelled out.
const KIEZ_SOURCE_PATTERNS: readonly string[] = [
  'schillerkiez', 'schillerpromenade', 'facetten neukölln', 'facettenneukoelln', 'facetten neukoelln',
  'kiez und kneipe', 'kiezundkneipe', 'wochenkurier', 'neukoellner', 'neuköllner', 'nachbarschaftstreff', 'neukölln', 'neukoelln',
];

export function isKiezSource(sourceName?: string | null): boolean {
  const s = (sourceName ?? '').toLowerCase();
  return s.length > 0 && KIEZ_SOURCE_PATTERNS.some((p) => s.includes(p));
}

// View-model the cards/orchestrator pass around (resolved from the DB NewsItem).
export interface NewsVM {
  id: string;
  title: string;
  titleEN?: string;
  dek: string;          // from description (or first summary line)
  summary: string;      // aiSummary / description body
  quelle: QuelleKey;
  sourceName?: string;  // the stored source name — the chip prints it for sources the board has no mark for
  sektion: SektionKey;
  kiez: boolean;         // source is a Kiez / Neukölln outlet → ink card
  score: number;         // aiRelevanceScore, 0 when missing — orders HEUTE only, see orderBoard()
  imageUrl: string;
  sourceUrl: string;
  publishedAt: string;  // ISO
  fetchDate?: string;
  submitterName?: string;
  forumLinks: number;   // always 0 in phase 1
  saved: boolean;
  read: boolean;        // always false in phase 1
  archived: boolean;    // always false in phase 1
  moderationStatus: 'approved' | 'pending' | 'rejected';
  warningText?: string;
}

// Prop-safe article-detail shape (serialized for crossing the island boundary).
// Lives here (pure module) so the detail island can import the type without
// touching the mongodb-importing newsQuery.ts.
export interface NewsDetail {
  id: string;
  source: 'ai_fetched' | 'user_submitted';
  title: string;
  description: string;
  aiSummary?: string;
  imageUrl: string;
  sourceUrl: string;
  sourceName: string;
  aiCategory?: string;
  moderationStatus: 'approved' | 'pending' | 'rejected';
  warningText?: string;
  submittedByName?: string;
  publishedAt: string; // ISO
  fetchDate?: string;
  approvedAt?: string;  // ISO
}
