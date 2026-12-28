# Auth (kiosk) notes

**2026-11-02 (`56ea4c30`) — `EmailBounceBanner.svelte`:** mounted by `KioskLayout` for every session after `SuspendedBanner`; its own fetch of `GET /api/auth/account-status` (now `{ banned, emailBounced }` from ONE `findOne`), NO sessionStorage cache (the ban banner caches a negative answer for the session — a bounce must show on the next page load), not dismissable, „Zum Profil →". Shown only for a Permanent bounce stamp (`users.emailBounce`), never for a spam complaint. `src/lib/auth/emailChange.ts`'s confirm step unsets the stamp and, with the filter `'newsletterOff.via': 'bounce'`, restores the Kiez-Brief the bounce had switched off. Copy `auth.bounce.*` kept by the owner 2026-11-05 („keep all"). Rules + data: root CLAUDE.md → `users` and „Outgoing Email" → „Bounce webhook".

Loaded when working in `src/components/auth/kiosk/`. The login + register front
door, migrated to the Editorial Kiosk system (Phase 1, June 2026). Plan:
`docs/superpowers/plans/2026-06-26-auth-kiosk-redesign-phase1.md`.

## Layout — AuthLayout, NOT KioskLayout
Auth pages use `src/layouts/AuthLayout.astro` (sibling to KioskLayout). KioskLayout
hardcodes the full app `KioskNav` (Forum/Calendar/… links), which is wrong on a
logged-out front door. AuthLayout gives the same `.k-paper-bg` grain + tokens +
`data-page="auth"` but only a slim masthead (monogram + wordmark + region +
`AuthLangToggle`). No KioskNav, no bottom mobile nav, no KioskFooter.

## Accent = ochre
`tokens.css` sets `[data-page="auth"] { --k-accent: var(--k-ochre); }` (#e8a53a) —
the one primary hue no other surface claims. The handoff's `tokens-auth.css` (old
`--ink`/`--carved-accent` naming) was NOT imported; the accent is wired via the
established `--k-*` page-accent pattern instead.

## Pieces
- `AuthLayout.astro` — shell + masthead.
- `AuthLangToggle.svelte` — DE/EN pills → `setLocale` (existing `kiosk-i18n` store).
- `primitives/` — `AuthField` (input + error/hint/show-toggle/success), `AuthPrimaryBtn`
  (ink fill + ochre print shadow + spinner), `AuthBanner` (warn/danger/success/info),
  `AuthStrength` (4-segment pw meter).
- `AuthLoginInner.svelte` / `AuthRegisterInner.svelte` — orchestrators, mounted
  `client:only="svelte"` on `/login` + `/register`.

## Backend reused untouched
Login → `signIn('credentials', { redirect:false })`; register → `POST /api/auth/register`

**Gate hint (2026-09-11)**: when the middleware bounces a logged-out visitor
here with `?redirect=<path>`, `AuthLoginInner` shows an ochre strap under the
title naming the destination („Bitte melde dich an, um zum Kalender zu
kommen.") — prefix map `DEST_KEYS` in the island, labels `auth.login.dest.*`,
unknown paths fall back to `auth.login.hintGeneric`. Runs through
`safeInternalPath` first, so an escaped origin shows nothing. Hidden while the
signed-out strap or the success banner is up.
({name,email,password}) then auto-login. Client validation reuses `LoginSchema` +
a local password scorer (the form's own checks: min 8 + upper/lower/digit). No
changes to `auth.config.ts` or `register.ts`.

## Anti-enumeration
Login shows ONE generic error ("E-Mail oder Passwort stimmt nicht.") for both
wrong-password and unknown-email. Never distinguish them externally.

## Phase 2A — Splash + KiezHeartbeat (shipped, 2026-06-27)

Frontend-only, no backend. Both live in `AuthLayout` (login/register only).

- **`KiezHeartbeat.svelte`** — ambient "live im Kiez" strip in the AuthLayout footer
  (`client:load`). Pulse dot keyframe is reduced-motion-gated. It is ambient, not
  load-bearing — never throws, never blocks paint. **Phones since 2026-10-28 (`035664d1`):**
  below 640 px the pill wraps WHOLE segments onto a second centred line (`.kh-seg`
  `white-space: nowrap`, `.kh` `flex-wrap`, dividers hidden, max width = screen − 32 px) —
  until then the one-row pill overflowed a 390 px screen and every label broke inside its
  segment („LIVE IM / KIEZ"). Styles are classes now (the inline styles could not be
  overridden by a media query); the `compact` prop only sets the desktop custom properties.
  - **Refit for the Aug 2026 landing release**: the per-surface list APIs
    (`/api/events`, `/api/news`, …) went login-gated, so the original three-GET
    fetch would 401 for logged-out visitors on exactly the page that needs it
    most. `KiezHeartbeat` now makes a SINGLE public aggregate fetch to
    `GET /api/kiez-heartbeat` (the same source that backs the landing page's
    heartbeat strip, `src/lib/landing.ts`'s `getLandingData()`) with the same
    3s-abort + per-segment graceful-omission contract. Segment semantics
    changed with the source: `posts` is forum items (topics + announcements +
    recommendations) created in the **current ISO week** (not "today"), and
    `events` is events on the **coming weekend** (not "today") — read the
    response's `rows[].kind` (`'air' | 'forum' | 'events' | 'kurier'`) and map
    `forum`→posts, `events`→events, `air`→air (only when `!row.mute`).
- **`KioskSplash.astro`** — once-per-session splash overlay on the auth front door.
  Reuses `SplashScreen.astro`'s proven logic (`/LogoVideo.mp4`, dual-gate dismiss =
  video-ended AND window-load, 4s safety timeout) but paper-skinned for kiosk. Gate =
  `sessionStorage['mahalle-splash-shown']` (the key the global SplashScreen shared
  until that component was removed on 2026-09-30), so it is once per session. `prefers-reduced-motion` (or video-can't-play)
  → skip the video and show the CSS carve-in reveal fallback (ochre monogram + wordmark
  + tagline). Scoped to AuthLayout; extending to `KioskLayout` (the deferred "Kiosk
  variant TBD") is a future follow-up, not done here. (The old co-mount gotcha with
  the global `SplashScreen.astro` ended when that file was removed on 2026-09-30.)

Rate-limit (state 05) shipped — see the Rate-limit / hardening section.

## Forgot / reset password (shipped, 2026-06-27)

Net-new secure backend, kiosk front-end. Reuses the existing Resend + `src/emails/`
react-email pattern.

- **Token lib** `src/lib/auth/passwordReset.ts` (SERVER-ONLY): `createPasswordResetToken`
  (single-use, 30-min, latest-wins + 60s resend guard, returns RAW token),
  `findValidResetToken` (read-only, for the SSR page check), `resetPasswordWithToken`
  (atomic `findOneAndUpdate` claim → bcrypt-12 rewrite of `users.password`). Tokens are
  stored ONLY as `sha256(raw)` in the new **`passwordResetTokens`** collection
  (`{ tokenHash, userId, expiresAt, usedAt, createdAt }`); the raw token lives only in
  the emailed link.
- **Email** `src/lib/auth/sendResetEmail.ts` + `src/emails/PasswordResetEmail.tsx`.
  Reset link is built from the trusted `NEXTAUTH_URL` (not request Host header) and fails
  closed in production if unset (CWE-640 host-header-injection protection). Dev-log fallback:
  when no mail transport is configured (`isMailerConfigured()` in `src/lib/email/mailer.ts`
  — SMTP or Resend) it `console.log`s the link instead of sending (so the flow is testable
  in dev) — read the dev server stdout to get the link.
- **Endpoints**: `POST /api/auth/forgot-password` (ALWAYS generic 200 — anti-enumeration;
  issues token + sends/logs link for real users only); `POST /api/auth/reset-password`
  (`ResetPasswordSchema` validation; generic `invalid_or_expired` for bad/expired/used
  tokens). Does NOT touch `emailVerified` (that's the verify plan).
- **Pages**: `/forgot-password` (`AuthForgotInner` request→sent, anti-enum identical
  confirm) and `/reset-password?token=…` (`reset-password.astro` SSR-validates the token
  → `AuthResetInner` reset→done, or a hardcoded-DE "invalid link" card). The Phase-1 login
  "Passwort vergessen?" link now resolves.

## Email verify — soft gate (shipped, 2026-07-03)

SOFT gate: login and all features work unverified — verification only drives
the nag surfaces. Mirrors the forgot-password stack.

- **Token lib** `src/lib/auth/emailVerify.ts` (SERVER-ONLY): `createEmailVerifyToken`
  (single-use, **24h** TTL, latest-wins + 60s resend guard, returns RAW token),
  `findValidVerifyToken` (read-only, SSR page check), `verifyEmailWithToken`
  (atomic claim → sets `users.emailVerified: true`, rollback on write failure).
  Tokens stored ONLY as `sha256(raw)` in **`emailVerifyTokens`**
  (`{ tokenHash, userId, expiresAt, usedAt, createdAt }`).
- **Base URL**: emailed links use `getTrustedBaseUrl()` from `src/lib/auth/baseUrl.ts`
  (extracted from forgot-password; NEXTAUTH_URL, prod fail-closed, CWE-640).
- **Email** `src/lib/auth/sendVerifyEmail.ts` + `src/emails/VerifyEmail.tsx`;
  dev-log fallback when no mail transport is configured (`isMailerConfigured()`,
  `src/lib/email/mailer.ts`) — link in dev-server stdout.
- **Endpoints**: `POST /api/auth/verify-email` ({token}, sessionless — link may open
  in another browser; POST-not-GET so scanner prefetches can't burn tokens);
  `POST /api/auth/resend-verification` (session-gated own-account, 429 on 60s guard);
  `GET /api/auth/verification-status` (session-gated LIVE DB read — beats stale JWT).
- **Page** `/verify-email` (`AuthVerifyInner`): no token → "sent" card (session
  required, redirects `/login`; already-verified redirects `/`); `?token=` →
  SSR read-only validate, island auto-POSTs to consume → confirmed card →
  redirect `/` (or `/login` if sessionless). Invalid/expired → resend (if logged
  in) or login CTA. Register now lands here after auto-login.
- **Session flag**: `emailVerified` propagates `authorize → jwt → session` (like
  `role`; augmentation in `src/types/next-auth.d.ts` — `User` side is
  `boolean | Date | null` to stay assignable from AdapterUser). **Stale-JWT
  gotcha**: the flag snapshots at login; anything that must be CURRENT reads
  `/api/auth/verification-status`, not the session.
- **Banner** `VerifyEmailBanner.svelte`, mounted in `KioskLayout` for sessions
  with `emailVerified !== true`. Hidden until a live status check confirms
  unverified; dismiss = `sessionStorage['mahalle-verify-banner-dismissed']`
  (per browser session). Design deviations from the mock: 24h copy (not 30 min),
  no "E-Mail ändern" button (email-change feature doesn't exist).
- Existing `emailVerified: false` users got NO email blast — banner + self-resend only.

## Rate-limit / hardening — state 05 (shipped, 2026-07-04)

Fixed-window limiter in `src/lib/auth/rateLimit.ts` (SERVER-ONLY) over the
**`rateLimits`** collection (`{ key: '<baseKey>#<windowId>', baseKey, count,
expiresAt }`, TTL-cleaned; indexes via `pnpm tsx scripts/create-auth-indexes.ts`
— run against prod at deploy). IPs stored only as sha256(ip + CONTACT_IP_SALT)
truncated to 32 chars (same salt as the contact relay).

- **Login lockout (state 05)**: 5 failed attempts / 15 min per lowercased
  email, enforced INSIDE `authorize()` (peek before bcrypt, consume on fail,
  clear on success). Applies to unknown emails identically — no enumeration.
  While locked even the correct password is refused. UI: `AuthLoginInner`
  asks peek-only `POST /api/auth/login-status` after a failed signIn and
  shows the danger banner + m:ss countdown + disabled fields.
- **forgot-password**: 20/h per IP + 3/h per email, SILENT (still generic 200,
  send skipped). Also bounds the CWE-208 timing side-channel. Lookup now
  collation-insensitive (strength 2).
- **register**: 40/h per IP + 3/h per email → 429 (`auth.err.tooMany` in the
  UI; since 2026-09-28 `auth.err.tooManyIn` „in etwa {min} Minuten" when the
  body carries `retryAfterSec` — DRAFT copy, his wording open). IP gate placed
  BEFORE the OpenAI profanity check (cost guard); **the email gate moved on
  2026-09-28 to AFTER `checkNameProfanity()`, right before the duplicate-email
  lookup** — a restaurant owner had three names refused (GPT labelled „Berlin
  Cigkofte" an advert, see root CLAUDE.md „Username validation") and the fourth
  try hit the hour-long e-mail lock; the bucket still caps duplicate-e-mail
  probing. **IP gates are ROOM-sized since
  2026-09-14** (Schillermarkt stand prep): a tablet doing assisted signups, a
  phone hotspot or a venue Wi-Fi is ONE public IP, and the old 5/h refused
  the sixth neighbour of the hour. The per-email bucket is the per-person
  brake. New emails stored lowercase; duplicate check collation-insensitive.
- **resend-verification**: ALLOWED_ORIGINS CSRF origin guard (contact-relay
  pattern, skipped when unset) + 10/h per user cap on top of the 60s guard.
- **Not limited**: `POST /api/auth/verify-email` — 256-bit random tokens make
  brute force infeasible; a limiter would only add a DoS lever.
- **Login/register failure detection** probes `/api/auth/session` after
  `signIn()` — auth-astro's `signIn` (redirect:false) returns a raw Response
  with no `.error`; never reintroduce a `result?.error` check.
- **Known limit of the anti-enum posture**: `register`'s 409-on-taken-email is
  an unavoidable account-existence oracle (inherent to signup UX) — bounded by
  the 40/h/IP + 3/h/email throttles. Login/forgot-password stay fully generic.

## Ban enforcement — 3-strike Sperre (shipped, 2026-07-09)

`isBanned: true` (set by the moderation strike system) is now ENFORCED:

- **Login**: `authorize()` refuses banned accounts even with the correct
  password (no session). Prove-then-tell signal: after bcrypt success it
  drops a `banflag:<email>` marker (rateLimits collection, 5-min window,
  `BAN_FLAG_WINDOW_MS`); the peek-only `login-status` endpoint returns
  `banned: true` while the marker lives, and `AuthLoginInner` swaps the
  card for the „Konto gesperrt" screen (danger top-rule + roundel +
  moderation contact). No new enumeration oracle: only a proven password
  can set the flag. Accepted residual: third parties polling login-status
  for that email inside the 5-min window see the flag too.
- **Writes**: `rejectIfBanned(userId)` in `src/lib/auth/banGuard.ts`
  (SERVER-ONLY — never import from islands) guards all public-facing write
  APIs — since 2026-09-30 the 22 member create/edit/upload/draft/submit/report/move
  routes reach it through `requireMemberSession()` (`src/lib/auth.ts`, root
  CLAUDE.md „API Routes"); the profile routes, likes, bump/status and drafts
  still call it by hand. Since 2026-09-30 the six self-delete routes
  (topics/announcements/recommendations/events/comments/listings) go through
  the same helper — a ban is read-only, deletes included (user decision
  09-30, reversing the launch rule below). Still NOT ban-gated on purpose:
  `listings/[id]/save` (a bookmark), `my-listings` (a GET), `posts/drafts/[id]`
  DELETE (private draft cleanup) — a banned member's LISTING draft, deleted
  through `listings/delete/[id]`, is the one asymmetry. It guards (content create/edit, comments, likes, RSVP, uploads, listings
  lifecycle, news submit, reports, profile update) with
  403 `{ error: 'account_banned' }`. LIVE DB read every time — the JWT
  snapshots at login and bans happen mid-session. Deliberately NOT
  guarded: bookmarks/saves, view counters,
  and the anonymous listing contact relay (no session identity to check;
  IP-hash rate limits bound abuse).
- **Session UX**: `SuspendedBanner.svelte` (KioskLayout, above
  VerifyEmailBanner) live-checks `GET /api/auth/account-status` and shows
  the non-dismissible danger banner. Negative results are cached in
  sessionStorage (`mahalle-ban-checked-ok`) so the check runs once per
  browser session; a banned result is never cached.
- **Compose pages**: SSR frontmatter gate redirects banned users to `/`.
  (Design's inline DEAKTIVIERT composer state deferred — server 403s are
  the enforcement.)
- **Un-ban**: manual DB flip (`isBanned: false`) — admin UI is future work.
- **Known gap (accepted 2026-07-09)**: `/api/admin/*` write endpoints gate on
  `role === 'admin'` only, not `isBanned` — a striked-to-ban admin would keep
  admin powers (auto-ban never demotes `role`). Narrow by construction
  (admins are trusted superusers); revisit when the admin moderation
  redesign touches these endpoints.

## Display name rule, protected names, handle choice (2026-09-21)
Started from a member question („is there a uniqueness check for user names?" — no, and there should not be one: two real Petras exist). What signup does now, in this order, all BEFORE any OpenAI call: clean the name (`cleanDisplayName`: whitespace collapsed, control + format characters stripped, NFC) → `isValidDisplayName` (2–30, letters of any script, digits, space, `. ' ’ - _ /` (the slash since the evening of 09-21, user decision — organisations write their names that way, e.g. „STK Schillerpromenade/Neukölln“; first and last character stay letter/digit); 400 `name_invalid`) → both rate limits → `isProtectedName` / `isAdminLookalike` (400 `name_protected`) → optional `handle` (`normalizeChosenHandle` → `chosenHandleProblem`: 400 `handle_invalid` / `handle_reserved`; taken → **409 `handle_taken`**) → profanity on handle and name. Until that day signup checked only „not empty + profanity": a direct call could register any length, emoji, markup or line breaks, and the profile's stricter regex would have refused „Petra M." and „O'Neill" had it simply been copied over.
- **409 is ambiguous now**: e-mail taken AND handle taken. `AuthRegisterInner` reads the machine code first and only then falls back to „e-mail taken".
- A CHOSEN handle gets one insert attempt and no suffix (lost race → `handle_taken`); the automatic base is never a reserved word (a member called „Forum" gets `@nachbar…`). `handleChosen: true` marks a choice (removed by the tombstone). Existing members cannot change their handle — deliberate; a user-run script covers single cases. `ensureHandle()` / `scripts/backfill-user-handles.ts` (legacy, writes immediately, would also mint handles for TOMBSTONES — do not run it as is) do not know the reserved list; prod had 0 members without a handle on 09-21.
- The form shows the automatic handle as the placeholder of the optional field (`slugifyHandle(cleanName)`), hint „einmalig wählbar". Copy keys: `auth.register.handle*`, `auth.err.handle*`, `auth.err.nameInvalid`, `auth.err.nameProtected` (proposed wording — the user words copy himself).
- Accepted: a signup attempt reveals whether a handle exists (bounded by 40/h per IP, 3/h per e-mail).
- Tests: `npx tsx --test src/lib/profile/nameRules.test.ts src/lib/profile/handleChoice.test.ts`. Probes (dev): `scratchpad/e2e-handle-choice.mts` (9), `scratchpad/e2e-protected-names.mts` (6), `scratchpad/audit-names-handles.mts` (READ-ONLY, `--prod` switches the db path inside node; prod 09-21: 37 members, all with a handle, one name outside the rule — „STK Schillerpromenade/Neukölln", the slash — and one identical-name pair).

## Personal invitation links (2026-10-07)
Every eligible member has ONE permanent invitation code (`users.inviteCode`); the link `/register?invite=<code>` opens the signup door with the inviter named, and the new account records `invitedBy` (the inviter's raw `_id`) + `invitedAt`. That row is the ONLY record of a redemption — the member's budget (5 per rolling 30 days), the admin's invite tree and „über deinen Link dabei" all read it. Owner decisions (2026-10-07, after research — Lobste.rs' visible invite tree, Gmail/Clubhouse's earned small quotas): permanent link + rolling cap (a link that expires would kill printed QR cards), invites earned (confirmed address AND 7 days of membership, `INVITE_MIN_AGE_DAYS`), invite ≠ shortcut (invitees still verify and still pass moderation), revocable (member renews, admin pauses), the open door stays (plain registration unchanged), and **Mahalle never sends the invitation** — the member shares the link from their own apps (share sheet, `mailto:` into their own mail program, clipboard, QR); BGH I ZR 208/12 is the reason, and we never see the recipient's address.
- **Rules** are the dependency-pure `src/lib/invites/inviteRules.ts` (tests `inviteRules.test.ts`): `normalizeInviteCode` (10 lowercase alnum), `codeFromBytes` over an alphabet without i/l/o/0/1, `inviterBlock(user, now, pausedAll)` → `'anonymized' | 'banned' | 'paused_all' | 'paused' | 'unverified' | 'too_new' | null` (strongest reason first), `inviteBudget(redeemedAt[], now)` → `{ used, left, nextFreeAt }`, `inviteUrl`, `inviteMailto` (RFC 6068: CRLF + percent-encoding, no recipient). **Store** is `src/lib/invites/invites.ts` (server-only): `getInviteState` (mints the code on the first ELIGIBLE read — a blocked member gets `code: null`, nothing is minted or revealed), `regenerateInviteCode`, `resolveInvite(db, code)` → `{ ok, inviter } | { ok: false, reason: 'invalid' | 'blocked' | 'exhausted' }`, `invitesPausedAll()` (env `INVITES_PAUSED=1`). QR = the Steckbrief recipe (`qrcode` → SVG of OUR url).
- **Register page** (`register.astro`) resolves `?invite=` server-side and hands `AuthRegisterInner` a `RegisterInvite` (`registerInvite.ts`): valid → info banner „Eingeladen von {name}" (`[data-register-invite="ok"]`), the code rides in the POST; invalid/blocked/exhausted → warn banner „gilt nicht mehr … trotzdem anmelden" (`[data-register-invite="dead"]`), the form posts WITHOUT a code. The page waits at most 2.5 s for the lookup; a slow or failed lookup keeps the code in the form WITHOUT a banner and the route decides on submit (never a 500 on the door, never a silently dropped code). The budget's `nextFreeAt` is the moment the member is back under the cap. **Route** (`register.ts`): `inviteCode` is optional; a supplied code is checked right after `connectDB()` (before any OpenAI call) and refused with 400 `invite_invalid` — never silently dropped, the inviter counts on being named; the form then shows the dead banner, drops the code and the member's SECOND click registers plainly (probe C8/C9). The insert adds `invitedBy` + `invitedAt`; the `member_new` Telegram line names the inviter.
- **Link preview of a shared invitation (2026-10-19, `ff45ef5c`):** `register.astro` passes `AuthLayout` a `card` for a live `?invite=` (title „Du bist eingeladen | Mahalle", one sentence about Mahalle, and the SQUARE `public/og-invite.png` 1200×1200 — a key with a rust tag, built from `scratchpad/invite-card/card.html`; chat apps crop the wide default og-image to a square thumbnail, which had cut the wordmark to „halle" in WhatsApp). `AuthLayout.card` gained `image/imageWidth/imageHeight/imageAlt` → `SeoHead`. Deliberately WITHOUT the inviter's name: WhatsApp/Signal/LinkedIn crawlers cache whatever they fetch. A dead or malformed link keeps the plain register card (it must not promise an invitation). Copy claims kept to what the code does („Forum, Kalender, Markt", „ohne Werbung, ohne Datenhandel" — a first draft said „Mitglieder nur aus dem Kiez", which nothing enforces). Chat apps cache a preview per URL, so a link shared before that day may show the old card for a while. Probe recipe (dev db): insert a user with `emailVerified: true`, `createdAt` 30 days back and a 10-character `inviteCode` (a 13-character probe code is „dead" by format — cost one round), curl the og tags on the local build, delete the user.
- **The inviter's name is shown to whoever opens the link** (display names are member-visible anyway; the invitee got the link from that person). A leaked permanent link yields at most 5 strangers a month, all marked „eingeladen von", and the member can renew (old link dies at once) — accepted by design.
- **Known limits (told to the owner):** the budget is count-then-insert, two simultaneous redemptions of the last slot both pass (a 6th in a race); a deleted invitee's tombstone loses `invitedBy`, so that slot frees early; the per-member pause and the global `INVITES_PAUSED` are the only brakes besides the cap. Texts are DRAFT copy (`auth.register.invite.*`, `profile.invite.*`, `admin.users.invite*`).
- Probe: `scratchpad/invites/probe.cjs` (45 checks: card desktop + phone fold, too-new / unconfirmed / banned member, register through the link, dead/malformed/exhausted/paused links, link dying between load and submit, renew + 429, admin pause pill, no leak in the public projection) with `scratchpad/invites/db.mts seed|state|fill|unfill|cleanup`. Registrations send a verify mail and a Telegram line — build AND start the local server with `TELEGRAM_BOT_TOKEN= TELEGRAM_ADMIN_CHAT_ID= SMTP_HOST= SMTP_USER= SMTP_PASS= RESEND_API_KEY=` in front.
- **Kiez-verification by vouch (2026-10-19):** an invited member whose inviter carries the badge gets the badge too, automatically and once. Rule: pure `vouchGrants(invitee, inviter)` in `inviteRules.ts` (invitee has `invitedBy`, NO stored `verified` value — a stored `false` is the admin's „off" and stands —, not banned/anonymized; inviter exists, `verified === true` NOW, not banned/anonymized — state, not a live join). Fires on the FIRST `emailVerified` false→true transition in BOTH `verifyEmailWithToken()` (registration confirmation) and `confirmEmailChange()` (now a `findOneAndUpdate` with `returnDocument: 'before'`), after the flag is final and before the sibling-token cleanup. Step: `grantVouchedBadge(db, before)` in `src/lib/invites/vouch.ts` writes `verified: true`, `vouchedBy: <inviter _id>`, `vouchedAt` with the filter `verified: { $exists: false }` (the admin switch, true or false, wins a race: no change, no ping). One Telegram line, kind `member_vouched` (`alertMemberVouched()`, Telegram only, not in `EMAIL_KINDS`). Best-effort and never-throw: a failure is a Sentry capture and never fails the confirmation. The admin switch on `/admin/mitglieder` is the decision: before the confirmation a stored „off" blocks the vouch, afterwards the switch replaces it and `$unset`s the two stamps (Opus review 10-19 found the first gap); the tombstone unsets `vouchedBy`/`vouchedAt`. Since 2026-10-22 the Einladen card tells a VERIFIED inviter about it (`profile.invite.vouch`, DRAFT copy, second paragraph under the intro, prop `verified` on `PInviteCard` from `profile.verified === true` at both mounts) — never shown to an unverified member, for whom the sentence would be untrue; one vouch is enough (owner, 10-22: an account comes through exactly one link). Browser check: `scratchpad/invite-vouch-card.cjs` (local prod build, ayse's flag flipped for the shot and restored).

## Demo door + demo provider (2026-10-26, `c3727b34`) — pointer
On a demo deployment (`DEMO_MODE=1` + dev-named db) `/login` and `/register` render `src/components/demo/DemoDoor.svelte` instead of the forms (`demo` prop from the pages; `?redirect=` honoured via `safeInternalPath`), a second Credentials provider `demo` signs the visitor in without a password, the `jwt` callback kills a demo token on any non-demo deployment, and `authorize` refuses a user doc without a string `password`. Rules + locks in `src/components/demo/CLAUDE.md` (short version: root `CLAUDE.md` → „Demo deployment"); nothing here changes without the flag.

## Unknown `/api/auth/<action>` answers 404 (2026-10-27, `098892b1`) — pointer
auth-astro's catch-all returns `undefined` when the first segment after `/api/auth/` is not one of its eight actions (also for bare `/api/auth` and `/api/auth//session`); Astro turned that into a 500 and Sentry into an issue per hit (MAHALLE-PROD-X, a scanner on the demo host an hour after go-live). The middleware answers 404 before the route, via the pure, tested `src/lib/auth/authRoutePath.ts` — keep its `AUTH_ACTIONS` equal to `node_modules/auth-astro/server.ts` on an upgrade. Astro reroutes a 404 `Response` from the middleware to `404.astro`; the body you give it never leaves.
**Regression 2026-10-27 → 10-31 (`b1d9df1f`):** the path-only test also matched THIS area's own routes (`/api/auth/register`, `forgot-password`, `reset-password`, `verify-email`, `verification-status`, `resend-verification`, `login-status`, `account-status`, `cancel-deletion`) — registration, reset and confirmation answered 404 for three days, two newcomers failed to sign up, Sentry stayed empty. The gate is now `shouldAnswerAuth404(context.routePattern, pathname)`: only a request Astro routed to auth-astro's `/api/auth/[...auth]` can get the 404; `authRoutePath.test.ts` reads `src/pages/api/auth/` and pins every file. A new route under the prefix is covered automatically; probe it on the local prod build anyway (POST with `{}` → 400/401, never 404).

## Auth smoke probe + form sensor (2026-10-31, `2fbee532` … `c413646f`) — pointer
Consequence of the three-day 404 outage above. Outside: `scripts/smoke-auth.mjs` + `.github/workflows/smoke-auth.yml` probe every own route in `src/pages/api/auth/` on prod on a 30-minute schedule (GitHub really starts it about 4 times a day, measured 2026-12-28 — `docs/reference/error-monitoring.md`) with an empty body (expected answers in the script's table — re-read them on the local prod build when a route changes its empty-body answer; `src/lib/smoke/authSmoke.test.ts` fails when a new route has no row) and ping the admin's Telegram after one retry. Inside: all four forms here call `reportUnexpectedAuth(route, res | null, err?)` (`src/lib/sentry/reportUnexpectedAuth.ts`, rule `src/lib/auth/unexpectedResponse.ts`) on a 404 / 5xx / non-JSON / odd status / failed request while online — one static Sentry message, the forms' own 400/401/403/409/429 vocabulary stays silent. Login reports on `signin` (its throw — a dead callback route makes auth-astro's `res.clone().json()` throw on the HTML body) and `login-status`; it RETURNS right after `signIn()` resolves `undefined`, because auth-astro has already navigated the page on success (even with `redirect:false`) and the session/login-status fetches after that were rejected by Safari mid-navigation → a false „unexpected response" on a healthy login (Opus review, fixed `41a4c737`). Never report from a `.catch(() => null)` session probe. **Since 2026-12-28 the login's `signin` throw shows its own banner** (`connErr`, copy `auth.err.connectionTitle`/`connectionBody`: „Die Anmeldung hat gerade nicht geantwortet … Deine Angaben wurden nicht geprüft“) instead of the wrong-credentials one — the details were never checked there (Sentry MAHALLE-PROD-13: a stalled connection in Safari, `status 0`, „Load failed“); the wrong-credentials banner stays for a login the server refused. Probe: abort `**/api/auth/csrf` in Playwright, submit, then retry with the route healthy. Browser proof: `scratchpad/auth-sensor/probe.cjs` on a build with `PUBLIC_SENTRY_DSN` set (404 → 1 event envelope, 409 → 0; the SDK's `session`/`client_report` envelopes are not ours). Full notes in `docs/reference/error-monitoring.md` (short version: root `CLAUDE.md` → „Error Monitoring").

## One password rule for new passwords (2026-10-02)
`isAcceptablePassword()` in the pure `src/lib/auth/passwordRule.ts` (8–100 characters, a lowercase letter, an uppercase letter, a digit; tests `passwordRule.test.ts`, one of them pins it against `ResetPasswordSchema`) is used by BOTH the signup form (`pwOk`) and `POST /api/auth/register` (400 `password_weak`, mapped to the password field's `auth.err.pwWeak`). Until that day the route accepted 6 characters of anything and a number/object as `password` slipped through. The check runs before the rate-limit charges and before any write. Password change and reset already enforced the same rule through their zod schemas. **Login is deliberately not bound to it** (`LoginSchema` min 6, `authorize` untouched): members with an older, shorter password keep logging in. Probes: `scratchpad/batch-1002/probe.cjs` (API) and `form.cjs` (form).

## Link-preview card for shared members-only links (2026-09-18)

A shared link to a gated page sends every crawler through the middleware's 302 to `/login?redirect=…`, so the preview card in WhatsApp & co. is the LOGIN page's. `loginCardCopy(redirect)` (`src/lib/auth/loginCardCopy.ts`, pure, 4 tests) lets `login.astro` hand `AuthLayout` a `card` prop that overrides ONLY the og/twitter title + description — tab title, meta description, `noindex` and the default 1200×630 image stay. First (only) case: `/calendar?event=…` → „Ein Termin im Schillerkiez | Mahalle" + an invitation to sign in or register. **The card carries no event data, by decision**: a public `/e/<id>` share page with title/time/place was proposed and declined the same day — the login wall on shared events is wanted as a signup funnel. The copy derives from the SHAPE of the redirect only (validated through `safeInternalPath`, off-site redirects keep the default card; a test asserts nothing from the link leaks into the card). To add a surface (topic, listing): one more branch in that helper. Previews are cached on first share — links shared before the change keep the old card.

## Signed-out confirmation strap

Login has a signed-out strap keyed off `?abgemeldet=1` (stripped via `replaceState`); ALL logout paths must use `/login?abgemeldet=1` (LogoutAction, PKontoCard, legacy Navbar). The strap shows a one-line confirmation „Du bist abgemeldet. Bis bald im Kiez." / "You're signed out. See you around the Kiez." Task 3's avatar-menu links to `/logout`, whose island uses this contract.

## Phase 1 scope / deferred
Phase 1 = login + register reskin ONLY. Splash + `KiezHeartbeat` shipped in
Phase 2A (above). Forgot/reset password + email-verify soft gate + unverified banner
shipped in subsequent phases (see sections above). Rate-limit (state 05) shipped —
see the Rate-limit / hardening section.
The "Passwort vergessen?" link resolves (shipped 2026-06-27).

## Audit record (2026-09-10/11, 4 passes: visual / functional / API / mobile @390)

1 critical (no focus indicator on inputs), 11 important, ~17 minor across the
passes — the auditors' "critical" tap-target items are counted here as
important. Shipped `e1589b12` (mine) + peer tap-target batch:

- **`AuthField` is no longer a wrapping `<label>`**: with the show/hide toggle
  inside, the accessible name of the password input became „Passwort zeigen".
  Now `<label for>` ↔ `input id="auth-field-<name>"`; the box still focuses
  the input on click (unless the click hit the toggle). Focus indicator is a
  `focus-within` outline on the box (the input keeps `outline: none`).
  Inputs are 16px below `lg` (iOS Safari zooms on focus under 16px) and
  14.5px on desktop.
- **Register**: each field clears its own error on input (the „zu schwach"
  text used to stick after the password became strong); no false „stimmen
  nicht überein" when both password fields are empty; the server's English
  moderation reason (`… contains inappropriate content`) maps to
  `auth.err.nameBlocked` instead of leaking raw.
- **Cache headers**: `/login`, `/register`, `/forgot-password` send `no-store`
  like reset/verify (logged-in members are bounced to `/forum`, so the
  response varies by session — this redirect is real behaviour, not just for
  `/`), and `GET /api/auth/verification-status` + `account-status` send
  `no-store` (session-varying booleans; same class as the listings-detail fix).
- Reset „done" CTA is a button with an onclick, not `<a><button>`; the
  verify page's foot link reads „→ zum Forum" when a session exists;
  KiezHeartbeat has singular strings (`auth.heartbeat.*.one`).
- **Splash + reduced motion**: the code SKIPS the splash entirely under
  `prefers-reduced-motion` (overlay removed before paint); the CSS carve-in
  fallback only serves the can't-play-video path. Earlier notes above saying
  the fallback shows on reduced motion were wrong — the code is right.
- Peer batch: DE/EN pill halves, password toggle, text links and the
  VerifyEmailBanner controls ≥44px; the reset-password invalid-link card
  uses the calmer verify-page treatment.

Verified non-issues: the strength meter renders fine (one auditor's DOM probe
missed it); generic 200 on forgot-password, 409 on taken email, GET on
`/api/auth/signout` NOT signing out, and the open-redirect guard all behaved
as documented. Left open: favicon.ico 404 (only `favicon.svg` ships), no
diacritic folding anywhere, `/login?redirect=` shows no hint of where you'll
land.

- **2026-11-25 — ladybird (`33667827`):** on the ochre logo disc in `AuthLayout.astro` and, via `AuthPrimaryBtn`'s `ladybird` prop, on „anmelden" and „Konto erstellen" ONLY (left end of the button: the „Passwort vergessen?" link sits above the right end). Not on forgot/reset/verify. Rule: root `CLAUDE.md` → „Page-change loader".
- **2026-12-02 — the beetles move (`00499b9f` … `251b1255`, owner's wish):** all motion is `src/lib/ladybird/motion.ts` (Web Animations API, no CSS; every function is a no-op under reduced motion). The drawing marks its moving parts with `data-wing`, `data-ant`, `data-leg`, `data-side`, `data-pose`, each with its hinge as an inline `transform-origin` in the drawing's units.
  - **Logo beetle** (`AuthLayout.astro`, `[data-auth-logo-bug]`): lifts its wing cases on every `astro:page-load` of a login/register page and when the mouse is on the logo — `flexWings()`, the same call the masthead uses. It WAITS until `#kiosk-splash` is gone (first visit of a session), or nobody sees it. Same drawing as the masthead beetle: two wing cases, TWO spots.
  - **Button beetle** (`AuthPrimaryBtn`, `buttonWalk()`): every 9–14 s it walks 70–130 px along the top edge (26 px/s), stops and feels around, turns, walks back, turns, feels around; one or two feel-arounds during the wait. It stays put while somebody TYPES (a key in the last 5 s — not „while a field has focus": the login field keeps focus, it would never walk), while the tab is hidden and while the button is disabled; a walk under way finishes. The mouse on the button = one feel-around.
  - **The turn** is ONE continuous animation: the side view (`[data-side]`) goes from `scaleX(1)` to `scaleX(-1)` around the drawing's middle (x = 3) while a front or back view (`[data-pose]`) fades over the middle; at the end the svg takes the new direction and the group animations are dropped in the same frame. Rejected by the owner on the way: a fast mirror flip, a slow mirror flip („thin like paper"), a two-part turn with a hold (a visible seam), big eyes on the front view („eery" — they are two glints of r 0.17 now). The front and back views are our drawings, not the print mascot.
  - The button carries `margin-top: 14px` when it has the beetle (it was squashed against the line above).
  - Probes: `scratchpad/logo-wings/probe2.cjs` (20 checks: landing antennae, both forms, splash, typing, reduced motion), `turn-shots.cjs` (the two poses + a clip), `space-shots.cjs`. Set `sessionStorage['mahalle-splash-shown']` in the probe context, and measure the beetle's start position before anything slow.

