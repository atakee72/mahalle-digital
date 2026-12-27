# Kiez-Brief — first-Sunday checklist

Companion to the weekly member e-mail (shipped 2026-10-03).
Code: `src/lib/newsletter/*`, `src/pages/api/cron/kiez-brief.ts`, `src/pages/api/newsletter/unsubscribe.ts`,
`src/pages/newsletter/abmelden.astro`, `src/pages/api/admin/kiez-brief/preview.ts`,
`.github/workflows/kiez-brief.yml`. Design: `docs/superpowers/specs/2026-10-03-kiez-brief-newsletter-design.md`.

> **2026-12-21 (`10214cba`):** service listings (the marketplace's fourth kind) are kept OUT of the issue: the listings query in `kiezBriefStore.ts` carries `listingType: { $ne: 'service' }` (pinned by a test). Putting them in is a second step, on the owner's word. Rules: `src/components/marketplace/kiosk/CLAUDE.md` → „Service listings (2026-12-21)".

## Before the first Sunday

1. **Repo secret present:** `gh secret list` must show `CRON_SECRET` (same value as the Vercel env; it is there).
2. **Verify your own prod e-mail** — unverified members are skipped, the owner's account included.
3. **Look at the issue:** open `GET /api/admin/kiez-brief/preview` (add `?lang=en` or `?lang=de` to see the other language) in the browser (admin session). No `%%UNSUB%%` may be left in the links.
4. **Get a copy in a real mail client:** `POST` the same route — browser console on any mahalle.digital page:
   `fetch('/api/admin/kiez-brief/preview', { method: 'POST' })` (or curl with the session cookie and `Content-Type: application/json`).
   Check the Gmail/Yahoo „Abbestellen" button (one-click) and the footer link.
5. **First real send (optional, early):** `workflow_dispatch` of `kiez-brief.yml` (`gh workflow run kiez-brief.yml`). It CLAIMS the week — Sunday's scheduled run then finds it claimed and sends nothing. Do it on a Sunday, or accept that the week's issue goes out that day.

## The test copy before the send

**Since 2026-12-17 two Vercel crons in `vercel.json` do this, not GitHub** (owner: „ok, test at 15:00 and send at 18:00 utc, go"): `/api/cron/kiez-brief-test` at `0 15 * * 0` sends the issue to the admin's own address („[Vorschau] …") plus a Telegram line with two links (preview, hold); `/api/cron/kiez-brief` at `0 18 * * 0` sends to the members. Vercel starts a cron anywhere inside its hour, so the gap is 2 h 01 to 3 h 59; winter: test 16:00–16:59, send 19:00–19:59 Berlin. Vercel does not retry a missed cron; a missed send leaves the week unclaimed and Monday's fallback sends it. At the end of March move both hours one earlier if the Berlin times should stay.

- Looks fine: do nothing.
- Something is wrong: open `/admin/kiez-brief` (the „Anhalten" link in the Telegram line; since 2026-12-17 the test mail carries the same link in a line above the letter, `holdNoteHtml()` in `kiezBriefRules.ts`, never in a member's mail) and press „Diese Ausgabe anhalten". The hold is a claimed row (`skipped: 'held'`), so Sunday's send AND Monday's fallback stay silent. „Ausgabe freigeben" deletes that row: lifted on Sunday or Monday, the issue goes out with the Monday 06:00 UTC run or the manual GitHub button (Actions → „Kiez-Brief (manual send)"); from Tuesday on the week is skipped. Holding works on a Berlin Sunday or Monday only. A hold placed before the test cron ran also suppresses the test copy. Pressed while the send is running, the page says „Der Versand läuft gerade" — too late.
- No test copy arrived but Telegram says „Testausgabe konnte nicht verschickt werden": the members' mail still goes out as planned; look at Sentry.
- A manual dispatch (`gh workflow run kiez-brief.yml`) skips the test copy and the wait.

## Watching a run

- The Telegram lines are the record of a Sunday (test copy, then „verschickt"); the row's `claimedAt` is the send time. The GitHub workflow has no schedule any more, only the manual button (`gh run list --workflow=kiez-brief.yml` shows manual sends only). If the send cron never fires, the Monday 06:00 UTC cron (`fetch-daily`) sends the issue instead (the fallback start is for Berlin Mondays only; on other days the job only sends a waiting group, see below).
- The route answers JSON `{ week, outcome, recipients }`; `outcome` is `sent` (with `group` and `more`), `claimed-elsewhere`, `quiet`, `no-recipients`, `not-configured`, `not-due` or `failed` (see the workflow log).
- A failed batch is a Sentry issue and the week stays claimed — it is not retried.

## What will tonight's issue carry? (2026-12-13)
- **Nothing is added after the send (2026-12-20):** the issue of 20 Dec went out without a blog post and without „Neu bei Mahalle", because the week's article and the week's official announcement were published after 19:00. Both sections are filled from what exists at send time; one issue per week, no re-send. What still reaches members the same evening: the blog announcement and an official announcement each ring the bell (and push). The next issue collects everything since this one. A one-off „Nachtrag" mail has no built path; the free Resend plan's daily quota is mostly used by the issue itself, so it could only go out the next day.

- **The send time is `kiezBriefIssues.claimedAt`, not the workflow's start.** The job mails the admin's test copy, waits two hours, then mails the members: on 6 Dec the run was created 21:33 UTC and the issue claimed 23:33 UTC. An announcement posted between the two is in that issue. (A conclusion drawn from the run's start time was wrong on 2026-12-13.)
- **„Neu bei Mahalle" picks official announcements by `date` inside the seven days before the send, at most three.** Pinned or not plays no part: unpinning does not take one out, pinning does not put one in.
- **Read the week's events back before the send (2026-12-27):** events the owner clips from a list of URLs can land on the wrong day. Three of five did that evening (one on the day of entry, one on a day the venue is closed, one two days early); they were corrected in the database at 18:42 on his word, 18 minutes before the send. After „events added“, print start and end of the week's events in Berlin time (`scratchpad/brief-ready2.mts` is the pattern) and compare them with the research list.
- **Read-only preview:** `node --env-file=.env --import tsx scratchpad/brief-preview-prod.mts` runs `loadIssueData()` with the current time against prod (no claim, no send) and prints the announcements and blog slugs. The blog entry is fed in by hand there; the real run reads the deployed build. To answer „is this post in tonight's letter?“ compare its `pubDate` with the window: the filter in `loadIssueData()` (`src/lib/newsletter/kiezBriefStore.ts`) takes non-draft posts with `pubDate` after the send time minus seven days and up to the send time (checked 2026-12-27 for the posts of 20 Dec 21:05 and 27 Dec 16:25: both inside).

## The fallback can overtake the Sunday job (found 2026-12-14; answered 2026-12-17 by the move to Vercel crons, see „The test copy before the send")
- **What happened to 2026-W50:** GitHub started Sunday's afternoon news fetch on Monday 04:22 UTC and the Kiez-Brief job at 04:42 UTC. In Berlin it was Monday, no issue was claimed, so the fetch's `sendKiezBrief({ fallback: true })` sent group 1 (75) at 04:22 — the test copy step twenty minutes later answered „already claimed" and the owner had no two hours. The job's start has drifted from 14:19 UTC (4 Oct) to 21:33 UTC (6 Dec) to Monday 04:42 UTC (13 Dec).
- **Read the row, not the workflow:** `kiezBriefIssues` → `fallback: true` names the sender; `more: true` = a group is still waiting for the first fetch of the next UTC day.
- **Vercel Hobby allows 100 cron jobs per project**, each at most once a day, started somewhere within its hour (Vercel docs, read 2026-12-14). The older line „both cron slots are taken" in the workflow comments is out of date. The move of test copy and send to two Vercel crons with a hold was built on 2026-12-17 (plan: `docs/superpowers/plans/2026-12-17-kiez-brief-vercel-crons.md`). A weekly cron on Hobby is proven only when the first Sunday (20 Dec) has run.

## More members than one day's quota: groups

Resend Free allows 100 mails per UTC calendar day (reset at midnight UTC, not a rolling 24 hours), shared with the login mails. An issue therefore goes out in groups of 75 (`GROUP_SIZE` in `kiezBriefRules.ts`), one group per UTC day: Sunday evening, then Monday 08:00 with the morning job, then Tuesday 08:00 (07:00 in winter time). Members are taken oldest first; each group is claimed in the issue's row before it is sent, so no group goes out twice and a failed group is not retried.

- Telegram tells you when a group went out („Gruppe 1 an 59 Mitglieder verschickt"), when the week was quiet and when a send failed. Since 2026-10-05 it also tells you when a member switches the Kiez-Brief off or on again by themselves („📭 Kiez-Brief abbestellt: Name (@handle) — im Profil / über den Abmelde-Link / über das Mail-Programm", „📬 … wieder abonniert"); your own pill on `/admin/mitglieder` sends nothing.
- Watch it: the route's answer and the morning job's log name the group (`group 2 sent to 31 members`). The row shows `groups`, `more`, `recipients`.
- Sentry warning „more members than two daily groups": more than 150 recipients — the issue now takes three days. That is the agreed moment for the paid plan; up to about 300 members nothing is lost meanwhile (four groups fit before the four-day cut-off).
- A group still waiting after four days is dropped (the week is no longer news).
- One malformed address no longer costs the whole group (the batch is sent „permissive"): Sentry warning „the provider refused some mails of a batch" names the count; find the address in Resend's log and switch that member off.
- The row's `lastGroupSize` is the size of the last claimed group. If `recipients` did not grow by it, that group was claimed but never booked as sent (a crash or freeze between claim and send) — check Resend's log before telling anyone.
- A manual dispatch of the workflow works on a Sunday or Monday (Berlin) only; any other day it answers `not-due`.
- A bounce in Resend's log (`https://resend.com/emails`): Resend puts a hard-bounced address on its suppression list by itself — later mails to it, the login mails included, are skipped and do not count as new bounces. To find the member behind the address, start typing the address into the search field on `/admin/mitglieder` (it narrows from three characters).
- Exclude a test account or an address that bounces: `/admin/mitglieder` → the „Kiez-Brief: an" pill of that member → „aus".

## Re-sending

- **Prod: never.** Never delete a `kiezBriefIssues` row — the issue would be sent to every member again.
- **Dev only:** `npx tsx --env-file=.env scratchpad/kiez-brief/dry-run.mts cleanup` removes the claim and resets preferences; run `dry-run.mts` again. Probes: `token.mts`, `probe.cjs` (16 checks).

## Browser view

- Every mail links to `/kiez-brief/<week>` („Im Browser ansehen"); `/kiez-brief` lists the sent issues. Members only, in no menu.
- The page is rebuilt from today's data for the window stored in the issue's row — nothing of the mail is stored. An old issue therefore differs from the mail: deleted, sold or moderated items are gone; a post approved after the send, or an event entered later for that week, can appear; when an item inside a section's cap is deleted, the next one moves up. Everything shown passes the same public filter as the mail. That is intended.
- Only an issue with `sentAt` has a page. If a send succeeded but the `sentAt` write failed (Sentry issue of that evening), the link in that mail leads to the list. Repair, prod, by hand and only then: set `sentAt` (a date) and `recipients` on that one row — never delete the row.
- Dev probe: `npx tsx --env-file=.env scratchpad/kiez-brief/web-seed.mts seed` prints four week keys (two sent, one skipped, one never sent); pass that JSON to `web-probe.cjs` on the local build (30 checks); `web-seed.mts cleanup` afterwards.
