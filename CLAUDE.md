# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview
Mahalle - A Fullstack Community Web App for Local Neighborhoods. The name means "neighborhood" in Turkish and sounds like "meine Halle" (my hall) in German, reflecting the multicultural community it serves.

`/` is the public landing page („Das Schaufenster": `LandingLayout.astro` + `src/components/landing/LandingPage.svelte`, data from `getLandingData()` in `src/lib/landing.ts`), SSR-gated so a logged-in member is redirected to `/forum`; the forum index lives at `src/pages/forum.astro`. Everything about the landing page (ribbons, the six live phone frames and the rules for changing one, the first-screen layout, the live-first air reading, the promise ticker, rejected trials) is in `src/components/landing/CLAUDE.md`. Two rules that bite: never put a `filter` on the page-tall ribbon layer, and nothing in a frame may show a member's name or warning-labelled content.

**This file holds the rules only.** The long notes and histories are in `docs/reference/*.md` and the area `CLAUDE.md` files; each section below names its file (map: `docs/reference/README.md`). Read the file a section names before working on that topic.

## Tech Stack
- **Framework**: Astro 5.x with React 18.2 (hybrid SSR/SSG)
- **Styling**: Tailwind CSS 3.4
- **Animation**: CSS transitions, Svelte `transition:`, Web Animations API in `is:inline` scripts, View Transitions (the `motion` package left on 2026-09-30 with the last React surfaces that used it)
- **State Management**: TanStack Svelte Query (`@tanstack/svelte-query` 6) for server state in the forum + calendar islands, local Svelte `$state` for UI (no Zustand/Redux); the React query packages (`@tanstack/react-query` + devtools/persisters) were removed on 2026-09-30
- **Data Fetching**: `createQuery`/`createMutation` from Svelte Query in the forum + calendar islands; plain `fetch` helpers everywhere else
- **Authentication**: auth-astro over `@auth/core` (Credentials provider); the `next-auth` package is a pinned type-only DEV dependency — auth-astro's `client.ts` imports its sign-in/sign-out option types, svelte-check gains 5 errors in the login/profile islands without it (verified 2026-09-30, do not remove)
- **Database**: MongoDB 6.3 (direct driver, no Mongoose)
- **Deployment**: Vercel (serverless) — function region pinned to `fra1` in `vercel.json` (July 2026): the Atlas cluster lives in Frankfurt, and the default `iad1` made every DB roundtrip cross the Atlantic (root cause of recurring `MongoServerSelectionError` blips + slow SSR). Don't remove the `regions` pin; verify with `curl -sI <prod>/api/kiez-stats | grep x-vercel-id` → must show `fra1::fra1`. Full incident record: `docs/runbooks/mongo-region-incident.md`.
- **Validation**: Zod schemas

## Development Commands

```bash
pnpm dev          # Start dev server (the owner runs his own on :3000 — never touch that one; see the first rule below)
pnpm build        # Production build
pnpm preview      # Preview production build
pnpm type-check   # TypeScript validation
pnpm test         # all lib tests (src/**/*.test.ts, node:test via tsx) — also the last step in checks.yml
npx -y svelte-check@4               # Svelte diagnostics sweep (dev-only warnings never appear in `pnpm build`)
node scripts/smoke-auth.mjs <base>  # auth smoke: 15 fixed requests — run against the local prod build (http://127.0.0.1:4655) after touching middleware.ts or src/pages/api/auth/
```

- **A temporary dev server of my own is allowed when I need to see a page (owner, 2026-12-20: „cant you open up one, when you need it??").** Never on :3000 (his). Start it on its own port with the alert channels off — `TELEGRAM_BOT_TOKEN= ADMIN_ALERT_EMAIL= SENTRY_DSN= pnpm exec astro dev --port 4657 --host 127.0.0.1` — and stop it by its own pid when the look is done. A draft post resolves only in dev (the production build answers 404 for it).
- **CI (`checks.yml`)** runs on Node 24 and must follow `engines.node` in package.json. Ratchet-only error budgets: tsc ≤16, svelte-check ≤81 — lower them when errors get fixed, never raise them. `pnpm/action-setup@v5` (not v6 until pnpm 11). After a push that touches package.json or a workflow: `gh run list --workflow=checks.yml --limit 1`.
- **Dead-code tools** (Knip, Fallow) are read-only: never installed, never `fix`. Their false positives and the KEEP list are in the reference file.
- **Worktree hygiene (2026-11-07):** a subagent dispatched with `isolation: "worktree"` leaves `.claude/worktrees/agent-<id>` + branch `worktree-agent-<id>` after a merged run. After each merge: `git worktree list` + `git branch --merged main | grep worktree-agent`, then `git worktree remove <path>` + `git branch -d <branch>`. The hand-made `ui-polish` worktree is NOT one of these (`docs/peer-brief-ui-polish.md`).
- **Ending a session (2026-12-17):** after a finished job, save everything (docs routine + handoff), then `/clear`; `/compact` only mid-task. Reasons: `docs/reference/ci-and-tooling.md` → „Ending a session".
- **Prompt audit (2026-12-17, `e1ffc054`):** this file was checked once with `/doctor prompt-audit CLAUDE.md`; what was fixed, what was left and the limits: `docs/reference/ci-and-tooling.md` → „Prompt audit of the root `CLAUDE.md`".
- Full notes (CI history, Vercel Node banner, the dead-code sweep record): `docs/reference/ci-and-tooling.md`.

## Project Structure

```
src/
├── components/       # Svelte islands by area (`<area>/kiosk/`); the only React files are ToastProvider.tsx + ConfirmDialog.tsx
├── layouts/          # Astro layouts (KioskLayout, LandingLayout, AuthLayout, AdminLayout, blog/*)
├── pages/            # File-based routing
│   ├── api/          # API routes (serverless functions)
│   │   ├── auth/     # Registration, password reset, e-mail verification, status + deletion routes
│   │   ├── topics/   # Forum CRUD
│   │   ├── events/   # Calendar events CRUD
│   │   ├── announcements/
│   │   ├── recommendations/
│   │   ├── comments/
│   │   ├── likes/
│   │   ├── views/
│   │   ├── news/          # Newsboard CRUD, daily fetch, save/unsave
│   │   ├── posts/         # Forum post image upload
│   │   ├── listings/      # Marketplace listings CRUD + draft save/publish
│   │   ├── reports/       # User report submission
│   │   ├── admin/         # Admin moderation APIs (review + bulk-review)
│   │   ├── kiez-stats.ts  # Public Schillerkiez demographics/social API
│   │   └── kiez-heartbeat.ts # Public landing-page heartbeat wrapper (getLandingData())
│   ├── index.astro   # `/` — public landing page (SSR redirect to /forum for members)
│   ├── forum.astro   # `/forum` — forum index (gated)
│   ├── 404.astro     # Global not-found page (prerendered, kiosk-styled, LandingLayout)
│   ├── 500.astro     # SSR error page (dependency-free by design — no session/DB imports ever)
│   └── *.astro       # Page components
├── hooks/
│   └── api/          # marketplace fetch helpers (plain functions)
├── lib/
│   ├── mongodb.ts    # Database connection
│   ├── auth.ts       # Auth utilities
│   ├── reviewAction.ts # Shared moderation review logic (single + bulk)
│   └── queryUtils.ts # Query helpers
├── schemas/          # Zod validation schemas
├── styles/           # Global CSS
├── types/            # TypeScript types
└── utils/            # Helper functions
```

## Key Architecture Patterns

### Authentication Flow
- `auth-astro` over `@auth/core` (NextAuth v5 beta), Credentials provider with bcrypt, JWT strategy, config in `auth.config.ts`.
- **Unknown `/api/auth/<action>` → 404 from the middleware**, but only for requests Astro routed to auth-astro's catch-all (`shouldAnswerAuth404(context.routePattern, pathname)`, pure rules in `src/lib/auth/authRoutePath.ts`; keep `AUTH_ACTIONS` equal to `node_modules/auth-astro/server.ts` on an upgrade). A path-only version of this gate swallowed the project's own `/api/auth/*` routes for three days (2026-10-27 → 10-31). **Rule: a middleware gate on a path PREFIX is probed on the local prod build against the project's own routes under that prefix — the happy path, not only the blocked one** (`node scripts/smoke-auth.mjs`).
- **Role**: `role?: 'user' | 'admin'` on the user doc, carried by `authorize` → `jwt` → `session`, so `session.user.role` exists everywhere. Type augmentation in `src/types/next-auth.d.ts` must augment `@auth/core/types` and `@auth/core/jwt`.
- **emailVerified is a soft gate** and a snapshot taken at login; live truth is `GET /api/auth/verification-status`. It never blocks login or features. Emailed links build their base URL via `getTrustedBaseUrl()` (`src/lib/auth/baseUrl.ts`, `NEXTAUTH_URL`, prod fail-closed).
- **Other-device sign-out**: the `jwt` callback stamps `token.loginAt` once and, at most every 5 minutes, compares it with `users.passwordChangedAt`; an older token is refused.
- **Gate helpers** in `src/lib/auth.ts`: `requireAdminSession(request)` and `requireMemberSession(request)` (session, then live ban check) — see „API Routes".
- Full notes: `docs/reference/auth-and-gating.md`; UI side: `src/components/auth/kiosk/CLAUDE.md`.

### Landing + login gating (Aug 2026)
- `/` is public; a request with a session is redirected to `/forum`. Member surfaces bounce logged-out visitors to login.
- **The gate lives in `src/middleware.ts`** (SSR requests only):
  - `GATED_PAGES` (prefix match → `302 /login?redirect=<path+search>`): `/forum`, `/topics`, `/announcements`, `/recommendations`, `/calendar`, `/events`, `/newsboard`, `/marketplace`, `/bookmarks`, `/search`, `/steckbrief`, `/nachbarn`, `/entwuerfe`, `/kiez-brief`.
  - `GATED_APIS` (prefix match → `401 { error: 'Unauthorized' }`): `/api/topics`, `/api/announcements`, `/api/recommendations`, `/api/events`, `/api/news`, `/api/comments`, `/api/listings`, `/api/users`, `/api/search`.
  - `API_ALLOWLIST`: `/api/news/fetch-daily` (authenticates with its own `CRON_SECRET` Bearer header) and `/api/hooks/sentry` (its own webhook secret).
- The marketplace is members-only by decision; `/profile` is ungated and renders its own logged-out state.
- **`?redirect=`** targets go through the shared pure `safeInternalPath()` (`src/lib/auth/safeRedirect.ts`) on both the server and the login island — never a hand-written `startsWith` check.
- PAGE requests on a `*.vercel.app` host are 308-redirected to mahalle.digital on PRODUCTION deployments only, never `/api/*` (the Vercel cron calls the deployment URL). `/landing` → `/` (301).
- Full notes (the stale-preview-link story, Deployment Protection): `docs/reference/auth-and-gating.md`.

### Demo deployment — demo.mahalle.digital (LIVE since 2026-10-27)
A read-only copy for recruiters, never prod: the git branch `demo` (always a commit of `main`) is built as a Vercel PREVIEW on the branch domain, with `DEMO_MODE=1`, the third database `mahalle-dev-demo` and its own Auth and cron secrets. **Release recipe: „release demo" = `git push origin main:demo`, by hand, on the owner's word.**
- Code: `src/lib/demo/` (pure rules `demoRules.ts`: the flag counts only with a db name matching `/dev/i`; every non-GET is refused except three Auth.js paths) and `src/components/demo/` (door, banner, noindex head).
- **Three locks that must stay:** (1) the `jwt` callback returns `null` for a token with `demo: true` on a NON-demo deployment; (2) the credentials `authorize` refuses a user doc without a string `password`; (3) `/api/admin/errors` answers `{ enabled: false }` itself on a demo deployment.
- `fetch-daily` skips `sendKiezBrief()` on the demo (`isDemoDeployment()`); a job that must not run on a second deployment is gated in code, not by a missing env var.
- Nightly reseed: `.github/workflows/demo-reseed.yml` + `scripts/seed-demo-db.ts` (db name must contain both `dev` and `demo`).
- `vercel env ls preview <branch>` lists ONLY the branch-scoped vars — check the whole preview scope before claiming a var is missing.
- Full notes (go-live steps, probes, first-night fixes): `src/components/demo/CLAUDE.md`; spec `docs/superpowers/specs/2026-10-26-demo-instance-and-engineering-tour-design.md`.

### API Routes
Member write routes in `src/pages/api/` (create/edit/upload/draft/submit/report/move and the self-delete routes) open with ONE helper:
```typescript
import type { APIRoute } from 'astro';
import { requireMemberSession } from '../../../lib/auth';
import { connectDB } from '../../../lib/mongodb';

export const POST: APIRoute = async ({ request }) => {
  // session → 401 `{ error: 'Unauthorized - Please login' }`, then LIVE ban check → 403 `account_banned`
  const gate = await requireMemberSession(request);
  if (!gate.ok) return gate.response;
  const { session, userId } = gate;   // session.user.role/name/email as before
  // ... handler logic
};
```
`requireMemberSession()` sits beside `requireAdminSession()` in `src/lib/auth.ts`; its decision logic is the pure, tested `gateMember()` in `src/lib/auth/memberGate.ts` (`npx tsx --test src/lib/auth/memberGate.test.ts`). Rules: the 401 text is frozen (clients may match it); a route that validates a path id BEFORE the session (`events/[id]/like`, `events/[id]/rsvp`) calls the helper after that check; a session without `user.id` is refused (before the helper it slipped through — the only behaviour change of the refactor). Routes with a different 401 body (`likes/toggle`, `listings/[id]/bump|status`, `profile/*`, `users/update`, `posts/drafts`) still hand-write their prelude — convert them only together with their clients. The middleware answers 401 first for the gated `/api/*` prefixes, so from outside the helper's own 401 is reachable on `/api/posts/*` and `/api/reports/*` only.

### Outgoing Email (shared mailer)
- **One transport chooser**: `src/lib/email/mailer.ts` (server-only) — SMTP when `SMTP_HOST/USER/PASS` are set (local dev), else Resend when `RESEND_API_KEY` is set (**prod transport**, domain `mahalle.digital`, EU region), else „not configured" and each send module dev-logs its link.
- `sendMail()` THROWS on failure (including Resend's `{ error }` return) and captures to Sentry with `flush(2000)` first; best-effort callers swallow the throw. `sendMailBatch()` = one Resend batch call (≤100, idempotency key, permissive validation); only caller `sendKiezBrief()`.
- The contact relay fails closed: `POST /api/listings/[id]/contact` → `503 email_unavailable` in prod without a transport (also on previews).
- The welcome mail fires on the FIRST `emailVerified` false→true transition only, never at registration.
- **Bounce webhook** `POST /api/hooks/resend`: raw body verified with `RESEND_WEBHOOK_SECRET` (read via `process.env`, fail-closed 401); a Permanent bounce stamps `users.emailBounce` and switches the Kiez-Brief off, a complaint switches it off only. Test by mailing `bounced@resend.dev`; Resend has no „send test event" button.
- Full notes: `docs/reference/email-and-alerts.md`.

### Admin alerts (Telegram)
`src/lib/adminAlerts.ts` (server-only) pings the single admin over Telegram: new member, moderation-queue item, report, new content/comment, marketplace contact, Sentry issue (`POST /api/hooks/sentry`), Kiez-Brief runs and switches, member-type changes, feedback on a fetched news article. Contract: never-throw, awaited best-effort in the request window, 10 s timeout, silent no-op without `TELEGRAM_BOT_TOKEN`/`TELEGRAM_ADMIN_CHAT_ID`. The admin's own actions never alert (except the session-less marketplace contact relay). A creation sends `content_new` OR `moderation_flagged`, never both. The e-mail mirror is OFF in prod since 2026-09-14. Since 2026-12-07 (`16a16e1b`) the Telegram send retries once on an outright network failure, never on its own timeout (`src/lib/alerts/sendRetry.ts`). Since 2026-12-17 (`db8dfc3e`) the Sentry webhook stays silent for an issue that was resolved, archived or assigned (`src/lib/alerts/sentryHook.ts`). Full notes: `docs/reference/email-and-alerts.md`.

### Data Fetching
- TanStack Svelte Query for client-side data fetching in the forum + calendar islands; plain `fetch` helpers elsewhere
- Custom hooks in `src/hooks/api/`: only the four marketplace ones remain (`useBumpListingMutation`, `useContactListingMutation`, `useListingStatusMutation`, `useListingsQuery`); the legacy forum/news/comment/report hooks and the `QueryProvider` wrapper were removed on 2026-09-30 (dead since the kiosk migrations).

### State Management
- TanStack Svelte Query for server state (`src/lib/forumMutations.ts`, `calendarMutations.ts`, `savedEventsQueries.ts`, `userProfilesQueries.ts`)
- Local Svelte `$state` in the island orchestrators for UI state — no Zustand/Redux
- Canonical v5 mutation pattern: optimistic `onMutate` + `onError` rollback + single `onSettled` invalidation. Never stack `onSuccess` + `onSettled` invalidations (causes double-refetch flicker).

### Content Moderation
- **Pipeline** (`src/lib/moderation.ts`), on every submission of a topic, comment, event, announcement, recommendation or listing: three profanity blocklists (TR/EN/DE, leetspeak-normalised) → in parallel OpenAI `omni-moderation-latest`, `checkSpamWithGPT()` (spam, ads, scams, hate speech, harassment) and, for images, `checkImagesWithGPT()` → `mergeModerationResults()`. Status flow `pending` → `approved`/`rejected`, optional warning label (blur overlay).
- **OpenAI moderation takes ONE image per request** — `batchOmniInputs()` / `mergeOmniResults()` in `src/lib/omniModerationBatches.ts`.
- **Link reputation**: every http(s) link is looked up in Google Safe Browsing inside `moderateContent()` (`src/lib/linkReputation.ts`). It fails OPEN (a failed lookup never holds content; one static Sentry warning). A hit = category `unsafe_link`, urgent. Key `SAFE_BROWSING_API_KEY`, Production only, non-commercial terms.
- **Fail-safe shape**: the OpenAI functions do not throw, they RETURN `pending_review` + `moderation_error`. A caller WITHOUT a review queue (display name, profile motto) must handle that shape explicitly — `shortTextVerdict()` (`src/lib/shortTextVerdict.ts`) — or an outage refuses every signup. A `try/catch` around them catches nothing.
- **Blocklist rule**: before adding a word, check it against common words in ALL community languages after normalisation (the „mal" incident).
- **Daily limits**: four buckets of 5 per rolling 24 h (forum kinds together, events, listings, news) via `checkDailyLimit()` (`src/lib/limits/dailyLimit.ts`); an organisation may carry an admin-set `dailyLimit`. **Admins are exempt** from limits and from the whole moderation pipeline (not from the marketplace contact relay's check).
- **Reports**: members can report every content type; a self-delete KEEPS the report (`flaggedContent.contentDeleted: true`).
- **Strikes**: 3 strikes = automatic ban, enforced at login and on all content-write APIs incl. own deletes (403 `account_banned`, `src/lib/auth/banGuard.ts`). An admin account never collects a strike (2026-11-24, `c0e626c8`); since 2026-12-17 a reject on an admin's content hides it quietly — no strike, no „Abgelehnte Inhalte" card, no bell line (`src/lib/moderation/adminAuthorRule.ts`; `src/components/admin/CLAUDE.md` → „A reject on an admin's content is quiet"), and the admin gets a bell line when their content is reported. Since 2026-12-17 editing a rejected item sends it to the queue again (member) or publishes it (admin); comments are out (`src/lib/moderation/resubmitRule.ts`; `src/components/admin/CLAUDE.md` → „Editing a rejected item sends it to the queue again"). There is NO unban route or button; lifting a ban is a hand edit of the user doc (an „Entsperren" button on `/admin/mitglieder` is deferred, owner 2026-11-24).
- **A queue row carries what is published (2026-12-23, `d6ca79f1`)**: the admin card shows only the `flaggedContent` row's own snapshot, so every create, draft-publish and edit route puts the photos, an event's place and time and a listing's published `description` into the row (pure rules `src/lib/moderation/queueRowContent.ts`). A new content type or a new published field goes into the row in the same commit — `src/components/admin/CLAUDE.md` → „A queue row carries what is published".
- **Review**: shared `processReviewAction()` in `src/lib/reviewAction.ts` (single + bulk, max 50); admin queue `/admin/moderation`, official announcements `/admin/announcements` — UI notes in `src/components/admin/CLAUDE.md`.
- Full notes (every incident and probe): `docs/reference/content-moderation.md`.

### Admin Moderation Table (kiosk: `ModerationApp.svelte` + `Adm*` components)
See `src/components/admin/CLAUDE.md` — full notes load when working in that subtree.

### Newsboard
Server notes: `src/pages/api/news/CLAUDE.md`; UI notes: `src/components/newsboard/kiosk/CLAUDE.md` (page `src/pages/newsboard.astro`). The dated list of every rule below (commit, date, measurements pointer): `docs/reference/area-pointers.md` → „Newsboard". Facts needed elsewhere:
- **The blog post „Wie der Kurier entscheidet, was du liest" (2026-12-13, `c35b6a52`) states these rules to members** — a changed news rule means a dated correction of that post (blog area file → „The Kurier post").
- **Two daily fetches** of `/api/news/fetch-daily`: the Vercel cron (06:00 UTC) and `.github/workflows/news-afternoon-fetch.yml` (GitHub starts it hours late). Dedup is by `sourceUrl`/`title`.
- The morning cron also carries the forum digest, the blog announce and the Kiez-Brief fallback (`sendKiezBrief({ fallback: true })`).
- **Kiez-Brief on Vercel crons since 2026-12-17:** `vercel.json` rings the test copy (Sunday 15:00 UTC) and the send (18:00 UTC); GitHub keeps only a manual button. The admin can hold the week on `/admin/kiez-brief` (a claimed row `skipped: 'held'`) — `docs/runbooks/kiez-brief.md` → „The test copy before the send".
- **Sections are derived, not stored**: `resolveSektion()` in `src/lib/newsboard/newsTaxonomy.ts` must cover GPT's category list in `fetch-daily.ts` (pinned by a test) — change both in one commit.
- **The rules in short** (all in `src/lib/newsboard/`): twelve RSS feeds, a feed may carry a keep rule (`feedFilter.ts`); GPT scores in groups of 25 (`scoreBatches.ts`); pass mark 70 for Kiez sources, 80 for the rest, at most 3 per fetch from each of the four big city papers, at most 15 saved per fetch with Kiez sources first; one story is printed once in 7 days (`sameStory.ts`); every source chip has its own colour and real name (`FEED_TONE`, `quelleDisplay()` in `newsTaxonomy.ts`); a member's feedback on a fetched article is feedback only (`newsFeedback`, nothing hidden).
- Order: Kiez sources first inside each day (`orderBoard()`), today by `aiRelevanceScore`, older days by publish time; Kiez/Neukölln sources print as ink cards. The board places an article by its PUBLISH date.

### Kiez Data Dashboard
**Kiosk rebuild complete** (Tasks 1–11, July 2026): `/schillerkiez` moved from the legacy carousel dashboard to the kiosk design system — `src/pages/schillerkiez.astro` + `src/components/kiez/kiosk/` (Svelte islands, moss accent), plus a print route at `/schillerkiez/druck`. Full notes: `src/components/kiez/CLAUDE.md` (data pipeline, LOR codes, MSS column layout, air quality, trend backfills, kiosk architecture — orchestrator/states, view-model lib, Anwohner-Kontext, Berlin-Vergleich, druck route) load when working in that subtree.

### Blog ("Die Beilage")
`/blog` = `src/pages/blog/*` + `src/layouts/blog/*` + `src/components/blog/kiosk/` (rust accent), SSR on every route. Full notes: `src/components/blog/CLAUDE.md`. Rules needed everywhere:
- Posts are repo MDX files, so publishing is a deploy. **A new post is announced to every member once, automatically** — never rename a published post's file (the slug is its identity; a rename announces it again).
- **A published post is press**: a correction is applied in place and dated (`updatedDate`), an addition is a dated „Nachtrag", nothing changes silently.
- **„Gern gelesen" button under every article since 2026-12-11 (`7b5efd4e`)**: no number for members or visitors; the count and a bell line go to the article's author (`authorHandle`, else the admin), the admin also sees the count on other authors' articles; visitors are sent to the login, the demo only plays. Section „Gern gelesen" in the area file.
- Never add a forward link between essay parts unasked.
- The index HTML carries a server-rendered link to every post (`slot="fallback"` of the client-only island, 2026-11-16) — keep it.
- Covers: a photo or a drawn plate (HTML/CSS, screenshotted); `coverFit: "full"` shows any aspect ratio.

### Onboarding Tour („Die Führung")
**v1 shipped** (Aug 2026): spotlight tour in per-surface chapters — engine overlay (`src/components/tour/`, mounted in `KioskLayout`), storage `users.tours` + `tourHelloDismissedAt` via `GET/POST /api/profile/tour`. **Phase 2 shipped 2026-08-10** (incl. depth pass, `design/handoffs/TOUR_DEPTH_ANSWERS.md`): all seven chapters live — Forum (7 stops) → Kalender (6) → Marktplatz (5) → Kurier (5) → Kiez-Daten (3) → Blog (3) → Profil (3, final card, chain ends here) — 32 stops total. CD set 7·5·5·5·3·3·3 as the rhythm and said don't fill further; Kalender's 6th (month nav, 2026-08-12) is a deliberate user-approved exception — treat the caps as still binding. Ochre chrome; scrim is a box-shadow hole (stacking-context-proof — deliberate deviation from the handoff's z-index mechanism). Full notes: `src/components/tour/CLAUDE.md` (five engine duties, entrance rules, phase-2 engine additions, how to add a chapter). Remaining tour work is only the deferred code minors (LS bleed, focus restore, atomic POST, stale tail) — unchanged, still open.

### PWA shell (notification center R2, Aug 2026)
`public/manifest.webmanifest` + `public/icons/` + a push-only `public/sw.js` make Mahalle installable (home-screen install, incl. iOS) and let the service worker deliver web push when the tab is backgrounded or closed. **No offline caching** — locked 2026-08-06, deliberate: this is a push delivery mechanism, not an offline-first app. `sw.js` must never gain a `fetch` handler. Client opt-in lives in `src/lib/pushClient.ts`; see the `pushSubscriptions` collection below and `src/components/forum/kiosk/CLAUDE.md`'s "Notification bell + panel" for the UI states.

## Database Collections
**Full field lists, indexes and histories: `docs/reference/database-collections.md` — read the collection's entry there before changing its shape or a query on it.** One line each:
- `users` — accounts. Names may repeat, the unique `@handle` is the identity. Two PARTIAL unique indexes (`handle`, `email`); `register.ts` discriminates error 11000 on `e.keyPattern`. Day-7 deletion leaves a tombstone („Ehemaliges Mitglied").
- `topics`, `announcements`, `recommendations` — forum posts (`moderationStatus`, `images` with optional pixel size); announcements also carry `isOfficial` + `pinnedUntil` (max 3 pins), server-controlled. Since 2026-12-07 (`ad142674`) the admin arranges the pins by hand (`pinOrder`, `sortPins()`); pinning, unpinning and reordering notify nobody — `src/components/admin/CLAUDE.md` → „Arranging the pins by hand".
- `events` — calendar events; all-day events store Europe/Berlin day bounds.
- `comments` — parent is `relevantPostId` ONLY, or `blogSlug` for blog comments (never both); 3000 chars.
- `listings`, `listingContacts` (hashes only, 90 d TTL), `listingAuditTrail` — marketplace.
- `news`, `savedNews`, `newsFeedback` (member feedback on fetched articles, one row per member per article), `savedPosts`, `postDrafts` (own collection on purpose, max 20 per member).
- `notifications` (one doc per recipient, 90 d TTL, purged with their content), `pushSubscriptions` (endpoint allowlist = SSRF guard).
- `flaggedContent` — moderation queue.
- Token collections: `passwordResetTokens`, `emailVerifyTokens`, `emailChangeTokens`, `accountDeletionTokens` (hash only, single use). `rateLimits` — fixed-window buckets.
- Caches: `chronikCache`, `kiezKontextCache`, `translationCache` (90 d), `landingCache` (1 h).
- `siteSettings` — small stored switches, one document per switch; today only `{ _id: 'snow' }` (the snow switch).
- Kiez data: `schillerkiez_demographics`, `schillerkiez_social`, `schillerkiez_reference`, `schillerkiez_air_log`, `schillerkiez_air_daily`.
- Once-only claim records: `blogAnnouncements`, `forumDigests`, `kiezBriefIssues`.

Rules that bite:
- **Client-visible user joins use ONE allowlist**: `PUBLIC_AUTHOR_PROJECTION` + `toPublicAuthor()` in `src/lib/publicAuthor.ts` — never `{ password: 0 }`. Author and seller identity is a read-time join, never stored.
- **A who-liked list (`likedBy`) never reaches a browser** (2026-11-25): posts, comments and events hand out `likes` + `likedByMe` only; list fetchers strip it from every item whatever `fields` the browser asks for. Rules, the comment like button and the like bell line: `src/components/forum/kiosk/CLAUDE.md` → „Likes on comments + the like bell line".
- **Never delete a row in prod** from `blogAnnouncements`, today's `forumDigests` or `kiezBriefIssues` — the announcement, digest or issue would go out again.
- `verified` is strict (`=== true`) and written server-side only (admin PATCH or the vouch step).
- Every delete path cascades comments (`deleteCommentsForPost()`) and ends with `purgeNotificationsFor()`.
- BLUME's „no measurement" is the NUMBER `-1`; the air log is station mc042 only, the substitute station is never logged.
- New code connects with `connectDB()`, never the default `clientPromise` export.

## Environment Variables
**Per-variable notes (what breaks when unset, where it is set, history): `docs/reference/environment-variables.md`.** Never print a value; names only. Names in `.env`:
- Auth: `AUTH_SECRET`, `AUTH_TRUST_HOST`, `NEXTAUTH_URL` (canonical origin; REQUIRED in prod, Production scope only), `JWT_SECRET` (fallback Auth.js secret — stays).
- Database: `MONGODB_URI` (db name in the path: prod `/mahalle`, dev + preview `/mahalle-dev`, demo `mahalle-dev-demo`).
- Media: `CLOUD_NAME` (not `CLOUDINARY_CLOUD_NAME`), `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.
- AI + content: `OPENAI_API_KEY`, `NEWSDATA_API_KEY`, `DEEPL_API_KEY`, `SAFE_BROWSING_API_KEY` (Production only).
- Cron: `CRON_SECRET`.
- Mail: `RESEND_API_KEY` (prod), `SENDING_FROM_EMAIL`, `SMTP_HOST`/`SMTP_PORT`/`SMTP_USER`/`SMTP_PASS` (local dev only), `RESEND_WEBHOOK_SECRET`, `ADMIN_ALERT_EMAIL` (removed from prod).
- Security: `CONTACT_IP_SALT` (fixed across deploys), `ALLOWED_ORIGINS`.
- Kiez import: `STATS_XLSX_URL`, `STATS_PERIOD`, `MSS_XLSX_URL`, `MSS_PERIOD`, `MSS_SDI_URL`, `MSS_BEZIRKE_XLSX_URL`.
- Sentry: `SENTRY_DSN`, `PUBLIC_SENTRY_DSN` (commented out locally on purpose), `SENTRY_AUTH_TOKEN` (read-scoped), `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_WEBHOOK_SECRET`, `PUBLIC_VERCEL_ENV`.
- Push: `VAPID_PRIVATE_KEY`, `PUBLIC_VAPID_PUBLIC_KEY` (one pair).
- Legal: `IMPRESSUM_STREET`, `IMPRESSUM_ZIP_CITY`.
- Alerts: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ADMIN_CHAT_ID`.
- Switches: `INVITES_PAUSED`, `DEMO_MODE` (demo branch only, never Production), `GOATCOUNTER_ENDPOINT`.

Rules that bite:
- Vercel injects env at DEPLOY time — a changed value needs a redeploy. Sensitive vars cannot be read back (`vercel env pull` returns `[SENSITIVE]`).
- `import.meta.env.X` compiles to a run-time read ONLY when X exists at build time; a variable absent at build is inlined as `undefined`. Read a late-added secret via `process.env` directly.
- Load `.env` with `node --env-file=.env`, never `source` (an unquoted `<…>` value stops the shell parse and echoes the line).

## Component Patterns
### Client-side islands
Everything interactive is a Svelte 5 island (`client:only="svelte"` for the orchestrators that read the URL or session on the client, `client:load` for the rest). The only React islands left are `ToastProvider.tsx` + `ConfirmDialog.tsx` (mounted by the layouts) and the `src/emails/*.tsx` templates (server-rendered with React Email). The old React wrapper pattern (`CalendarWrapper` → `CalendarContainer`, `ForumWrapper` → `ForumContainer`) is gone since the kiosk migrations.

### Forum patterns (List/Pagination, Performance/SSR, Post Images, Save/Bookmark, Search & Tag Filtering, Card Interactions)
See `src/components/forum/kiosk/CLAUDE.md` — full notes load when working in that subtree; the dated list of what it holds: `docs/reference/area-pointers.md` → „Forum patterns". Its sections by name: „Wide lead card" (`isWideLead()`, `src/lib/forum/feedLead.ts`), „Swipe-down closes both phone sheets" (the `dragToClose` action in `src/lib/sheet/` — a new bottom sheet reuses it), „Mentions" (`@handle`, `@admin`, the admin-only `@alle`; forum posts + comments only), „Kind change in edit mode" (`src/lib/forum/movePost.ts`). Site-wide search: `GET /api/search`, `src/lib/search/`, area file `src/components/search/CLAUDE.md`. The forum spans dirs (`src/pages/api/topics/*`, `src/lib/topicsQuery.ts`, `src/lib/forumQueryOptions.ts`); read the area file directly when working on those server-side pieces.

### Calendar (kiosk) patterns (live ticker, saved events, attendee profiles, moderation parity, ghosting, edit-path moderation, compose toast, report flow)
See `src/components/calendar/kiosk/CLAUDE.md` — full notes load when working in that subtree. **Nine categories and up to two per event since 2026-12-01 (`38bb4a68`):** optional `events.category2`, rules in `src/lib/calendar/categories.ts` (`eventCategories()`, never `CATEGORIES[ev.category]` directly) — section „Nine categories, up to two per event" there. **Grey days show their events since 2026-12-30 (`c4b06567`):** the events query covers the whole month grid (`getDefaultCalendarQueryOptions()`), `CalendarPageInner` keeps two lists (`gridEvents` for the grids, the day view and the week count; `events` = the month alone for the counts; the agenda lists the month plus the grey days after it, `eventInAgendaRange()`), and a click on a grey day changes the month — section „Grey days show their events" there. Spans `src/lib/calendar/*`, `src/lib/savedEventsQueries.ts`, `src/lib/userProfilesQueries.ts`, `src/pages/api/events/*`; read the area file directly when working on those.

### Marketplace patterns (kiosk: listings, contact relay, ownership lifecycle, freshness decay)
See `src/components/marketplace/kiosk/CLAUDE.md` — full notes load when working in that subtree. Spans `src/lib/listingActions.ts`, `src/lib/listingsQuery.ts`, `src/pages/api/listings/*`; read the area file directly when working on those server-side pieces. **Seller identity is a read-time join, never stored** (`populateSellers()`, allowlist projection); `GET /api/listings/[id]` goes through `fetchListingDetailForSSR` and answers `no-store` + `Vary: Cookie` — details in the area file. **Fourth listing kind `service` since 2026-12-21** (offers only, `priceUnit`, five service categories, photo optional, no delivery; shared rules in `src/lib/marketplace/kinds.ts`) — area file → „Service listings (2026-12-21)".

### Auth (kiosk) patterns (login + register front door)
See `src/components/auth/kiosk/CLAUDE.md` — full notes load when working in that subtree. Auth uses a dedicated `AuthLayout.astro` (not `KioskLayout` — no app nav on the logged-out door), ochre accent (`[data-page="auth"]`), and reuses the credentials backend untouched. All phases shipped (login, register, splash + KiezHeartbeat, forgot/reset, email-verify soft gate, rate limits, ban screen); audited 2026-09-10/11 (record in the area file). `/login` and `/register` bounce logged-in members to `/forum` like `/` does. Since 2026-09-18 the login page carries its own link-preview copy for shared members-only links (`loginCardCopy()`; first case: shared calendar events, deliberately without event data) — section „Link-preview card" there.

### Profile (kiosk) patterns (own profile, Plan A)
See `src/components/profile/kiosk/CLAUDE.md` — full notes load when working in that subtree. Spans `src/lib/profile/*`, `src/pages/api/profile/*`, `src/pages/api/users/{update,profiles}.ts`; read the area file directly when working on those server-side pieces. Ochre accent (shared with Auth); `/profile` is NOT redirect-protected — it renders its own logged-out state in-page (state §10) rather than bouncing through middleware. Plan A = own profile only; public profile (`/nachbarn/[handle]`), Chronik, and konto-change flows are Plan B.

### TanStack Query — optimistic updates (gotchas; Svelte Query today, learned on the React side)
- **Use real userId, not placeholders**: optimistic `setQueryData` that mutates `likedBy: [...ids, 'optimistic-user-id']` will not match the real user id in subsequent `.includes(user.id)` checks, so UI state (heart filled/unfilled) won't flip until server refetch. Pass the actual `user?.id` into the mutation. Worked example: `src/lib/forumMutations.ts`.
- **Don't stack `onSuccess` + `onSettled` invalidations** with `refetchType: 'all'` — the double refetch overwrites the optimistic state and causes visible flicker/delay. Canonical v5 pattern: `onMutate` does the optimistic write + snapshot, `onError` rolls back, `onSettled` runs a single `invalidateQueries`. Drop `onSuccess` entirely.

### Removed legacy surfaces
Removed on 2026-09-30 / 10-01 with the last React and dark-glass code: `Navbar.tsx`, `BaseLayout`, `QueryProvider`, `Pagination.tsx`, `PageHeader.astro`, `SplashScreen.astro`, `ReportModal.tsx`, the packages `motion` and `react-remove-scroll`, the `.glass-*` utilities and the low-perf device detector. Their recipes (heavy filters on a `::after`, the low-perf detector script, `RemoveScroll` for a future React modal) are in `docs/reference/removed-legacy.md`. What is live today:
- Calendar date-range selection lives in the kiosk calendar (`src/components/calendar/kiosk/CLAUDE.md`).
- Every pager is written inline in Svelte (marketplace, blog search, admin moderation): First/Prev/Next/Last + „Page X of Y · N items".
- Animation: CSS transitions, Svelte `transition:`, Web Animations API in `is:inline` scripts, Astro View Transitions; the Kiez dashboard reveals sections with the `use:reveal` action. Respect `prefers-reduced-motion`.
- **Svelte native `<dialog>` modals must call `lockPageScroll()`** (`src/lib/scrollLock.ts`) while open — `showModal()` makes the page inert but the document still scrolls. It locks `<html>` only (see the `overflow-x: clip` corollary below).

### Blog Tag Bar (Mobile)
See `src/components/blog/CLAUDE.md` — full notes load when working in that subtree.

### Global UI: Toasts & Confirm Dialogs
Full notes (kiosk skin, action button, time fill, the ClientRouter style fix, probes): `docs/reference/toasts-and-ladybird.md`. The rules:
- **Toasts**: `sonner` behind a `CustomEvent` bridge (`app:toast`); every call site uses the helpers in `src/utils/toast.ts` (`showToast(msg, { action: { label, onClick } })` renders a button in the toast).
- **Confirm**: `confirmAction(message, { title, confirmLabel, variant })` returns `Promise<boolean>` (`variant: 'danger'` = red button). It replaces every `window.confirm()`, locks page scroll while open, and its default labels follow the kiosk locale. Its title and buttons are empty in the page HTML and filled on open (2026-12-20, `8342e1bf`) — keep them empty.
- Both are mounted in `ToastProvider.tsx`, rendered by `KioskLayout` and `AdminLayout` ONLY: `LandingLayout` and `AuthLayout` have no toast host, a toast fired there shows nothing.
- sonner runs `unstyled: true` with the `.kiosk-toast*` classes in `global.css`. **Never use `::before`/`::after` on a sonner toast** (sonner owns both); the time fill is a background layer.
- **A library that injects CSS into `<head>` at import loses it on a ClientRouter navigation** — `ToastProvider.tsx` copies sonner's style into `newDocument.head` on `astro:before-swap`. Probe a toast's RECT and the host's computed `position`, never only its text.

### Page-change loader + the ladybird (2026-11-24, `fd3e45eb`)
`src/components/KioskLoader.astro`, mounted in `KioskLayout` ONLY (not admin, landing or auth): on every ClientRouter navigation the Mahalle ladybird walks on the spot while a small street slides past. Full notes (the three depths, the free zone on the street, probes, logo geometry, rejected trials): `docs/reference/toasts-and-ladybird.md`. The rules:
- **Never holds the page back**: starts on `astro:before-preparation`, ends on `astro:page-load`, shows for at least ~1.4 s (owner's wish).
- **Driven by `requestAnimationFrame` from ONE clock, not by CSS** (the router replaces `<body>` mid-walk). Direction follows the nav bar: `src/lib/loader/walkDirection.ts` — keep its section list equal to `FORUM_MATCH`/`CALENDAR_MATCH` and the nav order in `KioskNav.svelte`.
- **The same beetle sits** on the masthead logo (`KioskNav.svelte`; it lifts its wing cases once after a real page load and on hover, two spots there, three elsewhere), on the landing page (wordmark „M", the six miniature mastheads, „Mitmachen"), on login/register (logo disc, „anmelden", „Konto erstellen") and on the Kiez-Brief masthead logo. One motion helper: `src/lib/ladybird/motion.ts`.
- **Nowhere more without the owner's word („dont overdo it"). Button rule: the beetle stands only on the three doors INTO Mahalle** (Mitmachen, Anmelden, Konto erstellen) — never on other buttons.

### Cloudinary URL Optimization
- **Utility**: `src/utils/cloudinary.ts` exports `optimizeCloudinary(url)` — rewrites any Cloudinary URL to inject `f_auto,q_auto` (auto format + auto quality) for ~30-60% smaller transfers. No-op for non-Cloudinary URLs or URLs that already have those transforms.
- **Applied in**: `KioskAvatar.svelte`, `ForumPostCard.svelte`, `ForumPostDetail.svelte`, `ArticleImage.svelte`, `ListingLead.svelte`, `ListingImagePlaceholder.svelte`, `OwnerDraftsSection.svelte`, `DraftsPage.svelte`, `AdmQueueCard.svelte`, `LandingPage.svelte`. Apply anywhere you render user-uploaded Cloudinary images.

### `content-visibility: auto` for heavy card lists
Forum cards wear `[content-visibility:auto] [contain-intrinsic-size:400px]`. Offscreen cards skip layout, paint, AND filter passes — browser treats them as the intrinsic size until they enter the viewport. On a 12-card page with only 4 visible, 8 cards' `backdrop-filter` + SVG wobble never run. Layout jumps avoided via `contain-intrinsic-size` matching the real `h-[400px]`. Apply to any list where items have expensive filters/shadows AND fixed/predictable height. Don't use on items with unpredictable height — `contain-intrinsic-size` will mis-estimate and cause scrollbar jitter.

### Horizontal scroll-fade utility (peek + scroll shadow)
For a horizontally scrolling pill/chip row whose off-screen edge should fade: the CSS class `.kiosk-scroll-fade` (`global.css`) + the Svelte action `scrollFade` (`src/lib/scrollFade.ts`) — `<div use:scrollFade class="kiosk-scroll-fade no-scrollbar flex overflow-x-auto gap-2">` with `shrink-0` children. It disables itself when the host has no box (`lg:contents`); the mask fades the host's own borders too. Used by the forum TagBar and the calendar category rails. Full notes: `docs/reference/ui-helpers.md`.

## Color Palette
The project uses these CSS variables (defined in `global.css`):
- `--color-primary`: #4b9aaa (Teal)
- `--color-secondary`: #814256 (Wine/Burgundy)
- `--color-yellow`: #eccc6e (Yellow/Gold - main background)
- `--color-gray`: #aca89f (Gray/Beige)

When I say yellow, red, green, I always mean the default variants of the project.

### Masthead + bottom nav (kiosk chrome)
Both bars take the **section colour** (table below); Markt, Profil/Auth and pages without a `data-page` differ as listed there, the admin masthead is plum. Mechanism: every bar is COMPOSED on `<body>` in `tokens.css` from `--k-bar-lines`, `--k-bar-wash`, `--k-bar-shade` and the page's `--k-bar-tint`; a page only sets the tint, keyed off `<body data-page>`. Compose on `body`, not `:root` — a `var()` inside a custom property resolves where it is DECLARED. `KioskNav.svelte` reads `--k-bar` / `--k-bar-fg` and has no page knowledge. Frames (logo ring, DE/EN pill, search/bell/avatar discs) are paper on every bar. Bar height 54 px on phones / 67 px desktop; below `lg` the top bar hides on scroll down (it moves via `top`, never `transform`, and publishes `--k-mast-offset`). Full notes (every colour trial, hairlines, bevels): `docs/reference/kiosk-chrome.md` and `src/components/forum/kiosk/CLAUDE.md` → „Ochre masthead".

### Page inset + page width (kiosk)
Every main section's page-level wrappers use ONE side inset: **16 px on phones · 36 px from `md` · 40 px from `lg`** — `px-4 md:px-9 lg:px-10` (margins `mx-4 md:mx-9 lg:mx-10`). There is no shared wrapper component; copy the three classes. Every main section sits in ONE centred 1280 px column: forum on its `<main>`, Kiez-Daten on the orchestrator root, calendar / News / Markt via a plain `<div class="mx-auto w-full max-w-[1280px]">` around the island in the `.astro` page (a plain block — no transform/filter — so fixed and sticky children keep working). A new main section must bring the same wrapper. Deliberate exceptions and the measuring probes: `docs/reference/kiosk-chrome.md`.

### Page-accent rule (kiosk)
Each main page has its own accent color used for **kickers** (mono-uppercase eyebrows) and **carved-italic title accents**. The pairing:

| Page | Accent | Tailwind | Bars (masthead + bottom nav, 2026-09-22) |
|---|---|---|---|
| Forum | wine | `text-wine` (`#b23a5b`) | lighter burgundy `#95425d` (`--k-wine-deep`; `#814256` and `#a1415f` each held minutes on 09-22) |
| Calendar | teal | `text-teal` (`#3f8f9f`) | teal one tick calmer `#3f7e8a` (bars only, 09-22 15:00) |
| Admin | plum | `text-[#6f2f59]` via `--k-plum` | own plum masthead (AdminLayout) |
| Kiez-Daten | moss | `#6b8a4a` via `--k-moss` | moss |
| Blog | rust | `#a3552e` via `--k-rust` | rust |
| Marketplace | wine | shares the forum's wine deliberately | `#d68a1a` + paper text since 09-28 (was `#df9b2f` + ink text, 09-22); the `/search` page wears the same bar |
| Newsboard (Kurier) | ink | ink-only surface — its "newspaper" identity, no color accent | ink |
| Auth / Profile | ochre | `--k-ochre` | Profil: six-colour fade with ink edges (09-28); Auth has no masthead; other pages without a slug: ochre |

When migrating a surface into kiosk, swap kicker + italic-accent text to the page's color. **Don't touch:** live-now indicators, weekend day labels, required-field asterisks, compose step numbers (`01`, `02`, …), CTA wine-shadows, modal wine-shadows — those are semantic/sticker accents, not brand accent, and stay wine across all surfaces. **Exception since 2026-09-22 (user decision): the calendar's today indicator (the filled day-number disc + the „HEUTE" label) is teal, matching its section accent, since the calendar bars went teal** — every other surface's today-equivalent stays wine. **Exception since 2026-09-20 (user decision): the floating „+" button on phones takes the page colour** — forum wine, market a DARKER ochre `#b97a1a` with a paper plus since 2026-09-22 (user trial: plain ochre `#e8a53a` had no contrast for a paper plus and vanished against the ochre bottom bar), calendar teal, News ink (with the wine print shadow); all four surfaces have one now, see `src/components/forum/kiosk/CLAUDE.md` → „Floating „+" on phones".

## Common Errors to Avoid

### SSR Compatibility
- A library that touches browser globals at module load needs a dynamic import inside `onMount()` — a static import breaks SSR.
- The middleware skips `getSession()` on prerendered routes (`context.isPrerendered`); the kiosk `/blog` routes are SSR and go through `KioskLayout` like every other kiosk page.
- History (the removed `Navbar.tsx`, `BaseLayout`, `QueryProvider`): `docs/reference/astro-and-css-traps.md`.

### Astro Script + ViewTransitions
Full notes with the worked examples and probes: `docs/reference/astro-and-css-traps.md`. The rules:
- Module `<script>` tags run once and do NOT re-run on a ClientRouter navigation; `<script is:inline data-astro-rerun>` runs on every navigation; timing-critical code is always `is:inline`. `astro:before-swap` can change `e.newDocument` before it enters the live DOM.
- **`history.replaceState`/`pushState` must carry the router's state**: always `history.replaceState(history.state, '', url)` — an empty `{}` wipes the `index` the router reads on popstate. Worked example: `ForumIndexInner.svelte`.
- **A same-URL history entry without a hash makes the router refetch and swap the whole page on `popstate`.** For an overlay that „back" should close, push a hash entry through `navigate('#hash')` and consume it with `history.back()` on any other close path (worked example: `KioskNav.svelte`'s search modal). Still open on the market: back/forward between two filter entries swaps the whole page.
- **Scroll restore for `client:only` islands is your own job** (pattern: forum index — sessionStorage snapshot keyed by a per-document token, `history.state.index` and the pathname). Astro's DEV server mounts a second island in a hidden iframe: guard with `window.top === window.self`.
- **Production-build pass without Vercel**: `scratchpad/astro.config.preview.mjs` (`@astrojs/node`, standalone) + `astro build --config …` + `PORT=4655 node --env-file=.env dist/server/entry.mjs` — never `source` the env file.

### `position: sticky` + `overflow-x: hidden` interaction
Full notes (the March 2026 bug, the 2026-09-19 correction, probe): `docs/reference/astro-and-css-traps.md`. The rules:
- **Never `overflow-x: hidden` on `html` or `body`** — it turns the element into a scroll container and silently breaks every `position: sticky`. Use `overflow-x: clip`, with `hidden` as a fallback declaration FIRST. If sticky stops working, look for it on the ancestors.
- **A JS scroll lock sets `overflow: hidden` on `<html>` ONLY** (inline, saving the previous value): `body` alone locks nothing, and `body` + `html` makes the sticky masthead scroll away. Use `lockPageScroll()` (`src/lib/scrollLock.ts`). `AdmModalShell.svelte` is still body-only and locks nothing.

### `backdrop-filter` creates a containing block for `position: fixed` descendants
An element with `backdrop-filter`, `filter`, `transform`, `will-change`, `perspective` or `contain: paint/layout/strict` is the containing block for its `position: fixed` descendants: a modal inside it is placed relative to that element and lands off-screen („the modal doesn't open"). Never put one of these on an ancestor of a fixed overlay; a new wrapper with a blur needs a check of what its descendants can open. Full notes: `docs/reference/astro-and-css-traps.md`.

### Nested-island Svelte `<style>` blocks get orphaned in prod builds
A Svelte component imported ONLY through another Svelte island (never from an `.astro` file) loses its scoped `<style>` in production: fine in dev, green build, unstyled in prod. **Rule: a new styled `.svelte` component that is only reachable through another island gets its styles in `global.css` under a namespaced prefix (`.am-*`) from the start, or is prod-build-verified with the manifest check.** Diagnosis recipe: `docs/reference/astro-and-css-traps.md`.

### Platform notes (cold starts, visitor counting, Förderung page, database connect, uploads)
Full notes for all of them: `docs/reference/platform-notes.md`. The rules:
- **Cold starts are the CPU bill, not traffic.** `vite.ssr.noExternal` in `astro.config.mjs` bundles `@sentry/*`, `@opentelemetry/*`, `date-fns`, `jose`, `@auth/core` into the server chunks; the list is BUILD-ONLY (gated on `process.argv.includes('build')`) because in `astro dev` it broke every page. Before adding a package that ships hundreds of files, re-measure (`scratchpad/coldstart/`; runbook `docs/runbooks/cold-start-cpu.md`). After a config change that touches the module graph, start the dev server once and load a page.
- **Visitor counting (GoatCounter):** `src/components/GoatCounter.astro` in `KioskLayout`, `LandingLayout`, `AuthLayout` — never `AdminLayout`. It renders only with `GOATCOUNTER_ENDPOINT` set AND `VERCEL_ENV === 'production'` AND a non-admin session. Privacy shape: path only, `/nachbarn/<handle>` collapsed, no title, query string blanked, external referrer on the first view only. The script is PINNED since 2026-12-23 (`b3b567f9`): `count.v5.js` + integrity hash, and the wrapper narrows the screen data to the width (v5 would send height and pixel ratio too; the privacy page promises the width). A newer version = new file name + new hash + a re-read of what it sends. Probe `scratchpad/goatcounter/gc-probe-v5.cjs`. A stats card in the admin area is deferred, not built.
- **Response headers (`vercel.json`, 2026-12-23, `b3b567f9`):** `Referrer-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()` on every response, the demo included. A feature that needs camera, microphone or location must loosen that line; showing Mahalle or the demo inside a frame on another site needs the frame header changed. They do not exist on a local build — check on prod with `curl -sI`. There is NO Content-Security-Policy (Astro's own CSP does not support the `ClientRouter`); what a real one would have to allow was measured on 2026-12-31 (the CSP walk, `scratchpad/csp/walk.cjs`, result in the reference file) — a report endpoint on prod was rejected for now.
- **Fonts are self-hosted since 2026-12-31 (`94de9bff`):** files in `src/assets/fonts/`, rules in `src/styles/fonts.css`, imported by `global.css`. Never an `@import` or `<link>` to Google Fonts again (every page view contacted Google until then). A new family or weight = new files there. Check: `scratchpad/csp/fonts-check.cjs`.
- **`/_astro/*` is cached for a year (`vercel.json`, 2026-12-31, `06c35776`):** `Cache-Control: public, max-age=31536000, immutable` — those names carry a content hash. A file WITHOUT a hash in its name must never be served from `/_astro/`.
- **New-year confetti + snowfall (2027-01-01, `98d10342`), members only:** `NewYearConfetti.astro` (1–6 January, `showNewYearConfetti()` in `src/lib/seasonal/newYear.ts`) and `NewYearSnow.astro` (1–31 January, OR, since `9f5e020f`, the admin's switch on `/admin/schnee`, which wins in both directions and always carries its last day — rules `src/lib/seasonal/snow.ts`, storage `siteSettings` via `snowSwitch.ts`, kept in memory 5 minutes per instance). Both are decided on the server in Berlin days and rendered by `KioskLayout` only. **Neither component is deleted** (owner, 2027-01-01: the confetti is used again next year, the snow comes back by the switch). Rules for any such effect: its canvas hangs on `<html>` (the router replaces `<body>`) with `pointer-events: none`, it never runs for a visitor, the demo, the print page or under reduced motion, and a whole-visit effect stops in a background tab and where a member writes. Reference file → „New-year confetti + snowfall" and „The snow has its own calendar and an admin switch".
- **`/foerderung`** is the public transparency page (German only, indexable): a new funder gets a line with date, sum, period and precisely WHAT was funded; institution logos appear ONLY on that page, the footers stay a link word. The Sylff Association logo sits under its block since 2026-11-22 (their file, unchanged; their usage rules are in the reference file).
- **First database connect:** `connectDB()` retries the initial connect once (`src/lib/mongoRetry.ts`); never filter those errors out of Sentry. New code always uses `connectDB()`, never the default `clientPromise` export (it stays rejected for the life of an instance after one failed connect).
- **Uploads vs Vercel's 4.5 MB body cap:** every picker runs its file through `shrinkForUpload()` (`src/lib/images/shrinkImage.ts`); all image routes cap at `UPLOAD_MAX_BYTES` (4 MB). A new upload path must do both and refuse with `compose.error.imageTooLarge`.

### Server-only modules bleeding into client bundles
A file imported from both server code (`.astro` frontmatter, `/api/*`) and a client island must be **dependency-pure** — constants, types, pure functions. One transitive import of `mongodb`, `fs` or `auth-astro/server` pulls it into the browser chunk, which then fails silently: the island never mounts and `pnpm build` stays green. Split shared constants into their own file (`src/lib/forumQueryOptions.ts` beside `src/lib/topicsQuery.ts`) and **load the page in a browser after any SSR-touching change**. Full notes: `docs/reference/astro-and-css-traps.md`.

### Cross-site form check lives in the middleware (2026-10-03)
Astro's `security.checkOrigin` is OFF in `astro.config.mjs`; the same rule runs in `src/middleware.ts` via `isCrossSiteForm()` (`src/lib/security/crossSiteForm.ts`, tested) with ONE exempt exact path, `/api/newsletter/unsubscribe`: Gmail/Yahoo POST the RFC 8058 one-click unsubscribe as a form without our Origin. Never re-enable Astro's check while that exemption is needed (it runs before the middleware and has no exemption list). The session cookie is SameSite=Lax, so cross-site form POSTs carry no session anyway. The check sits ABOVE the static-asset skip (`/_image`, `/favicon`, dotted paths), so it covers exactly what Astro's did. A bodiless `curl -X POST` without a content type is refused too — cron workflows use GET.

### Sticky bottom bars + `KioskLayout` footer math
See `src/components/forum/kiosk/CLAUDE.md` — full notes load when working in that subtree (rule of thumb: don't add a big spacer above sticky bars on kiosk pages — the `KioskFooter` already provides clearance).

## UI Verification (playwright-cli)

`@playwright/cli` (Microsoft; not the old deprecated `playwright-cli` package) is installed globally for browser checks without screenshots from the owner. Full notes (install, workspace files, auth options): `docs/reference/ui-helpers.md`.
- `playwright-cli open <url>` writes a YAML snapshot to `.playwright-cli/`; its `[ref=eN]` refs work with `click`, `fill`, `type`, `hover`. Always `playwright-cli close` at the end — daemons survive.
- `client:only` islands are still empty in the first snapshot: snapshot again after a delay or `wait-for` a post-hydration selector.
- Gated routes (`/admin/*`, compose pages) redirect to `/login`; never put credentials in the chat.
- Use it whenever the owner reports a visual issue or after a UI change, before declaring done.

## Error Monitoring (Sentry)
Full notes: `docs/reference/error-monitoring.md`; runbook `docs/runbooks/sentry-smoke.md`. The rules:
- **Errors only** (`@sentry/astro`, no tracing, no replay, `sendDefaultPii: false`, EU org); the free tier's 5k errors a month is the whole budget.
- **Server request-error capture lives in `src/middleware.ts`**, not the SDK's auto-middleware: a side-effect `import '../sentry.server.config'` (cold API-only instances are otherwise uninitialised) and `captureException` + `await Sentry.flush(2000)` + rethrow inside the request window (Vercel freezes the function when the response leaves). Never simplify either piece away.
- **Filters:** the server `beforeSend` drops OpenAI rate-limit noise, `AbortError`, transient Mongo network timeouts and every `development` event (preview + production still report). The client filter is `isClientNoise()` (`src/lib/sentry/clientNoise.ts`) — keep it narrow, never add a pattern for something a member could see.
- **Silent degradation must alert:** a code path that swallows a provider failure emits `Sentry.captureMessage` with a STATIC message (the variable reason in `extra`) + `await Sentry.flush(2000)`. Resolve an outage issue after fixing it, so the next outage re-alerts.
- **Blind spot 1 — callers outside the app** (GitHub-Actions crons, webhooks): they can fail without one Sentry event. After ANY change to origins, domains, redirects or auth headers, re-verify every external caller by hand (`gh run list --workflow=<name>`); prefer a data-freshness watchdog (`checkAirLoggerFreshness()` is the worked example).
- **Blind spot 2 — a wrong STATUS CODE on our own routes:** `scripts/smoke-auth.mjs` runs against prod every 30 min (`.github/workflows/smoke-auth.yml`, Telegram on failure). Since 2026-12-30 the clock is cron-job.org, which starts the calling workflow in the small repo `atakee72/mahalle-smoke` (its token reaches that repo only; token ends 2027-11-30); GitHub's own schedule stays as the fallback and starts only about 4 times a day (measured 2026-12-21 → 28; the air logger had the same fate and moved to the Vercel Schedule `log-air` in `vercel.json` on 2026-12-29; `docs/reference/error-monitoring.md` → „The 30-minute schedules run about four times a day"), and the four auth forms report an unexpected server answer as ONE static message (`reportUnexpectedAuth()`).
- **Both Sentry configs scrub URLs** (`src/lib/sentry/scrubUrl.ts`): four pages carry single-use tokens in their query string.
- Widget: `AdmErrorsCard.svelte` on `/admin/moderation` via `GET /api/admin/errors`. `SENTRY_AUTH_TOKEN` is read-scoped (resolve issues in the Sentry UI or through the Sentry MCP).

## Secret Scanning
- **Pre-commit**: `.husky/pre-commit` runs `gitleaks protect --staged` on every commit. Falls back to a warning (exit 0) if gitleaks isn't installed locally, so collaborators without it aren't blocked.
- **CI safety net**: `.github/workflows/gitleaks.yml` runs `gitleaks/gitleaks-action@v3` on push to `main` and on PRs — catches anything that bypassed the local hook.
- **GitGuardian mails („internal secret incidents … Generic Password")** are a third scanner on the public repo, not ours. On 2026-10-02 it reported 7 incidents on `31ea3889`: the made-up sample passwords in `src/lib/auth/passwordRule.test.ts` — a false positive (verified: the dev test password is not in the commit). Before dismissing such a mail, read the named commit and compare against the real secrets by COUNT only (`grep -c -F -f <secret file>`), never by printing. Mark them „false positive / test credential" in the GitGuardian dashboard.
- **Whitelist**: `.gitleaksignore` lists historical findings accepted as residual risk (fingerprint format `<sha>:<file>:<rule>:<line>`). Add new entries only after a deliberate decision; each line silences a real finding.

## Repo identity & code backup
Full notes (rename history, the stale-lock story, the „if the repo ever goes private" checklist): `docs/reference/ci-and-tooling.md` → „Repo identity & code backup".
- **GitHub repo**: `atakee72/mahalle-digital`, kept **public** by decision (the Impressum and the manifest blog post link to it). The local folder name was deliberately NOT renamed.
- **Off-site code backup**: `.husky/pre-push` writes ONE git bundle to the Dropbox backup folder on every push (restore: `git clone <bundle>`). Read the push output — „backup: WARN" means no backup was written. `.env` is the one file no backup covers.
- Before the repo goes private, read the checklist in the reference file (Actions minutes, Impressum sentence, `MANIFESTO.md`).

## License
PolyForm Noncommercial 1.0.0 — see `LICENSE`. Free for noncommercial use; commercial use requires a separate license from the author.
