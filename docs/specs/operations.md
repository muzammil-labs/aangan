# Operations spec

Part of the [Aangan plan](../product-plan.md). How Aangan is sold, onboarded, supported, released and kept running, by a solo founder at first.

## 1. Customer discovery and sales

### 1.1 Discovery (runs alongside the build from day 1)

Goal: **15 committee conversations in the first 2 weeks** and **2 signed pilot letters before launch day**.

**Who to talk to:** presidents, treasurers and secretaries of:
- Standalone apartments (20–80 flats) in Tolichowki, Mehdipatnam, Masab Tank, Kukatpally, Ameerpet, Himayatnagar, Manikonda.
- A few gated communities that already use MyGate.

Start with family, friends and neighbours, then local RWA WhatsApp groups and Facebook groups.

**Interview script (20 minutes, listen more than talk):**
1. How do you collect maintenance today? What % pays on time? How do you chase the rest?
2. How do residents report problems? How do you know they get fixed?
3. What do residents complain about most in the WhatsApp group?
4. What apps do you use today (MyGate, NoBrokerHood, ADDA, Excel)? What do you like and hate about them?
5. Who decides on spending for software? Does it need a committee meeting or the AGM? When is the next one?
6. If one app fixed the top two problems, what would it be worth per flat per month?
7. Would you try it free for 30 days with your committee?

**Record every conversation** in the pipeline sheet (below): society, size, current tools, top 3 pains, price reaction, decision process, next step.

**Decision rule:**
- Most committees name **dues collection** and **complaint tracking** as top pains → the v1 scope is confirmed.
- They name the gate → revisit the "alongside MyGate" positioning.
- Most balk at ₹15/flat → test Starter-style flat pricing for small buildings first.

### 1.2 Sales pipeline

A Google Sheet (move to a free CRM later) with these stages:

`Lead → Conversation done → Walkthrough on staging → Trial started → Trial reviewed → Committee approval pending → Paying → Churned`

Columns: society, contact, flats, plan fit, source, next action + date, notes.

**Weekly review:** move every row forward or note why not.

### 1.3 Committee proposal

A one-page PDF the president can table at a committee meeting:
- The problem in their own words (from the interview).
- What Aangan does.
- Price for their flat count.
- The 30-day trial.
- The "pay from next quarter after approval" option.
- The data-ownership promise.
- A contact number.

Available in English and Telugu.

### 1.4 When to change course

| Signal (first 90 days after launch) | Action |
|---|---|
| Fewer than 2 of the first 5 trials convert | Stop adding features; interview the 3 that didn't; change segment or pricing |
| Residents don't join (< 40% of flats in 30 days) | Fix onboarding before anything else |
| Committees like it but won't pay | Test flat-fee pricing or a lower Starter tier; consider an FM-company channel |
| Most asks are for the gate | Bring the gate module forward |

## 2. Onboarding a society (target: live within 48 hours)

| Step | Who | Time |
|---|---|---|
| 1. Signed trial request (WhatsApp/email is fine) | President | — |
| 2. Collect the flat list and **opening balances** (dues/advances per flat), the society's **business UPI ID / bank QR**, billing heads and funds, committee contacts | Aangan | Day 0 |
| 2b. ₹1 test payments from GPay, PhonePe and Paytm to the society UPI ID; confirm they reach the society's current account | Aangan + treasurer | Day 0 |
| 2c. Treasurer signs off the imported opening balances in the app | Treasurer | Day 1 |
| 3. Import flats; set up the committee accounts and roles; billing rule; complaint categories and staff | Aangan | Day 0–1 |
| 4. 45-minute onboarding call with the committee: approvals, posting a notice, raising and closing a complaint, issuing the first invoice, uploading a bank statement | Aangan + committee | Day 1 |
| 5. Lobby QR standee (A4, English + Telugu) + WhatsApp invite message for the residents' group | Aangan prints, committee posts | Day 1–2 |
| 6. **Go-live** = 10 residents joined; trial clock starts | — | Day 2 |
| 7. Day-7 check-in call; day-20 usage summary; day-27 conversion call | Aangan | Days 7 / 20 / 27 |

## 3. Support

| Channel | Who | Promise |
|---|---|---|
| WhatsApp Business number (in-app "Help" opens it) | Residents and committees | Reply within 4 working hours (9 am–8 pm, Mon–Sat) |
| Email (support@) | Committees, billing | Reply within 1 working day |
| In-app help centre | Everyone | Always available |
| Emergency line for committees (SEV1: payments or login down) | Committee only | 30 minutes, any hour |

- **Ticket hygiene:** every support conversation gets a label (bug, how-to, billing, feature request) in a simple support sheet. Look at the totals every Friday; repeated how-to questions become help-centre articles or UI fixes.
- **Billing issues** follow the runbook in [payments.md §6](payments.md).
- **Data requests** (export, correction, deletion) are logged and completed within 7 days ([security.md §4](security.md)).

## 4. Environments and releases

| Environment | Hosting | Data | Deploys |
|---|---|---|---|
| Local | `npm run dev` | Seed script (test society) | — |
| Staging | Cloud Run `aangan-web-staging` + Supabase `aangan-staging` | Synthetic only | Automatically on every merge to `main` |
| Production | Cloud Run `aangan-web` + Supabase `aangan-prod` | Real | **Manual promotion** of the exact image that passed staging |

**Pipeline**
```
PR:            lint → typecheck → unit + RLS tests → build → gitleaks → npm audit
Merge to main: same → build image (tagged with git SHA) → push to Artifact Registry
               → deploy staging → database migrations on staging → smoke + end-to-end tests
Release:       "Promote" workflow (manual) → migrations on production → deploy the same image
               → smoke tests → watch errors for 30 minutes
```

**Rules**
- **Database migrations are backward-compatible** (expand → migrate data → contract over two releases), so the previous app version keeps working and rollback is always possible.
- **Rollback:** route Cloud Run traffic back to the previous revision (one command, under 1 minute). Migrations are never rolled back destructively; a fix-forward migration is written instead.
- **Feature flags** switch off a broken module without a deploy.
- **Health checks:**
  - `/api/health`: process up, used by Cloud Run.
  - `/api/health/ready`: database and Redis reachable, used by uptime monitoring.
- **Configuration** is validated with zod at startup; the server refuses to start on a missing or bad variable.
- **Releases** go out Monday to Thursday, before 4 pm, never before a holiday, so problems are found while someone is watching.
- Every release has a short changelog entry; user-facing changes go in an in-app "What's new".
- **App stores:**
  - Android builds go to the Play internal or closed track first; the store listing waits for the organisation account (or the 12-tester, 14-day closed test).
  - iPhone builds go to TestFlight before review.
  - Store builds are needed only for native changes; web changes reach the apps automatically.

**Release checklist**
- [ ] CI green; end-to-end suite green on staging.
- [ ] Migrations reviewed for backward compatibility.
- [ ] Feature flag in place for anything risky.
- [ ] Translations complete for new strings.
- [ ] Changelog written.

## 5. Testing layers

| Layer | Tool | What it covers | When it runs |
|---|---|---|---|
| Unit | Vitest | Pure logic: ledger, allocation, parsers, AI output parsing, permissions helpers | Every PR |
| Database | Vitest + Supabase local (Docker in CI) | RLS isolation for every table; `has_permission` matrix; migrations apply cleanly | Every PR |
| Integration | Vitest + gateway test mode | Webhooks (replay, out of order), notifications (mocked providers), imports | Every PR |
| End-to-end | Playwright on staging | The four key flows (join, complaint, pay + confirm, committee approvals), each in English and Telugu, light and dark, mobile and desktop | Every merge to `main` + before promotion |
| Accessibility | axe in Playwright + manual TalkBack/VoiceOver | Key flows | Every merge + monthly manual |
| Load (later) | k6 | 50 societies × peak dues week | Before 50 societies |

**Coverage target:** 80%+ on `packages/*` (ledger and payments 95%+); the app is covered mainly by end-to-end flows.

## 6. Monitoring and alerts

| Signal | Source | Alert when | Goes to |
|---|---|---|---|
| Uptime of `/api/health/ready` | Better Stack | Down for 2 minutes | Phone call + WhatsApp |
| Error rate | Sentry | > 2% of requests in 10 minutes, or any new error in payments/auth | WhatsApp |
| Payment reconciliation | Nightly job | Any mismatch | Email + WhatsApp (and the society's treasurer) |
| Webhook failures | `payment_events` / WhatsApp webhook logs | 3 failures in a row | WhatsApp |
| Backup job | GitHub Actions | Failed, or older than 26 hours | Email |
| Email delivery | "Deliver notifications" workflow (hourly) and the `emails still waiting` count in `inbox_items` (`email_state` pending or sending) | Workflow failed twice in a row, or items stuck in `sending`/`pending` for more than 3 hours on a weekday | Email |
| Web push | Same hourly run and the same moments as email (`deliverNotifications`) | `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (and optionally `VAPID_SUBJECT`) on the site, from `node scripts/vapid-keys.mjs` | Off until the keys exist (the account switch is hidden). Only people who turned it on for a device get pushes; items older than 12 hours are skipped; devices the push service reports gone are removed |
| Committee reminders | pg_cron daily at 09:05 IST (`app.queue_contract_reminders()`, `app.queue_report_ready()`, migration 0030) | None | Contracts ending in 30 and 7 days; on the 1st, last month's report is ready. Each queued once per person; delivered by email and push like everything else in the inbox |
| Money check | GitHub Actions daily at 02:10 IST (`.github/workflows/money-check.yml`) calling `POST /api/jobs/money-check` | Repo secrets `APP_URL` and `JOBS_SECRET` (as for email); `PLATFORM_ADMIN_EMAILS` and `RESEND_API_KEY` on the site | Asks `money_invariants()` (migration 0033): ledger balanced, each invoice's paid amount = its allocations + advance applied, each payment fully split. All well: 200. A problem: the run fails (GitHub emails the owner) and the platform admins get an email with counts only. Nothing is changed automatically |
| Error monitoring | Server errors (`instrumentation.ts`) and browser errors caught by the error pages (`/api/report-error`) | `SENTRY_DSN`, optionally `SENTRY_ENVIRONMENT`, on the site | Off without a DSN. Sends only the error type and a scrubbed message, the route and the error digest: no request data, headers, cookies, user ids or IP addresses; emails, phone numbers and long numbers are blanked. Needs no extra allowed host in the security headers |
| Journeys on staging | GitHub Actions nightly at 03:00 IST and by hand (`.github/workflows/journeys.yml`) | Repo secrets `STAGING_SUPABASE_URL`, `STAGING_SUPABASE_ANON_KEY`, `STAGING_SUPABASE_SERVICE_ROLE_KEY`, `STAGING_PLATFORM_ADMIN_EMAILS` (the aangan-staging project only, never production) | Runs `npm run test:journeys` with real one-time sign-in links for the demo president, treasurer and resident, `MOCK_AI` on. Does nothing without all four secrets. The demo society must have been seeded once from the owner's machine |
| Dues reminders | pg_cron job `aangan-dues-reminders` (09:00 IST); `dues_reminders_sent` | No new rows for 2 days while invoices are overdue | Email |
| AI and WhatsApp spend | `ai_usage`, `notifications.cost_paise` | A society at 2× its expected spend; daily total above budget | Email |
| Database | Supabase | CPU > 80% for 10 minutes; storage > 80% | Email |
| Free-tier usage (database, Auth users, live connections, functions, egress, Redis, email, error/analytics quotas) | Weekly script reading each provider's usage | Any limit above 80% | Email; pause new trials before anything costs money |
| Login abuse | Rate-limit logs | > 100 blocked login starts in 10 minutes | WhatsApp |
| Certificates and domains | Better Stack | Expiring within 14 days | Email |

**Scheduled jobs (as built)**

| Job | Where it runs | Needs | If it stops |
|---|---|---|---|
| Nightly backup | GitHub Actions, 02:00 IST | `BACKUP_DATABASE_URL`, `BACKUP_PASSPHRASE` | Restore point ages; the nightly restore test also fails |
| Complaint escalation | pg_cron in the database, every 15 minutes | Nothing | Overdue complaints are not escalated to the president |
| Dues reminders | pg_cron in the database, 09:00 IST (`app.queue_dues_reminders`, migration 0021) | Nothing | No reminder is queued; run `select app.queue_dues_reminders()` as `service_role` to catch up (each invoice and stage goes once, so it is safe to repeat) |
| Email delivery | GitHub Actions hourly at :07, calling `POST /api/jobs/notify` | Repo secrets `APP_URL` and `JOBS_SECRET` (same value as the site's `JOBS_SECRET`, 32+ characters); `RESEND_API_KEY` on the site | Emails still go out right after most actions; the hourly run only catches the rest (reminders, escalations, held-over night items). Items older than 48 hours are skipped, never sent late |

Quiet hours are 10 pm to 7 am India time: non-urgent email waits for the 7 am run. Rotating `JOBS_SECRET`: change it on the site and in the repo secrets in the same sitting; between the two changes the hourly run gets a 401 and does nothing, which is safe.

**One person on call:** you, with alerts tuned so only SEV1/SEV2 wake you at night. The incident steps are in [security.md §5](security.md).

**Incident runbook (SEV1)**
1. Acknowledge the alert.
2. Post "investigating" on the status page.
3. Contain: feature flag off / roll back the revision / revoke the key.
4. Message affected committees on WhatsApp.
5. Fix.
6. Status page "resolved".
7. Write-up within 5 days.

## 7. Accounts and access register

Keep a private list (in a password manager, never in the repo) of every account and who can access it:
- Domain registrar and Cloudflare
- Google Cloud
- Supabase
- GitHub
- Meta Business / WhatsApp
- Razorpay, Cashfree
- Resend
- Sentry, PostHog, Better Stack, Upstash
- Google Play, Apple Developer
- Company bank, GST portal

Turn on 2FA on every one. Review the list every quarter.
