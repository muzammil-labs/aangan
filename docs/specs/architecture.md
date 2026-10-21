# Software architecture spec

Part of the [Aangan plan](../product-plan.md). How the code is organised and how its internal systems work. The data layer is in [database.md](database.md), the building-block checklist in [platform.md](platform.md), and releases and testing in [operations.md](operations.md).

## Summary

- **One Next.js 16 app** (`apps/web`) serves every interface: marketing, residents, committee, staff, guard, platform admin and Civic Mode. The **Capacitor** shell (`apps/mobile`) wraps it for Android and iPhone.
- **Business logic lives in packages, not in pages.** Pages and Server Actions are thin: validate → authorise → call a service → return. Services are plain TypeScript functions that can be unit-tested without Next.js.
- **Every write follows the same path** (section 3): zod validation → permission check → idempotency → database transaction (RLS on) → audit → notifications queued.
- **Internal systems** with one owner each:
  - AI gateway (`@aangan/ai`)
  - notifications (`@aangan/notify`)
  - payments and ledger (`@aangan/payments`)
  - files (`@aangan/files`)
  - plans and limits (`@aangan/billing-plans`)
- **Cost safety is code, not policy.** Every paid call goes through one `spend()` check that refuses for trial societies (section 5.2).

## 1. Code layout and dependency rules

```
apps/
  web/                    Next.js app
    app/                  routes only: layouts, pages, Server Actions, route handlers
      (marketing) (auth) (resident) (committee) (staff) (guard) (platform)  civic/
      api/webhooks/*      WhatsApp, Razorpay, Cashfree
      api/health          liveness / readiness
    components/           app-specific UI (feature folders: helpdesk/, dues/, notices/ …)
    lib/                  request helpers: session, current society, action wrapper
  mobile/                 Capacitor config, native plugins, app icons, store assets
packages/
  db/                     Drizzle schema, migrations, RLS SQL, typed queries, seed, RLS tests
  core/                   domain services: societies, memberships, tickets, notices, polls, billing
  payments/               ledger, invoices, UPI, bank-statement parsers, gateway adapters
  ai/                     Gemini client, model ladder, prompts, schemas, quotas, cache
  notify/                 channel router, templates, providers (FCM, WhatsApp, Resend), inbox
  files/                  R2 signed uploads, image processing, PDF generation
  billing-plans/          entitlements, usage counters, spend() guard, trial logic
  i18n/                   message catalogues en/te/hi/ur, formatters
  ui/                     design system (tokens, primitives)
  config/                 zod-validated environment schema, shared constants
```

**Who may import whom** (enforced with ESLint `import/no-restricted-paths`):

| Layer | May import | Must not import |
|---|---|---|
| `apps/web/app` (routes) | `lib`, `components`, any package | — |
| `apps/web/components` | `ui`, `i18n`, types from packages | `db`, server-only packages |
| `packages/core`, `payments`, `notify`, `ai`, `files`, `billing-plans` | `db`, `config`, each other through public `index.ts` only | Next.js, React |
| `packages/db` | `config` | Any other package |
| `packages/ui`, `i18n` | Nothing server-side | `db`, `core`, … |

Server-only modules start with `import "server-only"`, so importing them into a client component fails the build.

## 2. Rendering and data fetching

| Need | Pattern |
|---|---|
| Page data | **Server Components** call `core` services with the user's Supabase session (RLS applies) |
| Mutations | **Server Actions** wrapped in `action()` (section 3) |
| Live updates | Supabase Realtime in small client components (ticket status, payment confirmed, approvals) |
| Lists | Cursor pagination; streaming with `<Suspense>` and skeletons |
| Client state | URL search params for filters; React state for forms; **no global client store** (no Redux) |
| Forms | React Hook Form + the same zod schema the server uses |
| Caching | Next.js caching only for public marketing pages; tenant data is always fetched per request (`dynamic`) so no society sees another's cached page |

## 3. The request lifecycle (every write)

```
Client form ─▶ Server Action: action("tickets.create", schema, handler)
   1. Parse input with zod                     → 422-style field errors on failure
   2. Load session + active society            → redirect to login / pick society
   3. has_permission(society, "tickets.create") → forbidden error
   4. Rate limit (Upstash) + idempotency key   → return the earlier result on a repeat submit
   5. Call core service in a DB transaction (RLS on as the user)
   6. Service writes audit_log rows (or triggers do)
   7. Service enqueues side effects: notify(), AI analysis job, exports
   8. Return typed result { ok: true, data } | { ok: false, error: { code, message, fields } }
   9. revalidatePath for the screens that changed
```

`action()` lives in `apps/web/lib/action.ts`. It also attaches the request ID, logs duration and outcome, and turns thrown `AppError`s into the error shape. Every Server Action uses it, and a lint rule enforces that.

## 4. Errors, logging and configuration

**Errors**
- Domain code throws typed `AppError`s with a stable `code` (`utr_already_used`, `trial_limit_reached`, `forbidden`, `not_found`, `conflict`, `rate_limited`) and an i18n message key. The user sees a translated message; the code is for clients and logs.
- Unexpected errors become `internal_error` with a request ID; the details go to Sentry only.
- External calls (Gemini, WhatsApp, Resend, gateways) have timeouts, at most 3 retries with exponential backoff for idempotent calls, and a circuit breaker that turns the feature off for 5 minutes after repeated failures. The product keeps working: tickets without AI, notifications via the inbox.

**Logging**
- JSON logs (pino) to stdout → Cloud Logging, with fields `level, msg, requestId, userId, societyId, action, durationMs`.
- A redaction list strips phone numbers, emails, codes, tokens, UTRs and file names.
- Levels: `info` for business events, `warn` for handled problems, `error` for failures. No `console.log` in committed code (lint rule).

**Configuration**
- `packages/config/env.ts` validates every environment variable with zod at startup; the server refuses to start if anything is missing.
- `NEXT_PUBLIC_*` variables are listed explicitly; nothing secret is ever public.
- `.env.example` documents every variable; secrets come from Secret Manager in staging and production.

## 5. Internal systems

### 5.1 AI gateway (`@aangan/ai`)

```
analyzeTicket(societyId, input) ─▶ spend.check("ai_call")  ── refused (trial without credits, or quota hit)
                                         │                   └─▶ rules classifier (keywords per language) → result
                                         ▼
                                   cache lookup (image sha256)  ── hit → result
                                         ▼
                                   rules shortcut for clear text ── match → result
                                         ▼
                                   Gemini Flash-Lite (one structured call, zod schema, 8 s timeout)
                                         ├─ confidence < 0.6 → Gemini Flash
                                         └─ error/timeout → fallback model → rules classifier
                                         ▼
                                   ai_usage row + cost_event (₹0 on credits)
```

- Prompts are versioned files in `packages/ai/prompts/`; any change needs the evaluation set (about 50 labelled society photos) to stay above 85% category accuracy.
- The model only *suggests* category and priority; the resident can change them.
- AI never decides money, permissions or assignments by itself.

### 5.2 Plans, limits and the ₹0 trial guard (`@aangan/billing-plans`)

- `entitlements(plan)` + `feature_overrides(society)` decide what a society can use.
- `spend.check(societyId, kind)` runs before every call that could cost money (WhatsApp template, AI call, SMS, paid email):

| Society state | WhatsApp template outside the free window | AI call | SMS |
|---|---|---|---|
| Trial | **Refused** → fall back to free channels | Allowed only on credits (cash cost ₹0); otherwise rules | **Refused** |
| Paid plan within quota | Allowed | Allowed | Add-on only |
| Paid plan over quota | Refused + committee told | Rules fallback | Refused |

- Every allowed paid call writes a `cost_event`. A database trigger rejects non-zero costs for trial societies (defence in depth).
- A nightly job alerts if any trial shows a cost above ₹0.

### 5.3 Notifications (`@aangan/notify`)

`notify({ to, category, template, data, urgency })` decides channels per recipient:

1. **Always** write an `inbox_items` row (free, never lost).
2. **Push** (FCM / web push) if the person has a registered device. Free.
3. **WhatsApp:**
   - If the person's 24-hour window is open (they messaged us, for example to log in): send it free.
   - Otherwise: only if `spend.check` allows a paid template, so **never for trials**.
4. **Email** for receipts and when no push device exists (Resend free tier; daily cap respected).
5. Quiet hours (10 pm–7 am) delay non-urgent messages; emergencies (SOS, building alerts) ignore them.

**As built (migration 0021, `apps/web/lib/outbox.ts`):** the inbox is the outbox.
- Every `inbox_items` row carries an `email_state`.
- `claim_email_batch()` (service role):
  - claims each item once (`for update skip locked`);
  - skips people with no email, kinds switched off in `notification_prefs` (money / complaints / notices) and items older than 48 hours;
  - holds non-urgent items from 10 pm to 7 am India time. Pinned notices are urgent.
- The app groups each person's items into one email (`lib/digest.ts`) and records the outcome with `finish_email_batch()`.
- Delivery runs:
  - right after an action, through `after(() => deliverEmails({ societyId }))`;
  - and hourly, from the "Deliver notifications" workflow calling `POST /api/jobs/notify` with `JOBS_SECRET`.
- Notices are emailed only when marked important.
- Dues reminders (3 days before, 1 and 7 days after the due date) are queued daily at 09:00 IST by `app.queue_dues_reminders()` on pg_cron.
- Web push is next. WhatsApp waits for Meta verification.

Plus:
- **"Share to WhatsApp group"** on notices: the committee member's own phone posts a prefilled message with a deep link. Free.
- Templates live in `packages/notify/templates` with all four languages, using WhatsApp-approved template names.
- Delivery runs in a background job with retries; failures are recorded on `notifications`.

### 5.4 Files (`@aangan/files`)

```
Client asks for an upload slot → server checks permission + size/type → signed R2 PUT URL (5 min)
Client compresses image (≤ 1600 px, JPEG/WebP) and uploads straight to R2
Server job: verify magic bytes → re-encode with sharp (removes EXIF/location) → store dimensions + sha256
Reads: short-lived signed GET URLs (10 min); never public buckets
PDFs (invoices, receipts, poll results): @react-pdf/renderer on the server → R2 → signed link
```

### 5.5 Background jobs and schedules

| Job | Trigger | Runs in |
|---|---|---|
| Invoice run | Billing rule schedule (`pg_cron`) | Edge Function → `core.billing` |
| Due / overdue reminders | Daily 9 am IST | Edge Function |
| Ticket deadline escalation | Every 15 min | Edge Function |
| Notification delivery + retries | Queue table polled every minute (`FOR UPDATE SKIP LOCKED`) | Edge Function |
| AI analysis | Enqueued on ticket create | Edge Function (keeps page requests fast) |
| Bank-statement parse + match | On upload | Edge Function |
| Retention and clean-up | Nightly | `pg_cron` SQL |
| Trial lifecycle (day-20/27 reminders, read-only, deletion) | Daily | Edge Function |
| Backups + staging keep-alive | Nightly / daily | GitHub Actions |
| Reconciliation (gateway, later) | Nightly | Edge Function |

- Jobs are idempotent (safe to run twice) and record their runs in `job_runs`.
- A job that fails 3 times raises an alert ([operations.md §6](operations.md)).

### 5.6 Realtime

Supabase Realtime channels per society, subscribed only for rows the user can read (RLS applies to Realtime). Used for ticket status, payment confirmations, approvals, and (later) visitor approvals at the gate.

**Free-tier limit:** 200 simultaneous connections across *all* societies. So:
- Subscribe only on screens that need it (ticket detail, payments review, approvals).
- Disconnect after 2 minutes in the background or idle.
- Fall back to a 30-second refresh when a connection is refused.
- Track peak connections in the capacity check.

## 6. Mobile app (Capacitor)

- **One codebase:** the Capacitor app loads the deployed web app (`server.url`) with a bundled offline fallback page, so most updates ship without a store release.
- **Native plugins:** push notifications (FCM/APNs), camera, file picker, share sheet, app links, secure storage, status bar, **biometric unlock**.
- **Store rules ([ADR 0009](../adr/0009-launch-channels-and-store-rules.md)):**
  - The app must do more than show the website (Apple 4.2): native push, camera capture, Face ID / fingerprint unlock, a branded offline screen with cached Home/Dues/Notices.
  - Sign in with Apple on iPhone (4.8).
  - In-app account deletion (5.1.1(v)) plus the web deletion page.
  - An accurate Play Data safety form.
- **Launch order:**
  - The installable web app ships on day 7 ([one-week-build.md](../one-week-build.md)).
  - Android goes through a Play **organisation** account (D-U-N-S), or a 12-tester, 14-day closed test on a personal account.
  - iPhone ships in month 3.
- **Deep links:** `https://<domain>/t/<ticket>` and `/i/<invoice>` open in the app when installed (App Links / Universal Links), otherwise in the browser.
- **Store builds** happen only for native changes (new plugin, icons, permissions), built by a GitHub Actions workflow (Android first; iOS from month 3).
- **Guard tablet (Phase 3):** an offline queue in IndexedDB for gate entries, synced with idempotency keys when the network returns.

## 7. Languages (i18n) implementation

- `next-intl` with the locale stored on the profile; a URL prefix only on marketing pages (`/te/…`) for search engines.
- Message catalogues in `packages/i18n/messages/{en,te,hi,ur}.json` with ICU syntax. English is the source; a CI script fails if any key is missing in another catalogue.
- `<html lang dir>` set per locale; Urdu is `dir="rtl"`, and styling uses logical Tailwind classes only (lint rule bans `ml-*`/`mr-*`/`pl-*`/`pr-*`).
- Money, numbers and dates go through `formatMoney`, `formatDate` and `formatNumber` in `packages/i18n`, never hand-written.

## 8. Developer workflow and standards

**Local setup**
```
npm install
npx supabase start            # local Postgres + Auth in Docker
npm run db:migrate && npm run db:seed
cp .env.example apps/web/.env.local
npm run dev
```

**Branches and commits**
- Trunk-based: short-lived branches off `main`, merged through PRs with green CI.
- Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:` …).
- Squash-merge.

**PR checklist**
- [ ] Tests added or updated (unit for logic, RLS for new tables, end-to-end for changed flows).
- [ ] New strings in all catalogues.
- [ ] Migration is backward-compatible ([database.md §6](database.md)).
- [ ] No new paid call bypasses `spend.check`.
- [ ] Screens checked in light/dark, at 360 px, and in Telugu/Urdu ([ui-ux.md §9](ui-ux.md)).
- [ ] Security checklist items touched are still met ([security.md](security.md)).

**Coding standards**
- TypeScript strict, no `any` (use `unknown` + zod); prefer pure functions and immutable updates.
- Files under ~400 lines and functions under ~50 lines; split by feature, not by type.
- Name things after the domain (`confirmUtrSubmission`, not `handleClick2`).
- Comments explain *why*, not *what*.
- **Dependencies:** a new package needs a reason in the PR; prefer the platform (`Intl`, Web APIs) over libraries; pin exact versions for frameworks (Next.js, React).

**Testing:** layers, tools and coverage targets are in [operations.md §5](operations.md). Business logic in packages is written test-first (`ecc:tdd-workflow`).

**Docs:**
- Decisions that are hard to reverse get an ADR.
- Specs in `docs/specs` are updated in the same PR as the behaviour they describe.
- `CLAUDE.md` stays the quick-start for agents.

## 9. What exists today vs. what Phase 1 adds

| Exists (Phase 0) | Phase 1 adds |
|---|---|
| `apps/web` (Aangan home + Civic Mode), `packages/ai` (client, fallbacks, parsing), `packages/ui` (tokens, primitives), CI, Dockerfile | `packages/db`, `core`, `payments`, `notify`, `files`, `billing-plans`, `i18n`, `config`; `apps/mobile`; the `action()` wrapper; route groups for every interface; RLS tests; end-to-end suite |

## 10. Constraints from research (2026-10-19)

| Constraint | Design response |
|---|---|
| Supabase built-in email: 2 per hour | Supabase Auth uses **Resend as custom SMTP** from day 1; `packages/notify` sends receipts through Resend too |
| Supabase Realtime: 200 simultaneous connections (free) | Screen-scoped subscriptions, idle disconnect, polling fallback (section 5.6) |
| Upstash: 500k commands/month (free) | `rateLimit()` is applied only to login, code verify, AI, UTR submit and create actions, not to every request |
| Meta restricts login-code templates to +91 | Reverse OTP (user-initiated) + email + Google as equal choices; no dependence on authentication templates |
| UPI collect requests ended (P2P Oct 2025, merchants Feb 2026) | Only UPI intent links and QR codes are built; no collect flow |
| App-store rules | Section 6 and ADR 0009 |
| International phone numbers (NRI owners) | E.164 everywhere; `libphonenumber` validation; time-zone-aware scheduling in `notify` |
