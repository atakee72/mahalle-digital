# Blog (kiosk) notes — „Die Beilage"

Loaded lazily when Claude reads/edits files in `src/components/blog/` (or any
subtree). The root `CLAUDE.md` keeps a pointer here so it can be pulled in when
working on related files outside this dir (`src/pages/blog/*`,
`src/layouts/blog/*`, `src/lib/blog/beilage.ts`, `src/styles/blog.css`).

„Die Beilage" ("the supplement") is the kiosk (paper/ink) presentation of the
`blog` content collection — the Schillerkiez Kurier's magazine supplement.
Legacy dark-glass blog (`BlogBaseLayout.astro`, `BlogSearch.svelte`,
`ImageGallery.svelte`, `TagCloud.astro`, `TagBarMobile.astro`, `BlogCard.astro`)
was torn down in the kiosk migration's final task (July 2026) — no trace of it
remains, don't resurrect the pattern.

## Pages

- `src/pages/blog/index.astro` — index. `KioskLayout` `page="blog"`, mounts
  `BeilageIndex.svelte` `client:only="svelte"`. Filters `!data.draft`
  unconditionally over `getCollection('blog')`.
- `src/pages/blog/[...slug].astro` — article detail. Resolves entry with
  `!data.draft || !import.meta.env.PROD` (drafts 404 in prod, visible in dev —
  see "Draft gating" below), picks one of `StandardLayout` / `HeroLayout` /
  `GalleryLayout` by `postLayout`, renders MDX body server-side via
  `await render(entry)` → `<Content />`.
- `src/pages/blog/tag/[tag].astro` — rubric page. `KioskLayout` `page="blog"`,
  mounts `BeilageTagPage.svelte` `client:only="svelte"`. Unknown/empty tags
  render the "Leere Rubrik" empty state at HTTP 200 (catches stale links)
  rather than 404ing.

There is no separate Druckbogen route — print is a `@media print` layer on the
article route itself (see below), triggered by `window.print()` from
`BlogArticleFooter`.

## Decision 1 — SSR everywhere, not prerendered

Every blog route runs SSR (no `prerender` export anywhere under
`src/pages/blog`). Three independent reasons converge on the same answer:

1. **`KioskNav` has no client-side session fetch.** `KioskLayout.astro` calls
   `getSession(Astro.request)` server-side and passes
   `user={session?.user ?? null}` straight into `<KioskNav client:load>`.
   Unlike the legacy `Navbar.tsx` (which re-fetches `/api/auth/session`
   client-side specifically to correct a prerendered `user={undefined}`),
   `KioskNav` has no such fallback — a prerendered blog page would show every
   visitor as logged out forever, even after a real login.
2. **Draft-404 is a per-request decision.** `[...slug].astro`'s
   `!data.draft || !import.meta.env.PROD` check needs to run per request (dev
   vs. prod), which only works on-demand.
3. **QR generation needs a real `Astro.request`.** `ArticleShell.astro` builds
   the article URL via `getTrustedBaseUrl(Astro.request)` and encodes it into a
   QR SVG at render time (`QRCode.toString`) — there is no request object to
   read at build time for a prerendered/static page.

## Island split: server-rendered MDX body, client-reactive chrome

Article pages mix both rendering modes deliberately, not by accident:

- **Body**: `<Content />` from `await render(entry)` is server-rendered HTML,
  dropped into a plain `<slot />` in each layout (`StandardLayout` /
  `HeroLayout` / `GalleryLayout`). Good for SEO/crawlability, and it's
  authored content — never needs to react to locale toggles.
- **Chrome**: masthead, read-bar, article header, footer (CTAs), related rail,
  and gallery grid are all `client:only="svelte"` islands
  (`BlogReadBar`, `BlogArticleHeader`, `BlogArticleFooter`, `BlogRelatedRail`,
  `BlogGalleryGrid`, `BeilageIndex`, `BeilageTagPage`). These read
  `src/lib/kiosk-i18n.ts`'s reactive `$t`/`$locale` stores so the DE/EN toggle
  flips every chrome string instantly without a page reload. Post titles,
  descriptions, and MDX body text are authored content and never localized —
  they stay as written regardless of locale.

## `src/lib/blog/beilage.ts` — pure derivation helpers

Dependency-pure (no `mongodb`/`fs`/etc.) — imported by both `.astro`
frontmatter (server) and Svelte islands (client). Never add a server-only
import here (see root CLAUDE.md, "Server-only modules bleeding into client
bundles").

- `readingMinutes(body)` — word count / 200 wpm, minimum 1.
- `fmtDate` / `fmtDateKicker` / `fmtMonthLabel` / `monthKey` — DE/EN date
  formatting (Europe/Berlin), 3-char month abbreviations (ICU's "März" /
  "Sept." are hand-truncated to "Mär" / "Sep" to match the design).
- `monthGroups(posts)` — Archiv sidebar rows, newest-first, only months WITH
  posts (never an empty row).
- `relatedFor(currentId, posts, max=3)` — Rubrik-Rail ranking: rank by count of
  shared tags (desc), ties/zero-shared broken by newest-first. Zero-shared
  fill items get `shared: []` and render as "ZULETZT ERSCHIENEN" rather than
  being excluded — the rail always tries to fill up to 3 slots.
  `tagCounts(posts)` — `[tag, count]` pairs for rubric chips, count desc then
  alpha.
- `rankOf(id, posts)` — the "№ n/N" badge: 1-based rank in **ascending**
  pubDate order (oldest = № 1), `of` = total published count. This is
  deliberately the opposite sort direction from the index/tag listings (which
  are newest-first) — № counts up chronologically like an issue number, the
  listings read newest-first like a newspaper front page.

## `BlMasthead` double rule

`.bl-mast-rules` in `src/styles/blog.css` is a standalone element (not a
border shorthand): 2.5px heavy rule on top, 2px gap, 1px rule below —
the Kurier-family signal shared with the Newsboard masthead, rust instead of
ink. Never simplify to a single border.

## `BlogReadBar` header-measure docking

`BlogReadBar.svelte` (Lesefaden) docks itself directly under `KioskNav`'s
`<header>` rather than assuming a fixed nav height: on mount it measures
`document.querySelector('header').offsetHeight` and sets its own
`position: sticky; top: {offsetHeight}px`, re-measuring on `resize`. The
scroll-progress fill is a direct style binding (no CSS transition) so it
tracks scroll position 1:1; only the 100% "gelesen ✓" swap animates
(`.bl-read-done` keyframe), and that's exempted under
`prefers-reduced-motion` because it's a state swap, not motion tied to
scrolling.

## Druckbogen (print) — visibility-isolation recipe, with one deviation

`src/styles/blog-print.css`'s `@media print` block follows the same
visibility-isolation pattern as `steckbrief.astro`/`druck.astro`: `body *` is
hidden, `.bl-sheet` (and its subtree) stays visible. That file is imported
ONLY by `ArticleShell.astro` — never by the index/tag pages: only article
routes have a `.bl-sheet`, so on any other page the isolation would hide
everything and reveal nothing (printing `/blog` produced a blank sheet until
this was scoped, July 2026). **Deliberate deviation**
from those precedents: they pin their print sheet with `position: fixed`,
which clips content past the first page — fine for their single-sheet cards,
wrong for a multi-page article. The blog's `.bl-sheet` uses `position:
absolute` (anchored to `body`'s top; `body.k-paper-bg` is `position:
relative`) so content flows across as many pages as the article needs, and the
18mm margins live on `@page` (not sheet padding) so every page gets them, not
just page 1. The print rules load via a global style block because `<body>`
belongs to `KioskLayout`, not the page. The STAND (date) + QR footer render
inline after the content (`.bl-print-foot`) rather than pinned to a page edge
— it lands wherever the last page's content ends, which is an accepted
looseness for a multi-page sheet metaphor. QR: `ArticleShell.astro` generates
an inline SVG via `qrcode`'s `QRCode.toString()` server-side (safe `set:html`
— the URL is always self-constructed from `getTrustedBaseUrl()`, never
user input), sized in print via `.bl-print-qr` (18mm × 18mm).

## `prefill_tags` / `prefill_title` / `prefill_body` — two blog consumers of `/topics/create`

Both funnel into `ComposePageInner.svelte`'s `computeInitialValues()`, which
reads `?prefill_title` / `?prefill_body` / `?prefill_tags` synchronously at
script-init (see `src/components/forum/kiosk/CLAUDE.md` for why it must be
synchronous, not `onMount`).

- **Aufruf CTA** (`BeilageIndex.svelte`'s `aufrufCard` snippet, novel §06) —
  `callHref` = `/topics/create?prefill_title=<localized prompt>&prefill_tags=blogidee`.
  No `prefill_body`. Seeds the compose form pre-tagged `#blogidee` so
  community "story ideas" land in a discoverable rubric.
- **Forum-CTA** (`BlogArticleFooter.svelte`, novel §04, the article footer's
  wine card) — `discussHref` = `/topics/create?prefill_title=<prefix + post
  title>&prefill_body=<article URL>`. No `prefill_tags`. This is **the only
  wine element on the entire article page** — everything else is
  ink/rust/paper. Nothing auto-posts; both CTAs only pre-fill the compose
  form, the user still has to submit.

## Draft gating semantics

- **Detail route** (`[...slug].astro`): `!data.draft || !import.meta.env.PROD`
  — a draft entry resolves (200) in dev, 404s in prod. This is the only
  PROD-conditional gate in the blog.
- **Listing routes** (index, tag page): filter is the unconditional
  `!data.draft`, with **no** `PROD` check — a draft is invisible in every
  listing (list, archive counts, rubric counts, related rail, № n/N ranking)
  in both dev and prod. So in dev a draft is reachable directly by URL but
  never discoverable through browsing.

## Gallery grid is dormant in the shipped content

`BlogGalleryGrid.svelte` renders nothing (`{#if images.length > 0}`) when
`galleryImages` is empty — and no shipped post sets `galleryImages` (the
former `postLayout: 'gallery'` example post is deleted); gallery pictures can
also just live in the MDX body like any other post. Don't treat an empty grid
as a bug. When gallery images ARE
present, `GalleryLayout.astro` builds each `alt` from `coverAlt` — captions
are `${post.data.coverAlt} (${i + 1})`, there's no per-image caption field in
the content schema.

## States matrix (novel §09)

| State | Where | Trigger |
|---|---|---|
| 01 — no posts at all | `BeilageIndex.svelte` | `posts.length === 0` (whole collection empty) |
| 02 — filtered to zero | `BeilageIndex.svelte` | `isFiltered && pageItems.length === 0` (search/tag/month AND-combination yields nothing) |
| 03 — Leere Rubrik | `BeilageTagPage.svelte` | unknown or currently-empty tag; renders at HTTP 200 |
| 04 — draft | `[...slug].astro` | see "Draft gating" above |

## Decision 9 — lead card only on unfiltered page 1 (exception: simultaneous posts, see below)

`BeilageIndex.svelte`'s `showLead` derived is
`!isFiltered && page === 0 && pageItems.length > 0` — the large lead card only
ever appears on the true front page (no active search/tag/month filter, first
page). Any filter or pagination collapses the layout to the plain newspaper
column grid; there is no "lead" concept once you're inside a filtered/paged
view.

## Simultaneous posts — order, equal treatment, guest authors (2026-09-18, election guest posts)
Four candidates' guest posts (`src/content/blog/wahl2026-<surname>.mdx`, tag `wahl2026`) were published in ONE push with the IDENTICAL `pubDate`. Three rules came out of it; all live in `beilage.ts` and are tested in `src/lib/blog/beilage.test.ts`.

- **One order for every list: `compareNewest()`** — newest first, equal timestamps fall back to the file id A→Z. Index, tag page, `relatedFor()` and `rankOf()` (exact reverse, so № counts down the listed order) all go through it. The ids are `wahl2026-<surname>` ON PURPOSE: the titles start with the first name, so a title tiebreak would sort Bahar, Charlotte, Michael, Philipp. Before this rule, the order of same-timestamp posts was whatever the glob loader returned.
- **`isSimultaneous()` → equal prominence.** A post that shares its exact timestamp with another never gets the index lead card (Decision 9 gains this exception). Photo strips: since 13:40 the same day (user wanted photos on the index) ALL simultaneous posts get a strip of the same height — 150 px instead of the ordinary 110, because at 110 a portrait is cut at the nose — and a post without a cover gets the `initialsOf(author)` plate, same as on the tag page. First version had been „no strip for any of them". Otherwise alphabetical order turns into a big photo + „NEU" strap for one candidate, a nose-cropped strip for the second and nothing for the rest — and a candidate who sent no photo is visibly worse off. A later editorial intro has its own timestamp, is not simultaneous, and takes the lead card normally.
- **Phones show ONE list.** The index's two newspaper columns are filled alternately (`col1` = items 0,2,4 · `col2` = 1,3,5). Side by side that reads in order; stacked at `grid-cols-1` it showed 0,2,4,1,3,5 — on a phone the live order was Dehne, Lüders, the August guide, Haghanipour, Mende. An old bug, invisible while post order carried no meaning. `BeilageIndex.svelte` now renders a single in-order list below `md` and the two-column grid from `md` up. Measure reading order with `scratchpad/wahl2026/order-check.cjs` (sorts visible links by row then column at 390 and 1400) — DOM order is NOT reading order here.
- **`relatedSlots()` — the rail never drops a member of the group.** Normally 3 related posts. When a post's tag-mates include same-second posts, the rail shows ALL tag-mates (cap 8). With the editorial intro (`wahl2026-einladung`, own later timestamp → takes the index lead card and the first place on the tag page) sharing the tag, three slots dropped the last candidate in the alphabet from every candidate page, and the intro itself listed three of four.
- **Link-preview cards (`ogImage`).** Every post already served full og/twitter tags with the cover as image — but the RAW cover: platforms crop it to ~1.91:1 from the centre (a square portrait loses the top of the head) and no size was declared (`SeoHead` only knows the default's 1200×630 and refuses to guess — keep that rule). Optional schema field `ogImage: image()` = a dedicated, committed 1200×630 asset; `ArticleShell` prefers it over the cover and passes its REAL width/height + `coverAlt` down (`KioskLayout` → `SeoHead`: `imageWidth`/`imageHeight`/`imageAlt`). Made with `scratchpad/wahl2026/og.mjs` (a 2000×1050 crop with a per-photo top offset, checked by eye). A post without a photo and the tag page use the series illustration `wahl2026-og.jpg`. Promoted tag pages get real preview copy via `TAG_META` in `pages/blog/tag/[tag].astro`; other tags keep the generic wording. **Platforms cache a link's preview on first share** — fix the card BEFORE the link is sent out; afterwards only the platform's own re-scrape tools help. Check with `scratchpad/wahl2026/og-check.sh <base>` (declared vs actual size per page).
- **`lede: false` for verbatim guest posts.** Every article sets its first paragraph larger (`.bl-prose > p:first-child`). Same rule, unequal effect: one candidate's long opening paragraph was enlarged, the others' one-line greeting, date line and headline. The schema flag `lede` (default `true`) adds `.bl-prose--nolede` in all three layouts; the four guest posts set it to `false`. Rejected: „enlarge the first two paragraphs when the first is short" — it makes the amount of emphasis depend on how someone happened to open. The larger first paragraph is OUR emphasis, and a verbatim text gets none.
- **No cover → initials plate on the tag page**, not an empty box (`BeilageTagPage.svelte`, `initialsOf(author)`). An empty beige box reads as a broken image and singles out the one author who sent no photo. The index shows no photos for simultaneous posts at all; the tag page shows them, so it needs the plate. **Since 2026-10-14 the index LEAD CARD has the same plate** — until then its framed cover slot rendered as an empty beige box for a post without a cover (the owner saw it on the essay: „why is there an empty image placeholder there?").
- **Cover plates since 2026-10-25 live one folder per post under `scratchpad/blog-serie/<name>/`** (`inbus/` = essay Teil 3's IKEA hex key, `heimat/` = the guest memoir's two Mokkatassen): `plate.html` (1600×800, NO inner rules — the hero frame draws its own) + the shared `plate-common.css` + `shot.cjs <html> <png> <w> <h>` (2×) + `finish.mjs` (sharp → `images/<name>.png` 1600×800 and `<name>-og.png` 1200×630 as a centre crop of the plate scaled to 1260×630; a LinkedIn `square.html` 1200×1200 KEEPS the rules and goes to Downloads, never the repo). Drawing rules the owner's review rounds produced: close every outline with the VISIBLE arc (a cup's base is the front half-ellipse inside the body path — a separate full ellipse or a straight `L` edge shows as a line „through" the object); hidden geometry is not drawn; a fincan has a small ear handle and a dotted band; a spoon is a bowl plus a tapering handle, lying between the saucers, not under the captions; keep the mono captions clear of the „Die Beilage · Mahalle" foot line (lift the composition into the middle band); the final PNGs are copied to Downloads so the owner can look at them. **Guest memoir form (2026-10-25, `mahalle-ein-stueck-heimat.mdx`):** verbatim from the docx via `scratchpad/wahl2026/docx2md.py`, the signature line leaves the body, and the author's titles go into ONE italic note after a rule at the end („… ist Diplom-Ingenieur, beeidigter Übersetzer und Dolmetscher und Maler. …"), never stacked under the name — German press puts a degree before the name and professions in a note; `author` carries the plain name. A post dated later the same day takes the lead card from the essay part (`compareNewest()`), the owner accepted that.
- **2026-11-15 — first NEWS post on a running local matter: `wo-spielen-unsere-kinder-am-samstag.mdx` (`980e29d2` + cover `5e8beec6`)** — BSV Hürtürkel entered as dissolved (register 06.11.2026, § 42 Abs. 1 BGB after the insolvency application was rejected „mangels Masse" on 23.04.2026), 25 teams out of BFV play. Two blocks: „Was wir wissen" (dated „Stand:" line, to be UPDATED in place with `updatedDate` when the register court decides — press rule) and a personal part by the owner as a father. Text drafted with Claude Desktop; sources live in his Google Drive `Mahalle/Hürtürkel 2026/` (register extracts AD/CD/HD, the board's statement) — read there through the Drive MCP. Fact-check here against the register extracts, the statement PDF, the BFV Meldeordnung PDF (§ 5 Nr. 2 d, read with `gs -sDEVICE=txtwrite`; this machine has no pdftotext) and the InsO deadline arithmetic (notice 27.04 + 2 days + 2 weeks = 13.05, matching the board's date). Not verifiable from here and told to the owner: the BFV press number „31-2026" (only a repost of the text found), the Fußball-Woche date (12 vs 13 Nov), the first name's spelling „Hür Türk" (the scan's text layer is garbled). Editorial lines kept from the draft: everything from the board is reported as the board's statement, no blame, the petition is linked as news (not a call to sign), the club's older record stays out. Cover = Claude Desktop's drawing, the owner's choice over my plate (`scratchpad/blog-serie/samstag/` holds mine): a 2400×1260 PNG scaled to 1200×630 for `ogImage` and 1600×840 for the cover — `coverFit: "full"` takes any aspect ratio, so a cover need not be 2:1. Comments under the post collect answers to four questions (where is room, who can bridge, training slots at Columbiadamm, news).
- **2026-11-07 — first researched Ratgeber: `elektroschrott-abgeben.mdx` (`e39d9235`)** — § 17 ElektroG take-back duties (25 cm / 3 per type / 400 m² / 800 m² since 2022-07-01 / 1:1 + delivery pickup / e-cigarettes since 2026), § 14 BattDG (batteries, in force 2025-10-07), BSR (free + unlimited, Gradestraße = Recyclinghof Plus, Sperrmüll ride-along ≤ 8 large), UBA 2024 (28.7 % vs 65 %), Berlin Reparaturbonus; the owner's own MediaMarkt counter story as the lead („neulich"). Every figure read at the source the same day; three blog claims of a „50 cm" limit after the 2026 Novelle were WRONG (law text still 25 cm); no house number/hours for Gradestraße (BSR renders its list by script, third parties disagree 73/77) → link only; no „nearest yard" claim (never compared). Cover = drawn plate `scratchpad/blog-serie/elektroschrott/` (paper bag with phone/remote/shaver/cable + rust tag „Kostenlos"; a toaster was dropped from plate AND title because many exceed 25 cm — drawn objects must obey the article's own rule); four inline SVG panels in `public/assets/blog/elektroschrott/` (ruler „≤ 25 cm" as `bl-steps--wide`, three „vorher" steps as a `bl-steps` row) in the install-guide card idiom (320×400, rust shadow, no hands). Press rule applies: „Stand: 7. November 2026" line, a Nachtrag when the law moves. Follow-up (owner): a five-line forum Empfehlung linking the post 2–3 days later, not the same day (members get the automatic announcement already).
- **2026-11-04 — Teil 1 dangling „siehe unten" fixed (`13090512`):** the Mahalle table cell now links „dritten Teil" → `/blog/klein-ist-nicht-zu-klein`, `updatedDate` 2026-11-04 (press rule). Owner's explicit ask — the series convention (no forward link added unasked when a later part appears) is unchanged; see root CLAUDE.md „Blog".
- **2026-11-01 — essay Teil 4 published, series complete** (`mahalle-ist-keine-genossenschaft-noch-nicht.mdx`, `198df449`; cover folder `scratchpad/blog-serie/uebergabe/`, the Teil 2 rail reused). Two plate lessons: a folded envelope flap reads as a roof — draw a plain open pocket with the key bow above the edge; a caption under an object at the bottom right collides with the „Die Beilage · Mahalle" foot — use the bottom-left `.parts` line (Teil 3's manner) instead. Root CLAUDE.md → „Blog" holds the draft → audit → owner pass → word-diff workflow; a forward link is NOT added to the previous part (none of the parts got one).
- **Illustrated covers (2026-10-14, essay Teil 1):** when there is no photo, a drawn plate in the kiosk idiom is built as HTML/CSS and screenshotted at 2× (`scratchpad/blog-serie/wegweiser/wegweiser.html` + `shot.cjs`, then sharp → `src/content/blog/images/<name>.png` 1600×800 and `<name>-og.png` 1200×630 as a centre crop). The essay's plate is a signpost with the six platform names and their home (country level — only what the article's own table supports, the claims-in-copy rule); Mahalle is the one rust board. Frontmatter: `cover`, `coverAlt`, `ogImage`, and `coverFit: "full"` — the HERO variant of `BlogArticleHeader` honours it since that day (native 2:1 instead of the 400 px desktop crop band, which would have cut the top and bottom boards); the standard variant did already. Rejected on the way: a typographic title plate (the lead card prints the title next to the cover, so it showed twice), a tile grid, and three CC photos of Herrfurthplatz from Wikimedia Commons (kept as an option: CC BY needs `coverCredit` + `coverCreditUrl`). Adding a cover to a published post is presentation, not a text correction — no `updatedDate`, no Nachtrag. **Teil 2 (2026-10-18, `fe0ff347` → cover `c53e979e`):** published under the Kiez-Brief deadline (the members' mail is rebuilt from the live deploy two hours after the Sunday run starts, see the forum area file) — first with the signpost re-rendered with the part's kicker, then replaced within minutes by its own plate: a key board (`scratchpad/blog-serie/schluessel/board.html` + `square.html`, one parameterised `shot.cjs <file> <out> <w> <h>` that also prints the tag edges), four keys on a black rail with paper tags Code „gehört: allen" · Daten „gehört: denen, die sie schreiben" · Regeln (rust) „gehört: noch mir" · Name „treuhänderisch geparkt" — the article's own four answers, nothing the text does not say. The cover swap was a second commit with no text change. Audit-before-publish findings that recur: a draft may claim features Mahalle has no code for („Nachrichten" — there are no direct messages), overstate the licence (PolyForm NC forbids commercial use, not changes to the code), or say „kein Tracking" after the visitor counter went live; the member count is the owner's number, never mine. **EN chip removed (2026-10-18, `bcade755`):** `BlPostMeta` had printed a hardcoded „EN" chip (tooltip „Beitrag auf Englisch verfasst") on every post and card since the July kiosk build — a design-handoff stub never wired to anything; gone with its two i18n strings, the „Übersetzung anzeigen" toggle carries the language question now. **Social share (2026-10-14 evening, LinkedIn):** the owner posts an essay part as an IMAGE post with the link in his own first comment (a link in the body costs reach; a link in a comment gets no preview card — the two cannot be combined), so the plate needs a SQUARE variant: never a crop of the 2:1 cover (it would lose the outer boards) but a re-render of the same HTML on a 1200×1200 canvas (`scratchpad/blog-serie/wegweiser/square.html` + `shot-square.cjs` → sharp → 1200×1200 palette PNG, ~80 KB). The square version breaks the kicker onto two lines and prints the Facebook board as „Facebook" with „Gruppen · Meta · USA" in the small type (the one-line label overran the edge) — same words, same claim. Post text rules that held: first line alone as the hook (LinkedIn folds after 2–3 lines), blank line between paragraphs, no bold (it does not survive), the EN translation claim worded as „one-click translation" (DeepL into the browser language, not English specifically). **Hero header spacing (2026-10-14 night, `ea11eb27` + `a75105af`, his phone screenshot „elements are squashed"):** measured on prod at 390 px the title band sat 21 px OFF-SCREEN on each side — it is a flex item and „Nachbarschaftsplattformen?" at 26 px bold does not fit, so the band grew past its wrapper and read as a flat full-bleed bar; and the lede + meta had 0 px side inset, because `ArticleShell` gives its `px-5` gutter to the body slot only, never to the header slot. Now: the band has `min-width: 0; width: 100%` and the title `overflow-wrap: anywhere; hyphens: auto` with `lang="de"` (breaks „Nachbarschaftsplatt-formen?" on phones, no effect where it fits), the kicker's „№ n / m" is `whitespace-nowrap`, the lede/meta block carries `px-4 lg:px-0`, and the vertical rhythm is cover → band 24/40 px, band → lede 24/36, lede → meta 14/18, meta → rule 20/28 (phone/`lg`). Standard and gallery variants untouched. Measure with `scratchpad/blog-serie/hero-measure.cjs` (prod or the local build on :4655; prints edges + tops at 390 and 1280). **Toggle aligned 2026-10-19 (`b5e1847f`, his „align it"):** the control sat ~110 px left of the text column on desktop because `BlogTranslate`'s inline `style="margin: 12px 0 2px"` set the side margins to 0 and beat the layout's `mx-auto`; now `margin: 12px auto 2px` — measured toggle = prose = 280–1000 px at 1280, 20–370 at 390, standard layout unchanged. **Covers without inner rules (same day, `47cae00e`, his „correct it"):** both essay plates are re-rendered without their top/bottom double rules (`wegweiser-norule.html`, `board-norule.html`), because the hero frame (2 px ink border + print shadow) already draws the lines and the plate's rules doubled them; the SQUARE share images keep their rules (no frame on LinkedIn). Presentation only, no `updatedDate`.
- **Author on the cards.** `BlPostMeta` printed the localized „Mahalle-Team" unconditionally — on a candidate's text that reads as Mahalle's words. It now shows `post.author` unless it is the schema default `'Mahalle Team'`; index + tag page serialize `author`. Side effect, correct: the manifest now shows its real author.

**Recipe for the next guest post (docx + photo):**
1. Text: `scratchpad/wahl2026/docx2md.py` reads the docx with the stdlib (a docx is a zip with XML; no pandoc / python-docx installed). Verbatim means verbatim — typos stay.
2. Escape `\ ` * _ { } [ ] < > ~ | #` in the body (MDX treats them as markup; „Nachbar*innen" is the classic). **Astro's smartypants curls straight quotes** — a candidate's `"Ehrlich.` became `“Ehrlich.`; write a straight double quote as `{'"'}` in the body.
3. Prove it: `scratchpad/wahl2026/verify.cjs` renders each post on a dev server and checks that every source sentence appears in order, whitespace-normalised. It is what caught the curled quote.
4. Photo: `scratchpad/wahl2026/photos.mjs` — sharp, `.rotate()` first (bakes in EXIF orientation), max 2000 px, JPEG, NO metadata (one supplied photo carried a private description line and camera data). `coverCredit: "privat"` (press convention for a photo supplied by the person), and a per-photo `coverPosition` checked by eye on the article header — faces sit in the upper third. `cover` is optional; every surface handles a post without one. **A post that joins the group LATER (2026-09-19, successor candidate Hempel):** true `pubDate` (shown everywhere, `article:published_time`, month groups, masthead „zuletzt") plus the ORDER-ONLY frontmatter `sortDate` = the group's timestamp → `sortISO`, which `compareNewest()`/`isSimultaneous()` prefer. Without it the late post is simply the newest: lead card on the index and top of the tag page on election weekend. With it, it lines up by surname with an equal strip — used twice that night: Hempel (Die PARTEI) and Bristow (Volt); order now Bristow, Dehne, Haghanipour, Hempel, Lüders, Mende. A square studio portrait on a plain wall (Bristow) takes the same wide-composite recipe, with the fill left at the wall's own brightness so it reads as one photo (`scratchpad/wahl2026/bristow-photo.mjs`); a photographer's credit goes into `coverCredit` as supplied („© Evelin Frerk"). Numbered paragraphs in a verbatim text are written `1\.` — Markdown would otherwise turn them into an `<ol>` whose numbers are not text. Bystanders in a supplied photo (here a police officer at the edge) are cropped out before the composite (`scratchpad/wahl2026/hempel-photo.mjs`). Copy that states a COUNT of posts goes stale — the tag page's preview text is number-free since then; the intro post's count is editorial and the author's to update. **A PORTRAIT-format photo never goes in as-is**: every cover box on the blog is wide (article hero ~2.8:1, index strip, tag card), so `object-fit: cover` crops it to the eyes (Lüders, 427×640, 2026-09-18). Build a wide composite instead — the portrait sharp at full height, centred over a blurred, darkened fill of itself (`scratchpad/wahl2026/lueders-photo.mjs`: 1600×900 cover + 1200×630 link-preview card) — then set `coverPosition` so the whole head shows.
5. Same neutral `description` template for all, no summary of positions. Same two footer lines. No funding logo (the blog is not part of the funded events).
6. A blog post is a DEPLOY — mind the event freeze windows.

**Posts that arrive AFTER the election (09-22 Lindlmair, independent; 09-23 Karadag, CDU):** same recipe plus four points. (a) `sortDate` = the group's timestamp, so they line up by surname (order now Bristow, Dehne, Haghanipour, Hempel, Karadag, Lindlmair, Lüders, Mende). (b) The footer line gains „Nach der Wahl nachgetragen.“ (and „sowie einen Einzelbewerber“ since Lindlmair). (c) The intro post `wahl2026-einladung.mdx` gets a numbered italic „Nachtrag“ per late post (fourth = Karadag); its sentence „von den anderen Eingeladenen … kein Beitrag“ stays as the record of election day. (d) When the text never names the party (Karadag's did not), confirm it from a public source before it goes into the title — never infer it from a named colleague. A small LANDSCAPE photo (Karadag, 567×423) takes the same wide composite as a portrait (`scratchpad/wahl2026/karadag-photo.mjs`), because the article hero is ~2.8:1; it stays a little soft on large screens. Candidates may send a bare text with the heading as its first line — that line becomes the title after „Gastbeitrag:“, and the body starts with the greeting.

**Revising a published post (owner rule 2026-10-13, „you can't change a blog article like a project document"):** the published text is the author's; a factual correction is applied in place AND dated — set `updatedDate` in the frontmatter, which `BlPostMeta` prints as „Aktualisiert <Datum>" in the article header only (the cards never receive `updatedDateISO`; key `blog.meta.updated`, DRAFT) — and anything ADDED after publication goes in as a dated „*Nachtrag, <Datum>: …*" paragraph before the sources (precedent: the election intro post), never silently into the body. Each revision also bumps the hidden `{/* source: teil1 vN */}` marker at the top of the body (an MDX comment, not `<!-- -->`, which breaks the build; `parseBlocks()` and `plainMdx()` drop it). A revision is never announced again (the slug is the identity). First case: Teil 1 of the essay, five corrections from the author's v9 draft + a Nachtrag about the planned GoatCounter (built the next day, 2026-10-14, and named in the Datenschutz — the article body stays as published; a change to its Daten cell would be a dated revision, the owner's call). Second case (2026-10-27, `688680cb`): Teil 3 (`klein-ist-nicht-zu-klein.mdx`, marker v1d → v1e) got a Nachtrag pointing to the new `/foerderung` page — a Nachtrag ALONE sets no `updatedDate` (the body did not change; the paragraph carries its own date).

**Tables in a post (2026-10-11, essay series „Kiez statt Konzern", first post `wem-gehoeren-die-nachbarschaftsplattformen.mdx`):** a GFM table goes inside `<div class="bl-table">` … `</div>` with blank lines around it (`.bl-table` in `blog.css`: ink rules top and bottom, mono rust header row, cells top-aligned, `column-span: all` so it leaves the standard layout's two text columns, sideways scroll under 1024 px, 960 px wide from `lg` by stepping 120 px out of the 720 px column). The essay uses `postLayout: "hero"` without a cover (the title band renders alone — fine) and its intro „Über diese Reihe" is an italic paragraph, not a blockquote (a blockquote is the 21 px rust pull quote). `parseBlocks()` knows a `table` block (header row first, separator row dropped, empty cells stay `''`; the wrapper div lines carry no prose), `BlogTranslate.svelte` renders it with the same wrapper, so the translated view keeps the table (checked in Turkish on the local prod build). `BLOG_TRANSLATE_MAX_CHARS` went 12 000 → 20 000 the same day: the essay's texts are ~14 100 characters. Escaping rule for a cell: a literal `|` is `\|`.

## Content collection schema (`src/content.config.ts`)

`postLayout: 'standard' | 'hero' | 'gallery'` (default `'standard'`),
`draft: boolean` (default `false`), `cover`/`coverAlt`/`galleryImages`
optional, `tags: string[]` (default `[]`). One post ships today
(`das-mahalle-manifest.mdx`, `standard`); the old six stock-photo examples
are gone.

### Cover knobs (Aug 2026)

Three optional frontmatter fields, all plumbed through `BlogPostCard` in
`src/lib/blog/beilage.ts` and the three blog pages:

- **`coverCredit` + `coverCreditUrl`** — attribution line under the article
  cover. When set, `BlogArticleHeader.svelte` renders
  `FOTO: <credit>` (linked, `rel="noopener license"`) instead of the default
  i18n line `blog.photo.credit` („FOTO: MAHALLE-TEAM"). **Mandatory for any
  third-party image** — the default line would misattribute it. Route for
  third-party pictures is Wikimedia Commons CC (author, license, link to the
  file page); press photos (Berliner Kurier etc.) are off-limits even with
  credit.
- **`coverPosition`** — CSS `object-position` for the crop (`"bottom"`,
  `"center 80%"`…), default `center`. Applied at all four render sites
  (article header, index lead, index cards, tag page).
- **`coverFit: 'crop' | 'full'`** — article header only. `crop` (default) is
  the fixed-height band (`h-[170px] lg:h-[330px]`, `object-cover`); `full`
  drops the height and shows the whole image at native aspect. Index/tag
  thumbnails always crop regardless.

Cover images live next to the posts in `src/content/blog/images/` and go
through Astro's `image()` pipeline (resize + WebP), so a ~1900px JPEG is fine
as source.

## Tokens

`tokens.css`: `[data-page="blog"] { --k-accent: var(--k-rust); }` —
`--k-rust: #a3552e` is the carved-italic accent (straps, progress fill,
kickers), `--k-rust-deep` for hover/back-links, `--k-rust-tint` for the
Aufruf card background. Page-accent rule: rust is Blog's color across the
whole site (see root CLAUDE.md's page-accent table) — same "don't touch
semantic accents" carve-outs apply (wine stays wine on the Forum-CTA, live
indicators etc. stay whatever they were).

## Übersetzung anzeigen (2026-09-26)

**2026-11-07 — visitors can use the toggle too:** `POST /api/translate` accepts a request WITHOUT a session for `contentType: 'blog'` (10/h per IP hash + a shared budget of 10 fresh DeepL calls per UTC day; cache hits always served; `translateBlogPost` gained `reserveFetch` (an atomic rate-limit `$inc` run only on a cache miss, right before DeepL — no TOCTOU, a failed call stays charged) and the outcome `budget` → 429 `rate_limited`). Rules: `src/lib/translation/translateAccess.ts` (pure, tested); root CLAUDE.md → `DEEPL_API_KEY`. The `tr.err.login` mapping in `BlogTranslate.svelte` stays for the non-blog callers that share the client helper. Probed on the local prod build: visitor blog 200 + cached repeat, topic 401, unknown slug 404, 11th request from one IP 429, auth smoke 15/15.

Every article carries the app's translation toggle, like forum posts, events and listings — but posts are repo MDX, not Mongo documents, so the path is its own:

- **Server:** `src/lib/translation/translateBlog.ts` (`translateBlogPost({ slug, targetLang })`) loads the entry via `astro:content` with the detail route's draft gate, splits `entry.body` with the pure `src/lib/blog/markdownBlocks.ts` (`parseBlocks` → `p | h2 | h3 | quote | ul | ol`, inline markdown flattened to words, tested), sends title + description + block texts to DeepL in batches of 50, rebuilds the blocks (`withTexts` throws on a count mismatch → 503) and caches them in `translationCache` as `blog:<slug>:<lang>:<hash>` with a `blocks` array instead of `body`. `POST /api/translate` accepts `contentType: 'blog'` with the slug as `contentId` (`src/schemas/translate.schema.ts` validates slug vs ObjectId per type) and answers `{ title, description, blocks }`; the six Mongo types are untouched. Same 401 for anonymous readers, same `tr:<userId>` 30/h limit. The parser covers paragraphs, headings, blockquotes, flat lists and — since 2026-10-06 — a guide post's picture groups: `<div class="bl-steps">` becomes `{ kind: 'pics', wide, pics: [{ src, alt, width?, height? }] }` in its place (`wide` = `bl-steps--wide`). Only our own files pass (`/assets/…` with an image extension, no `..`, no query — anything else is skipped, a group left with no picture is dropped). The non-empty alt texts go to DeepL with the block texts, so they are part of the content hash: the day this shipped, the guide's older cached translations (without pictures) simply stopped matching. A post with a code fence, a table, JSX, a markdown image or nested lists needs the parser extended first (today none of the twelve posts has any of these).
- **Page:** `BlogTranslate.svelte` is mounted `client:only` from all three layouts ABOVE the body; the body div is `#bl-original`. Shown: the island renders the blocks with the layout's `proseClass` (text interpolation only — no HTML from the network ever reaches the DOM; a `pics` block is rebuilt as `<div class="bl-steps">` + `<img>` from its fields, styled by the same `blog.css` rules as the original), sets `#bl-original`'s inline `display: none`, and dispatches the document event `bl:translation` `{ title, description } | null`, which `BlogArticleHeader` consumes to swap title and standfirst and — since 2026-10-06 (owner: „fix the first one") — `BlogReadBar` to swap the title in the sticky reading bar (`data-bl-readbar-title`; the phone row prints no title). Toggling back or `onDestroy` publishes `null`. Logged-out readers get `tr.err.login` (copy draft). Known gap, told to the owner on 2026-10-06, no answer yet: links/emphasis are flat text in the translation (a mail address or link is not clickable there).
- Probes (local): `scratchpad/blog-translate-api.mts` (API, 13 checks), `scratchpad/blog-translate-probe.cjs` (browser, screenshots `blog-translate-*.png`), `scratchpad/blog-translate-pics-probe.cjs` (29 checks at 1280 and 390, the reading bar's title included: same pictures, order, widths and neighbours as the original, all loaded, alt texts translated).
- **2026-11-02 (`c224dd4b`):** `BlogTranslate` reuses its kept translation only when its `lang` equals the current target (`reusableTranslation()`, `src/lib/translation/client.ts`) — same fix as the forum control, see `src/components/forum/kiosk/CLAUDE.md` → „Translation toggle".

## New-post notifications (2026-10-02, `3470763e` + `74c872cf`)

Owner decisions: automatic (no admin trigger), every member EXCEPT admins (a blog author is a plain name, not an account, so „except the author" cannot be expressed), only posts dated 2 Oct 2026 Berlin or later, several posts found together fold into ONE notification, once per post ever. No notifications for News items (decided the same day).

- **Why detection:** posts are repo files, nothing „publishes" them in the app. `announceNewBlogPosts()` (`src/lib/blog/blogNotify.ts`, SERVER-ONLY, never throws) is awaited from `pages/blog/index.astro`, `pages/blog/[...slug].astro` and the daily news cron (`fetch-daily.ts`, after the air watchdog). Per instance it checks at most once a minute (`lastCheck`).
- **Pure rules** `src/lib/blog/blogNotifyRules.ts` (tested): `BLOG_NOTIFY_FROM_ISO = '2026-10-01T22:00:00.000Z'` (= 2 Oct, midnight Berlin; date-only frontmatter parses as UTC midnight and qualifies), `pickUnannounced()`, `newestFirst()`, `blogNotification()` (one post → its title + `/blog/<slug>`; several → `meta.count` + `/blog`, named after the newest).
- **Once-only claim** `src/lib/blog/blogAnnounce.ts` (takes a `Db`, tested against a fake): reads `blogAnnouncements`, inserts `{ _id: slug, announcedAt }` per fresh post, a duplicate key (11000) = someone else announced it → dropped; any other error is rethrown. Only claimed posts are sent.
- **Send:** `notifyMembersExceptAdmins()` in `src/lib/notifications.ts` (`anonymized != true`, `role != 'admin'`; banned members and accounts waiting for deletion DO receive it, like official announcements) → `insertMany` + `sendPushToUsers`. Panel row: glyph ¶ in rust, keys `nc.blog.one` / `nc.blog.many`; push body in `buildPushPayload` case `'blog'`.
- **Rules that bite:** (1) never rename a published post's `.mdx` — the slug is the identity, a rename announces it again; moving an old post's `pubDate` past the start date announces it for the first time. (2) At-most-once: a send that fails after the claim is lost, not retried. (3) The database CONNECT has a 2.5 s budget (nothing claimed yet, so bailing is safe); claim + send are never cut short — a timeout there could mark a post announced without anyone being told. (4) The first visitor after a new post waits for the broadcast (worst case ~10 s on a hanging push endpoint), once per post. (5) Preview deployments and local dev run the same code against `mahalle-dev` and announce to dev members.
- **Not unit-tested:** the never-throw wrapper (imports `astro:content`) and the `users` filter. Checked end to end on the local build: `scratchpad/blog-notify/counts.mjs` (dev-only, numbers and slugs only; `reset` clears dev rows) — 5 concurrent requests → 3 of 3 non-admin members, 0 to the admin, max 1 each; `panel.cjs` for the bell row. Plan: `docs/superpowers/plans/2026-10-02-blog-post-notifications.md`.

## Guide posts with step pictures (2026-10-02, `mahalle-installieren`)

- **Markup:** steps are a normal markdown `1.` list (so the translation toggle translates them), followed by `<div class="bl-steps">` with plain `<img … width height loading="lazy" />` tags pointing at `/assets/blog/install/*.svg` (`public/`, not the content collection). `.bl-steps` in `blog.css` = grid of up to three, wrapping on phones; `.svg` inside drops the prose image frame (the drawings bring their own card), a `.png` screenshot keeps it; `bl-steps--wide` for one wide drawing. Since 2026-10-06 the translated view shows them too (owner report: „the images are not shown in the translated text"): the block parser turns a `bl-steps` group into a `pics` block, see „Übersetzung anzeigen". For that the group must keep this exact shape — the opening `<div class="bl-steps…">` alone on its line, one or more `<img … />` per line with `src`, `alt`, `width`, `height` in double quotes, `</div>` alone on its line, and every `src` one of our own files under `/assets/`. Any other HTML in a post body is still dropped from the translation.
- **Lists have markers since that day:** `.bl-prose ol/ul` got `list-style` + rust markers (Tailwind's reset had stripped them from every post, the Gründungsnachbarn guide included).
- **Layout:** `postLayout: "hero"` for guides — the standard layout sets text in two columns, which breaks numbered steps. Since that day the hero cover is a boxed card in the page column (`max-w-[1200px]`, 24 px top margin, whole image on phones via `aspect-[2/1]`) and the title band sits BELOW it in rust with paper text (user: black band „too strong", overlap disliked, edge-to-edge cover was cropped harder on a 2000 px screen).
- **Drawings:** generated by `scratchpad/install-guide/gen.cjs` (one shared style: paper card, 2 px ink, rust print shadow, the thing to tap ringed in wine with a step number; system font, self-contained SVG). They are DRAWINGS of the idea of a screen — no vendor pixels; other people's screenshots are a copyright risk (decision that day), the owner's own phone screenshots are fine (the cover is three of them, cropped clear of status bar and avatar; `cover.html` + `cover.cjs` there).
- **Labels come from a real device, not from help pages:** the first draft took Android's label from Google's help page („Zum Startbildschirm hinzufügen"); his phone said „Installieren und Verknüpfung erstellen" and had two more screens. Desktop Chrome: „Streamen, speichern und teilen → Mahalle installieren…" (seen in English only). Firefox on Windows CAN add it („Tab zur Taskleiste hinzufügen"). The iPhone part rests on Apple/Google help and press, never seen on a device.
- **The real Mahalle screenshot** (`mitteilungen-glocke.png`) is staged on the local build: headless Chromium reports `Notification.permission` as `denied`, so the push button is hidden — override it with an init script (`Object.defineProperty(Notification, 'permission', { get: () => 'default' })`), mock `/api/notifications` with two neutral rows, hide `main` (`scratchpad/install-guide/bell.cjs`).

## Comments under articles (2026-10-23)
Members can comment under an article, directly below the footer card (Forum-CTA stays) and above the related rail, in `ArticleShell.astro` (`BlogComments.svelte`, `client:only`, wrapped in `bl-print-hide`). A post is an MDX file, so the comment is a normal `comments` row whose parent is `blogSlug: '<slug>'` instead of `relevantPostId` (never both). Everything else is reused unchanged: moderation, mentions, `@alle`, report, edit window, self-delete, strikes, notification purge.
- **Members only:** logged-out visitors get nothing (no count, no fetch); `GET /api/comments/blog/<slug>` sits behind the `/api/comments` gate AND answers 401 itself without a session (`36fe0095`). Texts are DRAFTS (`blog.comments.kicker`, `blog.comments.error`, `nc.comment.blog`), the owner's wording is open. Live since 2026-10-23 02:24. Gate recipe: route probe `scratchpad/blog-comments/probe.mjs` (27 checks incl. a temporary `authorHandle` post dropped into the build and deleted before the merge — never committed) + `shots.cjs` (session scratchpad).
- **Who is told „replied":** the post's member author when the frontmatter names one (optional `authorHandle`, `[a-z0-9_]{3,20}`; a live account only), else the admin account (oldest admin by `_id`). The notify helper drops self-notifications. Notification link `/blog/<slug>`, copy `nc.comment.blog` (DRAFT).
- **Not translated** by „Übersetzung anzeigen" (it only swaps the prose). Heading in rust, cards are the forum's.
- **Parent resolution:** `findBlogCommentParent()` (`src/lib/blog/blogCommentParent.ts`, server-only, `astro:content` imported dynamically so reviewAction/mentionsStore stay loadable in tests) applies the same draft gate as `blog/[...slug].astro`; pure rules + slug regex in `blogCommentRules.ts`. `findAnyCommentParent()` in `mentionsStore.ts` maps any comment to forum or blog parent (mentions-on-approval, edit route); `reviewAction.ts` has a `parentCollection === 'blog'` branch (no `$addToSet`, only the notification). Held blog comments store `parentPostId = slug`, `parentCollection = 'blog'` on the flagged record. Site search ignores them (`relevantPostId: { $exists: true }`).
- No index, no prod step.

## The year review + how a post about ourselves is audited (2026-12-27, `b20966a4`)
`was-im-ersten-jahr-geschah.mdx` (the review of 2026, month by month, with „Was noch fehlt" and wishes for 2027; draft by Claude Desktop, v6 after three audit rounds here on the same afternoon; cover = Claude Desktop's drawing of nine houses April–December with more lit windows each month, 1600×840 + 1200×630, `coverFit: "full"`). Every sentence in it is a claim about our own record, so it was checked against the published posts, `/foerderung`, `MANIFESTO.md`, the code and one read-only count on prod — not against memory. What the rounds found, as a list for the next post of this kind:
- **A sentence about a feature is checked against the code, and the small words carry the error:** „bis heute von Hand" (the badge also comes by vouch since 19 Oct), „Was dort steht, lässt sich übersetzen" (no button on Kurier articles and Kiez-Daten), „gleich" (the vouch badge comes with the confirmed e-mail address), „jeden Sonntag … an alle Mitglieder" (one issue went out on a Monday, seven members switched the letter off).
- **A number is counted on the day:** the owner said „über hundert", prod had 97 accounts → „fast hundert". The count is his number; I only report what the database says.
- **A month name is checked against `pubDate`** („im Oktober … in vier Teilen": part 4 appeared on 1 Nov).
- **A promise made in an earlier post is looked up:** Teil 4's Kennenlern-Stunde „für November" and the Hürtürkel post's „Ein Treffen ist geplant" had not happened; the review now says so, and promises the Kennenlern-Stunde „im neuen Jahr" — that is a new open promise.
- **„Das Manifest verspricht …" names the long version** when the point (Gremium, Moderationsprotokoll) is only in `MANIFESTO.md`, not in the linked Kurzfassung.
- I missed one published figure in round one („mehr als neunzig", Teil 4) because a `grep … | head` cut the list; the drafter caught it. Search for a published number without a line limit.
- **This post goes stale by design** („24 Beiträge", „fast hundert", the list of what is missing): it is a dated record, nothing in it is updated when the numbers move. A fulfilled promise is a dated Nachtrag at most, on the owner's word.
- Not mentioned in the post on purpose: the install guide and the Kurier post, every sum of money.
- Five cover sketches of mine (calendar strip, shelf of the year's cover objects, market stand, cake, key board) were not used: `scratchpad/blog-serie/erstes-jahr/` (`gen.py` + `shot.cjs`).
- Published 16:22 on a Sunday, live before the Kiez-Brief send at 19:00 Berlin (the 16:00 test copy was built before the post existed and does not show it).

## The Einsamkeit post + what the audit taught (2026-12-20, `710092bb`)
`ein-grund-zu-klingeln.mdx` (loneliness in every age group, the old customs that gave people „a reason to ring", and Mahalle's part; draft by Claude Desktop, v6). Audited here before publishing with the Volkshaus method: five Sonnet readers, one per source group, each returning the passage and a verdict per claim. Every figure held; five sentences said a little more than their source and were changed in v6 (WHO: loneliness AND social isolation; „signifikant niedrigeres Vertrauen"; the political-direction sentence now rests on Neu; „die Kommunen" keep the places, not „der Staat"; Berlin grows fastest in PERCENT). **A reader that works through the fetch tool gets model-extracted quotes, not the raw page: three readers flagged a quote as „not seen in full". Close such gaps yourself with `curl` + a tag-stripping one-liner and a regex around the number** (done for the over-75 share, the Turkish 57/25 and the 4.2 million). The customs (Bayram visits, Aşure, the living Advent calendar) have no source in the list. Cover = Claude Desktop's drawing (1600×840, `coverFit: "full"`); only the foot line was changed here to the series' „Die Beilage · Mahalle": the dot grid repeats every 56 px exactly, so the old text was covered with a patch copied from six periods to the left and the new line was rendered in DM Mono on a transparent page (`scratchpad/blog-serie/einsamkeit/foot.cjs`; my own plate `gen.py` was not used). The lead was changed once after publishing („Alte" → „Ältere", `aa8583ad`, with `updatedDate`). **The post missed that Sunday's Kiez-Brief: the letter fills „In der Beilage" and „Neu bei Mahalle" only from what exists at send time (Sunday 19:00–20:00 Berlin) — a post or announcement meant for the letter must be live before that** (`docs/runbooks/kiez-brief.md` → „What will tonight's issue carry?").

## The Kurier post — a post about our own code (2026-12-13, `c35b6a52`)
`wie-der-kurier-entscheidet-was-du-liest.mdx` explains how the news board picks its articles (draft and rings cover by Claude Desktop from a fact note written here). Every sentence in it is a claim about the code in `src/pages/api/news/fetch-daily.ts` and `src/lib/newsboard/` — **a change to a news rule (pass marks 70/80, 15 per fetch, cap of 3, same-story rule, the three feedback reasons, board order) makes the post wrong: correct it in place with `updatedDate`.** The audit of the first draft found eight places, two of them errors in the fact note itself, so the draft was checked against the code again, not against the note. Cover sources: `scratchpad/blog-serie/kurier-ringe/` (`make1.py` + `lib.py`, Python writing SVG; the PNG was 2400×1260, stored as 1600×840 cover + 1200×630 `-og`).

## The Volkshaus post + how a researched draft is audited (2026-12-06, `dfdb3a65`)
`das-volkshaus-das-zweimal-geschlossen-wurde.mdx` (Turkey's Halkevleri 1932–1951 and the association that took the name back; draft by Claude Desktop, sequel to the Japan post; new tag `tuerkei`). Audit method that worked: one reader per source GROUP, each given the article's claims for its sources and told to return the original passage, page and a verdict per claim — never a summary; only the cited text counts, no search snippets. Every figure held; fifteen sentences said more than their source and were changed before publishing (list with the proposed wordings: `Downloads/volkshaus-audit-cc.md`). Typical slips: an intention reported as a fact, a nationwide letter corpus attributed to two case-study towns, a closing image with no source. One article (Durukan/Uraz) was not obtainable; the draft's author re-read it and vouched for it — the post's source comment says who read what. Three reading tricks: the Atatürk Ansiklopedisi page is a JS shell, its text comes from the site's own API; the Marmara thesis PDF is a scan and was read page by page as images; the Leiden thesis is split into chapter PDFs. Cover: `scratchpad/blog-serie/volkshaus/` (shut house, two dated padlocks, chairs outside).

## Cut-out drawings in the text + the Japan post (2026-11-22, `0200386a`)
`das-klemmbrett-das-von-tuer-zu-tuer-geht.mdx` (Japan's neighbourhood associations, the Kairanban; draft by Claude Desktop, audited here against every cited source before publishing — the dead Saitama report is linked as an archive copy; the court ruling's date and chamber are the one unverified detail). Cover = Claude Desktop's drawing (1600×840, `coverFit: "full"`). New convention for a picture that should stand free in the text: a transparent PNG inside a `bl-steps` group whose file name ends in `-bare.png` gets no frame (`blog.css`, next to the `.svg` rule; by file name on purpose, because the translated view rebuilds the group from `src`/`alt` and knows no extra class). A single `-bare.png` is 240 px wide on phones and 320 px from 768 px up. First use: `public/assets/blog/klemmbrett/kairanban-bare.png` (source `scratchpad/blog-serie/klemmbrett/board.html`). A visible caption is a plain italic paragraph after the group, so the translation carries it.

## Server-rendered link list on the index (2026-11-16, `7958186b`)
`BeilageIndex` is `client:only` (it reads the locale store), so until that day the HTML of `/blog` held no link to any post — Search Console listed eight posts as „Discovered – currently not indexed", known from the sitemap alone. `src/pages/blog/index.astro` now passes a `<nav slot="fallback" class="bl-index-fallback">` with one `<a href="/blog/<id>">` per post: Astro renders the fallback on the server and swaps it out when the island mounts. It is visually hidden (no flash of a bare list; the rule sits in the page's global style) and a `<noscript>` style shows it as a plain list without JavaScript. Keep it when touching the page. The tag pages have the same construction but are `noindex`, so they carry no list. A new `client:only` surface that should be found by search engines needs the same fallback.

## Audit record (2026-09-10, 4 passes: visual / functional / routes-SSR / mobile @390)

0 critical, 10 important, 5 minor — all importants shipped the same night
(`95f668c6` + peer `29769aec`):

- **Cache headers**: all three blog routes now send
  `Cache-Control: no-store, must-revalidate` like every other session-aware
  SSR page — `KioskLayout` reads the session for the nav, so the HTML varies
  per viewer and must never sit in a shared cache. Any new blog route gets
  the same line.
- **Cover `width`/`height`**: `BlogPostCard` carries `coverWidth`/`coverHeight`
  (`image().width/height`) and `BlogArticleHeader` puts them on both `<img>`
  sites. Only `coverFit: 'full'` posts actually shifted layout (crop mode is
  pinned by its fixed-height band), but the attributes are harmless there.
- **Rubric chip count**: `BlRubrikChip` renders `{' '}{n}` — a literal space
  inside the span gets trimmed by Svelte's whitespace handling, which glued
  the count to the tag (`#community1`).
- **Search bar**: the wrapper is a `<label>` (any tap on the bar focuses the
  input), ≥44px on touch viewports, `focus-within` outline for keyboard users
  (the input itself keeps `outline: none`).
- **Tap targets (peer)**: `BlRubrikChip` is a tap-box (bare 44px `a`/`button`
  with the painted pill in an inner snippet) rather than a `.kiosk-tap`
  extender — the index's `overflow-x-auto` chip row clips the extender to the
  scroller's box (measured 28px). Read-bar back link, pagination buttons and
  the Archiv month row are ≥44px too; the pagination row wraps as two units
  (page-size cluster / arrow cluster) at phone width.
- **Fallback domain**: `ArticleShell.astro`'s QR/canonical fallback literal is
  `mahalle.digital` (was the stale `mahalle.berlin`; only reachable when
  `NEXTAUTH_URL` is unset in prod).

Verified non-issues (don't re-file): dev-server `/@fs/` image paths and
`localhost:3000` in the QR are `NEXTAUTH_URL`/Vite artifacts; the 65px strip
above the masthead on a fresh profile is the tour offer; `/blog/tag/<unknown>`
returning 200 is deliberate; search has no diacritic folding (unspecified);
the DE/EN toggle drifts scroll by ~19px on the index (string-length reflow).
Minor left open: the FOTO credit link and the footer license link are
prose-height links (accepted).

## Moved from the root CLAUDE.md (2026-11-16)
Moved verbatim from the root `CLAUDE.md` on 2026-11-16, when that file was slimmed; the root keeps a short version and points here. Add new notes on this topic HERE and keep the root's short version true. A „see X above/below" or a quoted section name in this text may point to another file now — the map is in `docs/reference/README.md`.

### Blog ("Die Beilage")
**Kiosk migration complete** (July 2026): `/blog` moved from the legacy dark-glass blog (`BlogBaseLayout.astro` + `BlogSearch`/`ImageGallery`/`TagCloud`/`TagBarMobile`/`BlogCard` — all deleted, no trace remains) to the kiosk design system — `src/pages/blog/*` + `src/layouts/blog/*` (`StandardLayout`/`HeroLayout`/`GalleryLayout`) + `src/components/blog/kiosk/` (Svelte islands, rust accent), SSR on every route (no prerendering — see the area file for why). Full notes: `src/components/blog/CLAUDE.md` (architecture, island split, `beilage.ts` helpers, Druckbogen print recipe, draft gating, states matrix) load when working in that subtree. Since 2026-09-18 (election guest posts): one shared post order `compareNewest()` with a file-id tiebreak, no lead card or photo strip for posts published in the same second, real author names on cards, and a verbatim guest-post recipe (docx → MDX, smartypants trap, metadata-free photos) — section „Simultaneous posts" there. Since 2026-09-19 a post that joins such a group LATER keeps its true `pubDate` and carries the order-only frontmatter `sortDate` (→ `sortISO`, preferred by `compareNewest()`/`isSimultaneous()`), so it lines up inside the group by surname instead of taking the lead card as the newest post. Blog posts are repo files, so publishing one is a deploy. **Since 2026-10-02 a new post is announced to every member except admins, automatically and once** (bell row + push, type `'blog'`; detection on the first blog visit after the deploy or the morning cron; only posts dated 2026-10-02 Berlin or later; never rename a published post's file — the slug is its identity and a rename announces it again) — section „New-post notifications" in the area file. **A published post is press, not a project document (owner, 2026-10-13):** a correction is applied in place and dated (`updatedDate` → „Aktualisiert <Datum>" in the article header), an addition is a dated „Nachtrag" paragraph before the sources, nothing changes silently — section „Revising a published post" in the area file. Same day: the first guide post with step drawings (`mahalle-installieren`, `.bl-steps`), list markers in blog prose, and the hero layout's title band moved below a boxed cover. **Illustrated covers (2026-10-14):** a post without a photo gets a drawn plate built as HTML/CSS and screenshotted (first: the essay's signpost with the six platform names, `scratchpad/blog-serie/wegweiser/`); `coverFit: "full"` is honoured by the hero variant too since then, and the index lead card shows an initials plate instead of an empty box — section „Illustrated covers" in the area file. **Since 2026-11-16 the index HTML carries a server-rendered link to every post** (`slot="fallback"` of the client-only island — section „Server-rendered link list on the index" in the area file). Since 2026-09-26 every article has the „Übersetzung anzeigen" toggle (section „Übersetzung anzeigen" in the area file). **Essay „Kiez statt Konzern" complete (2026-11-01, `198df449`):** Teil 4 `mahalle-ist-keine-genossenschaft-noch-nicht.mdx` (pubDate = deploy day), cover = the Teil 2 key board with an empty second hook (`scratchpad/blog-serie/uebergabe/`); the earlier parts never got a forward link added when the next part appeared — Teil 3 stays untouched, its 27 Oct Nachtrag is fulfilled by the Förderung page. One exception on the owner's word (2026-11-04, `13090512`): Teil 1's comparison table said „Postkarte mit Code nur als Ausweg … (siehe unten)" but its „Drittens" paragraph never names Mahalle's own postcard fallback (Teil 3 does), so the cell now links „dritten Teil" to Teil 3 and `updatedDate` moved to 2026-11-04 (press rule). The convention stands: never add a forward link unasked. Workflow that held: Claude Desktop drafts → audit here against the LIVE texts, the Manifest file, the Kiez API and every cited source → the owner's linguistic pass → a word-level diff of his pass (it turned a paraphrase of Teil 3 and his own inference from the guest post into quotation-marked „quotes", „Sieben Gründungsmitglieder" into „Es gibt sieben", a present into a past tense) → fixes → build + local prod check of article, index and OG → push.

- **2026-11-25:** comments under articles can be liked (same card as the forum) — rules, privacy and the bell line are in `src/components/forum/kiosk/CLAUDE.md` → „Likes on comments + the like bell line".

- **2026-11-26:** the comment box under articles grows with the text and long comments fold behind „mehr anzeigen" (shared forum components) — `src/components/forum/kiosk/CLAUDE.md` → „Reply box grows; long comments fold".

## „Gern gelesen" under an article (2026-12-11)
A button in the article footer, left of „teilen" (`BlogArticleFooter.svelte`, prop `like` from `ArticleShell.astro`). Owner's rules, decided after a look at the numbers (92 members, 7 of them liked any forum post in 60 days, official announcements get 0–1 likes): **no number for members or visitors.** After the press the label reads „Danke!" for two seconds, then settles as „Gern gelesen ✓", filled rust (owner's wording; he asked about green, rust is the blog's accent); a second press takes the mark back. Who sees what (`blogLikeView()`):
- **Member:** the button, their own mark, never a number.
- **Visitor:** the same button as a LINK to `/login?redirect=/blog/<slug>` — marking needs an account (an anonymous mark would be easy to inflate).
- **Read-only demo** (`isDemoDeployment()`): the button only plays („Danke!", marked) and saves nothing; no request is sent.
- **The article's author:** no button on the own text (the route refuses it too, `400 own_article`), a dashed pill with the number instead („Gern gelesen · 3"). The author is the member named by `authorHandle`, else the admin — the same rule as for comments (`findBlogCommentParent()`), so a guest author gets the count and the bell line of their own article.
- **Admin on another author's article:** the button plus the number.
- **Bell:** one quiet line for the author, „Like Probe hat deinen Artikel gern gelesen: …" (`notifyBlogLike()` in `src/lib/likeNotify.ts`, content kind `article`, row source id `blog:<slug>`, copy keys `nc.like.article.*`); it names the newest member like the other like lines, and goes when the last mark is taken back.

Code: rules (pure, tested) `src/lib/blog/blogLike.ts`; store = collection `blogLikes` `{ _id: <post slug>, likedBy, likes }`; route `POST /api/blog/like` (`requireMemberSession`, slug must be a published post, answers `{ likedByMe }` only). `likedBy` never reaches a browser. Account deletion pulls the member's marks (`accountDeletion.ts`, same step as the other like lists).
- NOT built: a list of counts on the admin side (the count is read on the article itself).
- Probe: `scratchpad/bloglike-probe.cjs` (25 checks on the local prod build: visitor, member, author, bell line, phone) with `scratchpad/bloglike-member.mjs create|remove` (a probe member on the DEV db only; give a probe member `tourHelloDismissedAt`, or the tour greeting covers the page and every click times out). Unseen in a browser: the demo's play mode and an admin on a guest author's article (no post names a member author yet) — both pinned by unit tests only.
