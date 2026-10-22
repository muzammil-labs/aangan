# Plan: Reach outside the app

**Source PRD**: [.claude/prds/aangan-pilot-readiness.prd.md](../prds/aangan-pilot-readiness.prd.md)
**Selected Milestone**: 3 — Reach outside the app
**Complexity**: Medium
**Written**: 21 Oct 2026 with `/ecc:plan`. The founder asked to "plan milestone 3 and start building", so the build follows straight on.

## Summary
Today nothing reaches a resident outside the app, except a handful of emails sent by hand from some server actions. Everything the database writes (escalations, "on my way", "marked fixed", receipts confirmed in bulk, notices, polls) stays in the inbox. This milestone makes **the inbox the outbox**:
- Every inbox item is delivered by email, grouped into one message per person per run.
- Delivery respects quiet hours (10 pm–7 am India time) and each person's choices.
- There are dues reminders 3 days before the due date, the day after it, and a week after.
- The badge counts only the things that need the person.

Email comes first; web push is slice 3, once the VAPID keys exist.

## Requirements
- **One delivery path.** Any inbox item, from any source, can become an email. Each item is emailed at most once (no double sends between the immediate path and the scheduled run).
- **Grouping.** Several pending items for one person go out as one email ("3 updates from Lakeview Residency"), not three.
- **Quiet hours.** Between 10 pm and 7 am India time nothing is sent; it waits for the morning run. Urgent items are the exception: a notice the committee pinned, or a complaint escalation.
- **Preferences.** Each person turns email on or off for money, complaints, and notices and polls, on the account page. No email address, or a category switched off, means the item is skipped, never retried.
- **Dues reminders.** For each unpaid invoice: 3 days before the due date, 1 day after, and 7 days after. Each one goes once, to the flat's active members, with the amount still to pay.
- **Badge.** It counts unread items that need action: confirm a payment, a new or reopened complaint, an overdue complaint, a poll to vote in, dues to pay. Information-only items still show in the inbox, without raising the badge.
- **A trial can't cost money.** Only email (Resend free tier, capped per run) and, later, web push (free). No SMS or WhatsApp.

## Patterns to Mirror
| Category | Source | Pattern |
|---|---|---|
| Scheduled job in SQL | `packages/db/migrations/0012_complaint_escalation.sql:13-55` | `app.*()` security-definer function, `for update skip locked`, idempotent, pg_cron scheduled only where available, `service_role` only |
| Inbox writes | `0003_complaints_inbox_notices.sql:201-222` | `app.notify_profile` / `app.notify_permission` |
| Email sending | `apps/web/lib/notify.ts:7` | `sendEmail` via Resend `fetch`, never throws, no-op without `RESEND_API_KEY`, `absoluteUrl(link)` |
| Service-role routes | `apps/web/lib/supabase/admin.ts` | `createAdminClient()` only on the server, scoped explicitly |
| Errors shown to people | `apps/web/app/(app)/polls/actions.ts:45` | error code → plain sentence |
| DB tests | `packages/db/tests/escalation.test.ts`, `job-links.test.ts` (`service()` helper) | PGlite, run as `service_role`, prove signed-in users can't call jobs |
| Pure logic + unit tests | `apps/web/lib/tracker.ts` + `tests/tracker.test.ts` | Pure function, India-time formatting, unit-tested |
| Logging | — | `console.error` with a `[label]` prefix on failures only (as in `hedge.ts`); never log emails or tokens |

## Files to Change
| File | Action | Why |
|---|---|---|
| `packages/db/migrations/0021_notification_outbox.sql` | CREATE | `inbox_items` delivery state + `urgent`; `notification_prefs`; `app.notification_group(kind)`; `claim_email_batch` / `finish_email_batch` (service role); `dues_reminders_sent` + `app.queue_dues_reminders()` on pg_cron daily at 09:00 IST; existing rows marked `skipped` |
| `packages/db/tests/outbox.test.ts` | CREATE | Claim respects quiet hours, preferences, missing emails, urgent; no double claim; reminders once per stage; signed-in users can't run jobs |
| `packages/db/tests/rls.test.ts` | UPDATE | New tables with `society_id` |
| `apps/web/lib/outbox.ts` | CREATE | `deliverEmails({ societyId?, limit })`: claim → group per person → one email each → finish |
| `apps/web/lib/digest.ts` + `tests/digest.test.ts` | CREATE | Pure: group items per person, subject and text for 1 vs many, IST quiet-hours check |
| `apps/web/app/api/jobs/notify/route.ts` | CREATE | `POST` with `Authorization: Bearer $JOBS_SECRET` → `deliverEmails()`; 401 otherwise |
| `.github/workflows/notify.yml` | CREATE | Hourly at :07 → calls the route (secrets `APP_URL`, `JOBS_SECRET`); skips quietly when they aren't set |
| `apps/web/lib/notify.ts` + callers (`complaints/*/actions.ts`, `committee/payments/actions.ts`, `notices/actions.ts`) | UPDATE | Replace ad hoc `emailProfiles` with `after(() => deliverEmails({ societyId }))`, so the immediate path and the hourly run share the outbox and never double-send |
| `apps/web/app/j/[token]/actions.ts` | UPDATE | Same immediate delivery after staff actions |
| `apps/web/lib/inbox.ts` | CREATE | `ACTION_KINDS`, used by the layout badge |
| `apps/web/app/(app)/layout.tsx` | UPDATE | Badge counts unread action kinds only |
| `apps/web/app/(app)/account/*` | UPDATE | Email preferences (3 toggles), with the catalog strings |
| `apps/web/messages/en.ts`, `te.ts` | UPDATE | Preferences, digest subject, reminder text |
| `turbo.json`, `.env.example` | UPDATE | `JOBS_SECRET` (and later `VAPID_*`) |
| `docs/specs/architecture.md` §5.3, `operations.md`, `docs/improvement-ideas.md` §A | UPDATE | Outbox design; cron; owner setup (Resend domain, `JOBS_SECRET`) |

## Tasks

### Slice 1: Outbox in the database (0021)
- **Action**:
  - Delivery columns on `inbox_items` (`email_state` pending/sending/sent/skipped/failed, `emailed_at`, `urgent`).
  - `notification_prefs`, and `app.notification_group(kind)` mapping kinds to money, complaints or notices.
  - `claim_email_batch(p_limit, p_society)`: atomically moves claimable items to `sending` and returns them with the person's email and name. It skips items with no email or with the category switched off. During quiet hours it holds non-urgent items back. A `sending` item older than 30 minutes is claimable again.
  - `finish_email_batch(p_sent uuid[], p_failed uuid[])`.
  - Reminders: `dues_reminders_sent(invoice_id, stage)` and `app.queue_dues_reminders()`, scheduled with pg_cron where available.
  - Existing rows are marked `skipped`, so history isn't emailed.
- **Mirror**: 0012 (job + pg_cron + service role); 0019 (`service_role`-only grants).
- **Validate**: `npm test -w @aangan/db`.

### Slice 2: Delivery in the app
- **Action**:
  - `lib/digest.ts` (pure) and `lib/outbox.ts`.
  - `/api/jobs/notify` and the hourly workflow.
  - Replace the ad hoc `emailProfiles` with `after(() => deliverEmails({ societyId }))`.
  - The badge's `ACTION_KINDS`.
  - Email preferences on the account page.
- **Mirror**: `notify.ts` `sendEmail`; `tracker.ts` (pure + tests); the account page forms.
- **Validate**: `npx turbo run lint typecheck test build`; with `RESEND_API_KEY` unset, delivery marks nothing and sends nothing (unit test).

### Slice 3: Web push (after the owner adds VAPID keys)
- **Action**: `push_subscriptions`; service worker; a subscribe button in account settings. The outbox gets a `push_state`, and urgent and action items are pushed immediately.
- **Validate**: a manual test on Android Chrome. iPhone only works once the app is added to the home screen (board-review §9).

## Validation
```bash
npx turbo run lint typecheck test build
```

## Risks
| Risk | Likelihood | Mitigation |
|---|---|---|
| Emails go out twice (immediate path + hourly run) | Medium | Both go through the atomic `claim_email_batch` (`for update skip locked`); a test proves one claim |
| Resend free tier (100/day) runs out in a 150-flat society on notice day | High | Grouping makes it one email per person per run; a per-run cap; notices are bulk, so the run sends at most `limit` and continues next hour. A paid Resend plan is listed in improvement-ideas §A |
| GitHub Actions minutes (hourly ≈ 720 runs/month, ~1 minute each) | Medium | The job is a single `curl`; check monthly usage; the alternative is pg_cron + pg_net (needs a Vault secret) |
| Quiet hours keep an urgent fault waiting | Low | `urgent` bypasses them; pinned notices and escalations are urgent |
| Reminders to tenants and owners both | Medium | Sent to every active member of the flat; each can turn off "money" email |
| Spam complaints and poor deliverability | Medium | Domain with SPF/DKIM before go-live (owner); plain text, one sender, a footer link to preferences |

## Acceptance
*Checked 21 Oct 2026 against the code and tests.*
- [x] Slices 1–2 complete (0021; `lib/digest.ts`, `lib/outbox.ts`, the job route and hourly workflow, the account preferences, the badge)
- [x] Slice 3 (web push): **built 22 Oct** (migration 0028, `lib/push.ts`, `public/sw.js`, account switch; tests in `packages/db/tests/push.test.ts`, `apps/web/tests/push*.test.ts`). Off until the owner adds the VAPID keys (`node scripts/vapid-keys.mjs`); the check on a real Android phone and an iPhone Home Screen app is still to do
- [x] `npx turbo run lint typecheck test build` green
- [x] An inbox item reaches email once (claim is atomic: `outbox.test.ts` in `@aangan/db`); several become one email (`digest.test.ts`); nothing is sent 10 pm–7 am unless urgent
- [x] Dues reminders are queued once per stage per invoice
- [x] The badge counts only items that need action
- [x] Patterns mirrored, not reinvented
- [x] Added after the check: tests that delivery sends nothing without `RESEND_API_KEY`, records outcomes, and that the job route refuses a wrong secret (`apps/web/tests/outbox.test.ts`); one retry when recording the outcome fails, so a database blip doesn't cause duplicate emails; operations spec updated with the jobs and what happens if each stops
- [ ] Known limit: item titles and bodies are English whatever the account language (`docs/improvement-ideas.md` §D)
