# What's left to build: hand-off outline

*Written 22 Oct 2026, after PR #9 (web push 0028, translated notifications 0029, committee reminders 0030). For a
fresh session (Sonnet or any model) to pick up one task at a time without re-discovering the codebase. The build order
and status live in `.claude/prds/aangan-pilot-readiness.prd.md`; update its row and link the work there when a task
lands.*

## State in one paragraph

Milestones 1–7 are built and on `main` (or in PR #9). Production has migrations up to 0030 (applied 22 Oct after a
backup). What is missing is mostly **verification** (signed-in journeys on staging, live AI checks on real data) and
**owner setup** (keys, accounts, a Telugu reviewer). The code tasks below are hardening and polish that a pilot
benefits from. None of them blocks the first society.

## Before starting any task (read once, ~5 minutes)

1. `CLAUDE.md` (working rules) and `apps/web/AGENTS.md` (Next.js 16 differs from training data: read
   `apps/web/node_modules/next/dist/docs/` before using a Next API).
2. The project skills in `.claude/skills/`: `aangan-quality-bar` (every UI/money/AI change), `aangan-ai-feature`
   (anything calling Gemini), `aangan-journey-test` (signed-in Playwright).
3. Work on a branch, commit locally, push rarely (each Netlify production deploy costs credits; the owner has turned
   automatic production deploys off). Open a PR only when the owner asks.

## Conventions that cost time when missed

| Rule | Where it bit before |
|---|---|
| Migrations are forward-only, numbered `NNNN_name.sql`; never edit one that has run anywhere (`app.schema_migrations`). Next free number: **0031**. | — |
| Migrations go live (staging, then production via the "Apply database migrations" workflow, after "Nightly backup") **before** the code that needs them, and must work with the code already live. | — |
| PL/pgSQL can't assign inside an `if` condition (`if (m := …) is not null` is a syntax error); assign first, then test. | 0029 |
| A new table with `society_id` must be added to `TENANT_TABLES` in `packages/db/tests/rls.test.ts`, or the coverage test fails. RLS must be on for every `public` table. | — |
| Security-definer functions: `set search_path = ''`, fully qualified names, `revoke … from public, anon, authenticated`, grant only what's needed. | all |
| Every resident-facing string lives in `apps/web/messages` (core `en.ts`/`te.ts` plus `parts/<area>.{en,te}.ts`, same keys in both). `tests/resident-i18n.test.ts` fails on a hard-coded string in a resident file; `// i18n-ok` exempts a line (only for MOCK_AI canned values and the like). `npm run i18n:status` must report 0 missing. | M7 |
| A key group name must be new: `notifications` already exists (account email settings), which is why DB-written messages use `inboxMsg.*`. | 0026 |
| Inbox items can carry `msg` (`{key, vars}`); `lib/inbox-text.ts` words them (title `${key}Title`, body `${key}Body`, else `${group}.body`, else the stored English). Values: `*_paise` integers become rupees, `date`/`month` ISO dates are formatted per locale. | 0026, 0029 |
| Money is integer paise. Anything that moves money or approves spending needs a second person, enforced in the database. | ADR 0004 |
| Theme tokens only (`bg-card`, `text-muted-foreground`, `bg-brand-soft`…), never raw hex, except printed pages (`palette` from `@aangan/ui`). | — |
| `"use server"` files may export only async functions (no constants). | voice action |
| Read the turbo summary (`Tasks: N successful, N total`); never pipe test output through `grep` to decide pass/fail. | CLAUDE.md |
| `Permissions-Policy` in `lib/security-headers.ts` gates browser features: a new feature using the camera, microphone, location etc. must be allowed there. | voice (mic was blocked) |
| The cloud sandbox can't reach Netlify sites or `images.unsplash.com`: the two landing-page smoke tests fail locally for that reason only (CI passes them). | — |
| Hooks in this repo: the GateGuard hook denies the first edit of each file until you state callers / data / the user's instruction, then accepts a retry; a Bash command containing SQL `delete` text is flagged as destructive, so edit SQL with the Edit/Write tools. | this session |

**Validate every task with** `npx turbo run lint typecheck test build` (CI runs the same, plus gitleaks and the
signed-out smoke tests). Database behaviour is tested in PGlite: `npx vitest run tests/<file>.test.ts` in
`packages/db`.

## Owner-only (not for a model; listed so nobody builds around them)

**The ordered, shortest path for the owner is `docs/runbooks/owner-launch-path.md`.**

Tracked in `docs/improvement-ideas.md` §A: Gemini billing; Supabase Pro; domain + Resend; publish the Google consent
screen; real society UPI ID; rotate keys; `JOBS_SECRET`; **VAPID keys** (`node scripts/vapid-keys.mjs` → Netlify env)
for push; **staging variables in the cloud environment** (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
`SUPABASE_SERVICE_ROLE_KEY` of *staging*, `PLATFORM_ADMIN_EMAILS`, `MOCK_AI=true`); a **native Telugu reviewer**
(`npm run i18n:export` → sheet → `npm run i18n:import -- --reviewer "Name"`); ~10 real Telugu voice notes and ~20 real
UPI screenshots for the live AI checks; a signed committee.

## Status after the 22 Oct hardening pass (branch claude/wizardly-archimedes-9biauj)

Done in code and tests, waiting on you or on staging to be *verified*: **T2** error monitoring (no SDK: Sentry's HTTP
endpoint, off without `SENTRY_DSN`), **T3** rate limits (0032), **T4** nightly money check (0033, workflow
`money-check.yml`), **T5** remaining notification kinds (0031), **T6** push test button and stale-device cleanup (0034),
**T9** pilot review page (0035, `/admin/review/<society>`). **T10**: the committee screens are now translated
(catalog group `cm`, `messages/parts/committee.{en,te}.ts`; Telugu is a draft until the reviewer has been through it,
`docs/runbooks/telugu-review.md`). Left in English on purpose: the audit-log sentences from `describeAudit` (a permanent
record), the flat-import error lines from `@aangan/core`, and the printed lobby poster and join cards (bilingual by design). Still open:
**T1** (needs staging variables), **T7** (needs real recordings and screenshots), **T8** (built: `.github/workflows/journeys.yml`,
nightly and by hand, skips without the `STAGING_*` secrets; first run waits on T1), plus every owner item.

**Added the same day (PR #11, next-steps plan E3, E7, E8):** the whole-society export (0036), balance corrections
with a second approver (0037, Committee → Payments), and society erasure (0038, `npm run db:erase-society`). All three
(and 0039, their review fixes) are on staging; production needs them before PR #11's code deploys. Next free migration number: **0040** (0039 holds the review fixes for 0036–0038).

## Tasks, in order

Each task: goal, files, pattern to copy, how to check it. Sizes: S < 1 h, M 1–3 h, L > 3 h.

### T1. Run the signed-in journeys on staging and fix what fails (M) — *done on a local stack; staging optional*
- **Status (22 Oct 2026):** the "AI live check" workflow's `journeys-local` mode runs all journeys on a throwaway local
  Supabase with `MOCK_AI`, no secrets needed. Run 23: 16 passed, 1 skipped, 0 failed. It found and fixed one real bug
  (staff job link hid the "I'll be there in" buttons) and four wrong test expectations. Staging is no longer required.
- **Goal:** every journey in `apps/web/e2e/journeys/` passes against staging (milestones 1–7), especially the two
  never run: `staff-job-link.e2e.ts`, `notifications.e2e.ts`.
- **How:** `node scripts/seed-demo.mjs` if the demo society is missing (with `AANGAN_ENV_FILE` pointing at staging, never
  production), then `npm run test:journeys -w @aangan/web`. Playwright's Chromium is at `/opt/pw-browsers`; don't run
  `playwright install`.
- **Fix the code, not the test,** when a journey finds a real bug; fix the test when it asserted the wrong text (labels
  live in `apps/web/messages/en.ts` and `parts/*.en.ts`).
- **Done:** all green; PRD rows 2–5 say "journeys run on staging <date>".

### T2. Error monitoring (M) — *DSN from the owner; build it dark first*
- **Goal:** server and client errors in the field are visible (improvement ideas C).
- **Approach:** `@sentry/nextjs` behind `SENTRY_DSN` (no DSN → nothing loads, no network). Scrub personal data
  (`beforeSend`: drop request bodies, cookies, emails, phone numbers, UTRs). Add the Sentry ingest host to `connect-src`
  in `lib/security-headers.ts` only when the DSN is set. Add `SENTRY_DSN` to `turbo.json` `build.env` and `.env.example`.
- **Check:** unit test for the scrubber; `security-headers.test.ts` covers the CSP change; privacy page line.

### T3. Rate limiting on login, uploads, AI and job links (M)
- **Goal:** a script can't hammer `/login` email codes, uploads, AI actions or `/j/<token>` (improvement ideas C).
- **Approach (no new service):** a Postgres-backed limiter. Migration `0031`: `rate_limits (bucket text, key text,
  window_start timestamptz, count int, primary key (bucket, key, window_start))` with a security-definer
  `take_rate_limit(p_bucket, p_key, p_limit, p_window_seconds) returns boolean`, service role only; old rows trimmed
  inside the function. Call it from the server actions (key = user id, or a hash of the IP from `x-forwarded-for`
  for signed-out routes). AI actions already have daily quotas (`take_ai_quota`); this is about bursts.
- **Mirror:** `0016_ai_usage.sql` (`take_ai_quota`) and its use in `lib/complaints.ts`.
- **Check:** PGlite test (limit, window roll-over, service-role only); action tests return a calm "Try again in a
  minute" catalog string.

### T4. Money invariants as a nightly check (S–M)
- **Goal:** catch a ledger that doesn't balance before a resident does (improvement ideas C).
- **Approach:** a new migration: `app.money_invariants()` returning rows (society, check, expected, actual) for
  (a) ledger debits = credits per society, (b) each invoice's `paid_paise` = sum of its allocations, (c) no payment
  allocated beyond its amount. A GitHub workflow (copy `.github/workflows/notify.yml`'s shape) or pg_cron writes any
  failures to the platform admin's inbox (`app.notify_profile`) and fails loudly.
- **Mirror:** the three cross-checks inside `monthly_report` (`0024_monthly_report.sql`).
- **Check:** PGlite test that corrupts a row and sees the invariant fire.

### T5. Translate the remaining notification kinds (S)
- **Goal:** committee-facing and remaining resident notifications read in Telugu too.
- **Kinds still English-only:** `ticket_new`, `payment_submitted`, complaint escalation (0012), supporters
  (0014, 0015: "N more residents are affected", "Complaint #N you joined: …"), "marked fixed by <staff>" (0019,
  committee), poll notices. Notices themselves are the committee's own words: never translate.
- **Approach:** extend `app.inbox_items_derive_msg()` (0029) in a **new** migration with `create or replace`, adding
  title patterns copied exactly from the functions that write them (grep `notify_profile(` and `notify_permission(` in
  `packages/db/migrations`). Add `inboxMsg.*` keys to `messages/parts/everyday.{en,te}.ts`.
- **Check:** extend `packages/db/tests/inbox-msg.test.ts` (one real producer call per kind, as the last test there
  does) and `apps/web/tests/inbox-text.test.ts`.

### T6. Push polish (S) — *after the VAPID keys exist*
- "Send a test notification" button on Account (server action → a single send to the caller's own devices only).
  Remove devices with no successful push in 90 days (`last_ok_at`, in a cron). Check on a real Android phone and an
  iPhone Home Screen app; note results in `.claude/plans/reach-outside-the-app.plan.md`.

### T7. Live AI checks (M) — *needs the owner's real data*
- **Goal:** the pass marks in `docs/board-review.md` §8.2 on real inputs: payment screenshots (≥98% exact UTR on 50;
  start with the ~20 the owner provides), voice complaints (category correct on the ~10 Telugu notes), triage
  (committee acceptance, measured in the pilot).
- **How:** a scratch script under the session scratchpad (never committed with personal data) that runs
  `readPaymentScreenshot` / `readVoiceComplaint` from `@aangan/ai` over a private folder and prints a table; record
  only the scores and the failure kinds in `.claude/plans/payment-screenshot.plan.md` / `telugu-signoff.plan.md`.
  Needs `GEMINI_API_KEY` with billing on (free tier ≈ 20 calls a day per model).

### T8. Signed-in journeys in CI (M) — *after T1*
- A workflow job that runs the journeys against staging on PRs, using repo secrets for the staging keys (never
  production's). Skip cleanly when the secrets are missing (forks). Mirror `.github/workflows/ci.yml`'s e2e job.

### T9. Pilot review page (M) — milestone 8, before pilot day 14
- **Goal:** the day-30 numbers in the PRD's success metrics, from the database, for the platform admin: dues collected
  by the due date vs the baseline (`society_baselines`, 0018), median days to fix vs baseline, complaints closed with an
  after photo, households joined, weekly active households (privacy-safe: count distinct flats with any action that
  week; no per-person tracking or third-party analytics).
- **Approach:** one security-definer function per society (platform admin only), a page under the existing `/admin`.
  Mirror `committee_today` (0023) for the shape.

### T10. Small refinements (S each)
- Committee expenses page and the other committee screens: done (see the T10 note above).
- Pagination for long committee lists (flats with dues, invoices, activity) once a society has a year of data.
  *22 Oct: Billing → Recent invoices now shows 50 and has "Show more invoices" (`?n=`, up to 1,000); it used to stop at 30,
  which hid most of a 150-flat society's monthly run. Activity (100) and Payments (20 recent) still have fixed caps.*
- Uptime check: a free external monitor on `/` and `/login` (owner creates the account; document it in
  `docs/specs/operations.md`).

### Later (after Telugu sign-off and pilot numbers; don't start without the owner)
- Hindi and Urdu catalogs (`messages/hi.ts`, `ur.ts`; `READY_LOCALES` in `lib/i18n.ts`; RTL is already handled by
  `dirOf`). Committee screens in Telugu. Android app via Capacitor. Anything in the PRD's "Out of scope" list.
