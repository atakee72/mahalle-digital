# Kiez-Brief on Vercel crons, with a hold — Implementation Plan

> **Status 2026-12-17 01:37: the owner said go with the hours settled** („ok, test at 15:00 and send at 18:00 utc, go"): test copy `0 15 * * 0`, send `0 18 * * 0` (UTC). Built, reviewed and, on his word („yes, merge and push"), merged and pushed as `54943aed` at 02:00; the production deployment succeeded, so the weekly expressions were accepted. Open: the first Sunday (20 Dec) as the real proof. Earlier status, 01:35: proposed, nothing built.

**Goal:** the Sunday test copy and the members' mail no longer depend on GitHub's late scheduler; the owner can still stop an issue after seeing the test copy.

**Why (facts, read-only checks 2026-12-14):** issue 2026-W50 was sent by the Monday fallback at 04:22 UTC, because GitHub started Sunday's afternoon news fetch then and the Kiez-Brief job only at 04:42 UTC. The test copy arrived after the send. GitHub's start of the 14:00 UTC job drifted: 14:19 (4 Oct) → 18:39 (1 Nov) → 21:33 (6 Dec) → Monday 04:42 (13 Dec). Runbook: `docs/runbooks/kiez-brief.md` → „The fallback can overtake the Sunday job".

**Architecture:** two entries in `vercel.json` ring the two existing cron routes on Sunday. The GitHub workflow keeps only its manual button. A hold is a claimed issue row (`skipped: 'held'`): every existing sender already stays silent for a claimed week, so the send path and the fallback need no new check.

**Tech:** Astro API routes, MongoDB `kiezBriefIssues`, node:test, Vercel cron jobs (legacy `crons` key, as in the file today).

## Global constraints

- Vercel Hobby: 100 cron jobs per project, each at most once a day, started anywhere inside its hour (Vercel docs „Usage & Pricing for Cron Jobs", read 2026-12-14). A weekly expression runs less than once a day; NOT yet tried on this project — a refused expression fails the DEPLOY, so the first push is checked at once (Task 1, last step).
- Vercel calls a cron path with GET and `Authorization: Bearer <CRON_SECRET>` on the PRODUCTION deployment only. Both routes are GET and already check that header (`src/pages/api/cron/kiez-brief.ts`, `kiez-brief-test.ts`); `process-deletions` works this way today.
- I never ring the cron routes myself (they mail). Checks on dev use `sendKiezBrief({ now })` / the store functions against `mahalle-dev` with no mail transport, or tests.
- Never delete a SENT row of `kiezBriefIssues` in prod. The lift below deletes a HELD row only, guarded in the query.
- A state-changing action is a POST behind `requireAdminSession()`. Never a GET: mail clients and link scanners open links.
- Copy is German; member-facing nothing changes. New admin strings are drafts for the owner.
- Cron hours are UTC. At the end of March both move one hour earlier (as the workflow did), note it in the runbook.

## Audit of the first proposal (what changed and why)

| Point | First proposal | After the audit |
|---|---|---|
| Hold storage | a new store, checked by the send and by the fallback | a claimed row `skipped: 'held'` — claim-by-insert is already the one gate; no new check in `runKiezBrief()`, no race (the insert is atomic: either the hold or the send wins) |
| Hold link | „a link … opens a page with one button" | kept, and stated as a rule: the link is a GET that only SHOWS the page; the hold is a POST |
| Monday after a hold | open question | falls out of the row: a held week is claimed, the fallback stays silent. Lifting on Sunday or Monday re-opens the week; the next fallback run (Berlin Monday) sends it. Lifting from Tuesday on sends nothing — `issueWeek()` names the next issue by then |
| Telegram text | unchanged | must change: „In etwa 2 Stunden" is no longer true; the gap is 2 h 01 to 3 h 59 with the recommended hours |
| `TEST_LEAD_MINUTES` | unchanged | no workflow `sleep` matches it any more; it stays only as the promised MINIMUM in the alert text, its test comment changes |
| Send after a lift on Sunday evening | not covered | covered by the manual GitHub button (sends at once) or Monday's fallback; no „send now" button in the app (not asked) |
| Failure of a cron | not covered | Vercel does not retry. A missed send leaves the week unclaimed → Monday's fallback sends it (today's behaviour). A missed test copy does not stop the send (today's behaviour) |
| Demo | not covered | crons run on Production only; the demo is a Preview — nothing to gate |
| Afternoon news fetch | „could move later" | out of scope, unchanged. It can still be hours late; with Sunday's send on Vercel it finds the week claimed |

Residual risks, accepted or to watch: (1) a Vercel cron that silently does not run is visible only by the missing Telegram line — Monday's fallback is the net; (2) the first Sunday is the first real proof; (3) the hold needs the owner logged in as admin on the device where he opens the link (the page bounces to the login otherwise — check the redirect comes back to the page).

## Open choices — settled 2026-12-17 01:37

The owner's words: „ok, test at 15:00 and send at 18:00 utc, go".

1. **Send hour.** Test `0 15 * * 0`, send `0 18 * * 0` (UTC; winter: test 16:00–16:59, send 19:00–19:59 Berlin). The gap is 3 hours, so it is at least 2 h 01 with Vercel's start inside the hour; the vercel.json test asserts send hour − test hour ≥ 3 and the alert says „Frühestens in zwei Stunden". (The plan's earlier drafts below name 14/17; read them as 15/18.)
2. **Hold on Monday.** A hold also blocks Monday's fallback until lifted (what the design gives) — this part was not changed by him.

## Task 1 — the two crons, the workflow without a schedule

**Files:** `vercel.json`, `.github/workflows/kiez-brief.yml`, `src/lib/adminAlerts.ts`, `src/lib/newsletter/kiezBriefRules.ts` (+ its test), `src/lib/newsletter/kiezBrief.ts` (comment only).

- [ ] `vercel.json` `crons`: add `{ "path": "/api/cron/kiez-brief-test", "schedule": "0 14 * * 0" }` and `{ "path": "/api/cron/kiez-brief", "schedule": "0 17 * * 0" }` (hour per choice 1).
- [ ] Workflow: remove `schedule:` and the two `if: github.event_name == 'schedule'` steps; keep `workflow_dispatch` and the trigger step. Rewrite the header comment: manual send only; the schedule lives in `vercel.json`.
- [ ] `alertKiezBrief()` `test-before-send`: replace „In ${lead} geht der Brief an N Mitglieder" by a text that is true for a window, and add the hold link. Draft: `👀 Kiez-Brief KW n: Die Testausgabe ist an deine Adresse gegangen — bitte ansehen! Frühestens in zwei Stunden geht der Brief an N Mitglieder.\n→ Vorschau: …/api/admin/kiez-brief/preview\n→ Anhalten: …/admin/kiez-brief` (the second link after Task 3 exists; ship Tasks 1–3 together).
- [ ] `TEST_LEAD_MINUTES`: keep 120, change its comment to „the minimum gap between the two crons in vercel.json"; the test `TEST_LEAD_MINUTES * 60 === 7200` gets a new name saying so.
- [ ] Test: a small test that reads `vercel.json` and asserts both paths exist, both run on day 0, and send hour − test hour ≥ 3 (so the minimum gap is ≥ 2 h with ±59 min; with choice-1 alternative the assert becomes ≥ 2 and the text „frühestens in einer Stunde").
- [ ] After the push (on his word): `gh api repos/atakee72/mahalle-digital/deployments` → the new deployment's status must be `success` (a refused cron expression fails it). The Vercel CLI on this machine is logged out; the cron list itself is visible in the Vercel dashboard → Settings → Cron Jobs (his look, or after `! vercel login`).

## Task 2 — hold and lift in the store (pure rule + store, TDD)

**Files:** `src/lib/newsletter/kiezBriefStore.ts`, `kiezBriefRules.ts`, tests beside them.

**Interfaces produced:**
- `IssueDoc.skipped?: 'quiet' | 'quota' | 'held'`; new optional `heldAt?: Date`.
- `canHold(nowMs: number): boolean` in the rules — true on a Berlin Sunday or Monday only (the same days the send accepts; any other day `issueWeek()` names next week's issue).
- `holdIssue(db, week, nowMs): Promise<'held' | 'already-claimed'>` — `insertOne({ _id: week, windowFrom, windowTo, claimedAt, fallback: false, groups: 0, cursor: null, more: false, skipped: 'held', heldAt })`; duplicate key → `'already-claimed'`.
- `liftHold(db, week): Promise<boolean>` — `deleteOne({ _id: week, skipped: 'held', sentAt: { $exists: false } })`, true when one row went.
- `issueState(db, week): Promise<'open' | 'held' | 'sent' | 'other'>` for the page.

**Tests (write first, watch them fail):**
- `canHold`: Sunday 15:00 Berlin true, Monday 06:00 true, Tuesday false, Saturday false.
- store (against the in-memory/dev pattern the existing store tests use; if they have none, test through `runKiezBrief` with `now`): after `holdIssue`, `claimIssue` returns false; `findPendingIssue` returns null; `listIssues` does not list the week; `liftHold` removes it and `claimIssue` then succeeds; `liftHold` on a SENT row returns false and leaves the row.

## Task 3 — the admin page and its route

**Files:** new `src/pages/admin/kiez-brief.astro` (AdminLayout, gate like `admin/moderation.astro`), new `src/pages/api/admin/kiez-brief/hold.ts`, `src/lib/adminAlerts.ts` (two outcomes), `src/lib/kiosk-i18n.ts` only if the admin pages use it for copy.

- [ ] `POST /api/admin/kiez-brief/hold` body `{ action: 'hold' | 'lift' }`: `requireAdminSession`, week = `issueWeek(now)`, `canHold` else 409, call the store, answer `{ state }`. Telegram via `alertKiezBrief` with new outcomes `held` („⏸ Kiez-Brief KW n: angehalten — es geht nichts raus, bis du die Ausgabe freigibst") and `lifted` („▶️ Kiez-Brief KW n: freigegeben — der nächste Lauf verschickt sie"). The admin's own action alerting is an exception to „own actions never alert"; reason: it is the receipt that the hold took. Owner may strike it.
- [ ] Page: shows the week, its state, the preview link, and ONE button: „Diese Ausgabe anhalten" (state open) or „Ausgabe freigeben" (state held); for `sent` only the fact and the link to `/kiez-brief/<week>`. Under a held issue one sentence: lifted on Sunday or Monday it goes out with the next morning run or the manual GitHub button; from Tuesday on this week is skipped.
- [ ] The page is a NEW styled surface reached from a layout page directly, so its CSS is route-linked; no nested island without the manifest check (root CLAUDE.md → „Nested-island Svelte style blocks").
- [ ] Not logged in: the page must send the owner to `/login?redirect=/admin/kiez-brief` and come back (check how `admin/moderation.astro` does it; `safeInternalPath()` must accept the path).

## Task 4 — dry run, docs

- [ ] Dev dry run with the existing `scratchpad/kiez-brief/dry-run.mts` pattern (dev db, no mail transport): test copy → hold → `sendKiezBrief()` answers `claimed-elsewhere` → fallback on a Monday `now` answers `claimed-elsewhere` → lift → fallback sends (dev: claimed, nothing mailed) → cleanup of the dev row.
- [ ] `node scripts/smoke-auth.mjs` is not affected (no middleware change); run `pnpm test`, `pnpm type-check` (≤16), `npx -y svelte-check@4` (≤81), local prod build + one look at the page in a browser (logged in as admin, and logged out).
- [ ] Docs: `docs/runbooks/kiez-brief.md` (sections „The test copy before the send", „Watching a run", the 2026-12-14 section → what was done), `src/components/forum/kiosk/CLAUDE.md` → „Kiez-Brief" lines about the Sunday job, `docs/reference/database-collections.md` (`skipped: 'held'`, `heldAt`), `docs/reference/ci-and-tooling.md` / workflow comments where „both cron slots are taken" is written (also `news-afternoon-fetch.yml`, `kiez-air-logger.yml` comments), root `CLAUDE.md` one dated pointer.
- [ ] Checklist line for the owner: look at the first Sunday (test copy time, the hold link, the send time).

## Review focus (not covered by the tests above)

1. The hold pressed in the same second as the send cron: exactly one insert wins — if the send won, the page must say „bereits verschickt", not „angehalten".
2. A hold pressed BEFORE the test cron ran: the test route answers `already-claimed` and sends no copy — acceptable, say so on the page.
3. A week held and never lifted: the row stays `skipped: 'held'` forever; the archive must not list it and next week must be unaffected.
4. Group 2 of the PREVIOUS issue still pending on Sunday/Monday: `findPendingIssue` must keep working while this week is held.
5. Summer time: after the March shift the asserted hour gap must still hold.

## Execution

Small and coupled (four tasks, one feature): one Sonnet implementer in a worktree from this document, one Opus review of the branch, my own dry run and browser look, then his word for merge and push. Not „native".
