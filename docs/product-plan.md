# Aangan: Product and Execution Plan

Society management for apartments and gated communities, launching in Hyderabad. Built on the CivicPulse MVP, which lives on as **Civic Mode**.

**Status:** Approved by the founder. Phase 0 is done (commit `f592a38`). Next: Phase 1, the v1 build (section 6.1), with customer discovery running alongside it.
**Last updated:** 2026-10-19
**Timeline:** first real society live in about **3½ weeks if you work full-time** (7–9 weeks part-time). The full product, including the gate module and accounting, takes about 6 months.

> Money, legal and tax items are marked **[VERIFY]**. Rates and rules change; confirm with a Chartered Accountant (CA), a lawyer and each vendor's current rate card before you commit. This plan is not legal or financial advice.

## Decisions made so far

| Topic | Decision | Where |
|---|---|---|
| Name | **Aangan**; CivicPulse stays as the name of Civic Mode | §1.1 |
| Who we sell to first | **Standalone apartments (20–150 flats)**, plus gated communities that keep MyGate for the gate and use Aangan **alongside** it for complaints, dues and money transparency | §1.2, §7 |
| Gate / visitor management | **Later** (Phase 3, about months 3–4). Once it ships, Aangan can fully replace MyGate | §6 |
| Pricing | Starter ₹799/building · Essential ₹15/flat · Complete ₹25/flat, + GST; no free-forever plan | §2.1 |
| Free trial | 30 days, free for societies and **₹0 cash cost to you**: free tiers, free WhatsApp windows, no paid channels for trials, enforced in code | §2.1.1, [ADR 0008](adr/0008-free-tier-first.md) |
| Residents' money | Goes straight to the society; v1 uses direct UPI (link + QR + UTR + bank-statement matching); Razorpay Route later; **Aangan never holds residents' money** | §2.3, [payments.md](specs/payments.md) |
| Login | WhatsApp "reverse OTP" (free), email code or Google as **equal choices**; Sign in with Apple on iPhone; 2FA for anyone handling money | [auth.md](specs/auth.md) |
| Apps | **Launch day = installable web app**; Android on the Play Store about days 18–25 (organisation account, or 12-tester closed test); **iPhone by month 3** with Sign in with Apple and native features | §6.1, [ADR 0009](adr/0009-launch-channels-and-store-rules.md) |
| Society's UPI ID | Must be the society's **business UPI ID / bank QR on its current account**, tested from GPay, PhonePe and Paytm at onboarding | §2.3, [payments.md](specs/payments.md) |
| Product style | A real working service from day one; no demo mode | §4 |
| Look | "Courtyard teal" palette, Plus Jakarta Sans, light + dark, WCAG 2.2 AA | [ui-ux.md](specs/ui-ux.md) |
| Stack | Next.js 16 · Supabase (Mumbai, free tier until first payment) · Cloud Run (Mumbai) · Gemini through `@aangan/ai` · npm workspaces + Turborepo | §3, [database.md](specs/database.md), [architecture.md](specs/architecture.md) |

## Specs

| Spec | Covers |
|---|---|
| [security.md](specs/security.md) | Data held, threat model, ASVS L2 checklist, DPDP Act, CERT-In, incident response, backups |
| [auth.md](specs/auth.md) | Login methods, WhatsApp reverse OTP, sessions, recovery, membership and joining, role × permission matrix |
| [payments.md](specs/payments.md) | Gateway comparison, resident dues flow, Aangan's subscription billing, ledger, reconciliation, billing support runbook |
| [ui-ux.md](specs/ui-ux.md) | Design tokens with measured contrast, typography for four scripts, navigation, key flows, accessibility, languages |
| [database.md](specs/database.md) | Every table and column, RLS policies, triggers, indexes, migrations, seeds, retention, backups, free-tier sizing |
| [architecture.md](specs/architecture.md) | Code layout and import rules, request lifecycle, errors/logging/config, AI gateway, ₹0 trial guard, notifications, files, jobs, mobile app, i18n, developer workflow |
| [platform.md](specs/platform.md) | Every other building block a complete service needs, API conventions, performance budgets |
| [operations.md](specs/operations.md) | Customer discovery, sales pipeline, onboarding, support, releases, testing, monitoring and alerts |

---

## 0. Where we started (the CivicPulse MVP)

A Next.js 16 hackathon app for reporting road issues: a 4-step Gemini chain (classify → duplicate check → grounded severity → routed report), a bounding-box photo overlay, a Leaflet map, and state kept in `localStorage` with no login or database.

| Kept | Reworked | Dropped |
|---|---|---|
| Next.js 16 / TypeScript / Tailwind v4 / shadcn; the AI streaming UI and bounding-box reveal; the map (for Civic Mode) | The Gemini chain becomes the AI helpdesk (one call per ticket, [ADR 0005](adr/0005-single-call-ai-helpdesk.md)); the 42 KB upload component gets split | `localStorage` state, fake counters, base64 image uploads, Nominatim geocoding at scale |

**Phase 0 (done):**
- The repo is now a monorepo: `apps/web`, `packages/ai`, `packages/ui`.
- Aangan is at `/` and CivicPulse at `/civic`.
- CI (lint, typecheck, tests, build, gitleaks), the Dockerfile and ADRs 0001–0005 are in place.
- Next.js is upgraded to 16.4.2, with 0 production vulnerabilities.

---

## 1. The product

### 1.1 Name: Aangan (decided)

"Aangan" means courtyard, the shared space of a home: warm, pan-Indian, and not a security brand. The other names considered were Basera, Darwaza, Nivaas and Mohalla.

**Before buying the domain or printing anything:**
1. Search the IP India trademark registry (classes 9 and 42), then **file** the trademark.
2. Check the `.in`/`.com` domains (or `getaangan.in`, `aangan.app`), the Play Store and the social handles.
3. **Known clash:** an unrelated iPhone app called "Aangan — Home Manager" (household-staff manager) exists. Use the store name **"Aangan: Society Manager"**, and have the trademark search cover classes 9 and 42 before printing anything.

### 1.2 Positioning

> **"Your society, run transparently. Complaints fixed, dues collected, money accounted for, in English, తెలుగు, हिंदी and اردو."**

**Who we sell to, in order:**
1. **Standalone apartments (20–150 flats)**, for example in Tolichowki, Mehdipatnam, Masab Tank, Kukatpally, Ameerpet, Himayatnagar and Manikonda.
   - Most have no app: WhatsApp groups and Excel only.
   - Dues chasing and complaint tracking are their daily pain.
   - The big apps ignore them.
2. **Gated communities already on MyGate/NoBrokerHood**, selling Aangan **alongside** them:
   - "Keep MyGate at the gate. Use Aangan for what it does badly: complaints that actually get fixed, dues and money transparency."
   - No switching cost, so the decision is easier.
3. **Builders at handover and facility-management companies**, after the gate module ships and Aangan can be the only app.

**What makes Aangan different:**
1. **An AI helpdesk that closes tickets.** Photo → category, priority, assignee and deadline → staff close it with a photo → the resident rates it.
2. **Money transparency.** Residents see what was collected and spent, which ends the most common fight in RWAs.
3. **Built around WhatsApp.** Login, alerts and pay links all work without "learning a new app".
4. **Local languages,** including Urdu (right-to-left), which competitors do poorly.
5. **No ads and no data selling,** written into the contract, and **the society owns its data** and can export it any time.
6. **No convenience fee on UPI dues.** Residents pay the society directly, so there's nothing to add on top. MyGate users complain about in-app payment fees.

| Incumbent | Strength | Weakness Aangan exploits |
|---|---|---|
| MyGate | Gate and visitor management, brand | Ads, privacy concerns, weak helpdesk and accounting, pricey for small buildings |
| NoBrokerHood | Free | Pushes NoBroker's own services; committees distrust "free" |
| ADDA / ApnaComplex | Accounting | Dated UI, poor resident experience |
| WhatsApp + Excel | Everyone already uses them | No accountability, no audit trail, dues chased by hand |

### 1.3 Users and roles

Residents (owners, tenants, family), committee (president, secretary, treasurer, members), facility managers, society staff, guards (with the gate module), external vendors (signed links, no account), auditors, and Aangan's platform admins. Each role's permissions are in [auth.md §7](specs/auth.md).

### 1.4 Feature map

**Tiers:** All = every paid plan · E = Essential and up (Starter gets these too) · C = Complete only.
**Phase:** v1 = launch (§6.1) · 2 = v1.x · 3 = gate module · 4 = accounting, vendors and Civic Mode · 5 = growth.

| # | Module | Features | Tier | Phase |
|---|---|---|---|---|
| 1 | Society onboarding | Setup wizard, towers and flats import (Excel template that copes with MyGate/ADDA exports), invite QR/link | All | v1 |
| 2 | Residents and households | Join → approval (auto if the phone matches the flat list), owner/tenant/family, tenancy end dates, vehicles, privacy controls | All | v1 |
| 3 | **AI helpdesk** | Photo/voice/text; AI category, priority, common-area vs in-flat; duplicate merge; auto-assign; deadlines + escalation; close with photo; rating; reopen | All | v1 |
| 4 | Notices | Read receipts, WhatsApp/push/email, attachments, emergency broadcast | All | v1 |
| 5 | Polls / AGM e-voting | One vote per flat, anonymous or named / quorum tracking, results PDF | All / C | v1 / 3 |
| 6 | Documents | Bylaws, minutes, NOCs, audit reports, access by role | All | v1 |
| 7 | **Maintenance billing** | **Billing heads**, each with its own split (by area, equal per flat, by usage); itemised invoices; one-off assessments; contingency %; **corpus and sinking funds as separate accounts**; late fees; GST where applicable; credit notes; advance credit; **opening balances imported per flat**; joint owners and who receives the bill | E | v1 |
| 8 | **Dues collection** | v1: UPI link + QR to the society, UTR check, bank-statement matching, offline entries with maker-checker, receipts. Later: Razorpay Route + per-flat virtual accounts | E | v1 / 2 |
| 9 | Transparency page | Collections, spending by category, corpus balance, complaint performance | E | v1 |
| 10 | Defaulter list and reminders | Ageing buckets, polite reminders, committee view | E | v1 |
| 11 | Expenses and accounting | Vendor bills with approvals, bank reconciliation, income vs expense, Tally export, auditor login | C | 4 |
| 12 | Amenity booking | Slots, rules, deposits and fees | C | 3 |
| 13 | **Gate and visitors** | Guard tablet app, pre-approved guests, deliveries, daily help attendance, parcels, vehicle log | C | 3 |
| 14 | Staff management | Roster, attendance, work orders, performance from complaint data | C | 3 |
| 15 | Vendors and AMCs | Vendor directory, AMC renewals, signed-link work orders | C | 4 |
| 16 | SOS and safety | Panic button → guards and committee; emergency contacts | All | 3 |
| 17 | Community | Events, classifieds, lost and found, helpers directory | All | 5 |
| 18 | Civic Mode | Outside-the-gate reports, map, GHMC-ready complaint export | All | 4 |
| 19 | Analytics | Collection %, ageing, complaint deadlines, engagement; platform usage and cost | E/C | v1 → 4 |
| 20 | Platform admin | Societies, plans, trials, billing state, feature flags, audited "act as", usage and cost | — | v1 |
| 21 | Usage charges | Water-tanker cost sharing, water-meter readings, generator/electricity usage (Excel import or staff entry) | E | 2 |
| 22 | Move-in / move-out | Tenant documents, lease dates, NOC, police-verification checklist, owner-initiated tenant onboarding | E | 2 |
| 23 | Parking and vehicles | Slot allocation, vehicle register, visitor parking rules | E | 2 |
| 24 | Elections and governance | Committee elections (nominations, voting, results), bye-law settings, minutes and members registers, annual filings **[VERIFY with lawyer]** | C | 3 |
| 25 | Asset register | Lifts, pumps, generator and other assets with purchase and warranty details, linked to AMC renewals | C | 4 |
| 26 | NRI owners and caretakers | International phone numbers, reminders in the owner's time zone, a caretaker role for a relative who manages the flat | All | v1 |

---

## 2. Business model and payments

### 2.1 Pricing (charged to the society)

No free-forever plan. Every society gets a **30-day free trial**, then pays. All prices **+ 18% GST [VERIFY with CA]**.

| Plan | Price | For | Includes |
|---|---|---|---|
| **Free trial** | ₹0 for 30 days | Any society | Everything in Complete that has shipped, with cost caps (§2.1.1) |
| **Starter** | ₹799/month for the whole building | Up to 50 flats | Essential features, lower WhatsApp/AI quotas |
| **Essential** | ₹15/flat/month | 51+ flats | Residents, AI helpdesk, notices, polls, documents, billing, dues collection, transparency, WhatsApp alerts |
| **Complete** | ₹25/flat/month | Gated communities | Essential + gate/guard app, amenities, staff, AGM e-voting, accounting + Tally, vendors/AMC, advanced analytics, priority support |
| **FM Partner** | 25% off list (min. 5 societies) | Facility-management companies | Multi-society console, white-label option |

**Billing terms:**
- Billable flats = every flat, occupied or vacant.
- Minimum ₹1,999/month on per-flat plans.
- **Annual prepay:** pay 10 months, get 12.
- **Quarterly:** list price. **Monthly:** Starter only, through UPI AutoPay.
- **Onboarding fee:** ₹4,999, which includes data migration, committee training and lobby QR standees. Waived on annual prepay.
- **Pay after committee approval:** a society can start paying from the next quarter after its committee approves (§7.2).
- **Founding offer:** the first 10 paying societies get 25% off, locked for 24 months, for a case study.
- **Price lock:** the price is fixed for the term; increases are capped at 10% a year with 60 days' notice.

**Why these prices:**
- A 400-flat community moves about ₹14 lakh a month in maintenance; Complete (₹10,000/month) is about 0.7% of that.
- Incumbents reportedly charge ₹20–25/flat (unofficial).
- A low list price reads as "won't last" or "they'll sell our data", and leaves no room for discounts.

### 2.1.1 Free trial: 30 days, free for societies, ₹0 for you

**Why 30 days:**
- A trial has to cover one committee meeting and one full dues cycle.
- 14 days is too short for that; 60 days lets committees postpone deciding.
- The clock starts at **go-live** (10 residents joined), not at signup. Aangan does the setup on day 1 ([operations.md §2](specs/operations.md)).

**How a trial costs you nothing** ([ADR 0008](adr/0008-free-tier-first.md)):

| Cost | ₹0 approach for trials | When you start paying (always from revenue) |
|---|---|---|
| Database | Supabase **free tier** (staging + production) + **our own nightly encrypted backups** to R2's free 10 GB | First paying society, or 400 MB / 40k monthly users ([database.md §11](specs/database.md)) |
| Login | WhatsApp reverse OTP: the resident sends the first message, which is free | Never |
| WhatsApp alerts | Sent **only inside the free 24-hour window** opened when the resident messages us (e.g. at login). Meta doesn't charge for alerts in that window **[VERIFY]**. Outside it, trials use **push, the in-app inbox and email**. The committee can share notices to their WhatsApp group from their own phone for free | Paid alerts switch on when the society pays |
| AI helpdesk | Gemini on **Google for Startups credits** only; until credits are approved, trials get **rules-based categorisation** | Paid plans, within quota |
| Email | Resend free tier (3,000/month), used for login backup and receipts | At ~80% of the free limit |
| SMS | Not available on trials | Paid add-on only |
| Hosting, files, cache, monitoring | Free tiers (Cloud Run, Cloudflare, R2, Upstash, Sentry, PostHog, Better Stack) | At 80% of each free limit |
| Dues | Direct UPI to the society: no gateway, no fee | — |

**Enforced in code, not just intended** ([architecture.md §5.2](specs/architecture.md)):
- Every call that could cost money passes `spend.check()`, which refuses it for trial societies.
- Every paid call writes a `cost_event`.
- A database trigger rejects non-zero costs for trials.
- A nightly check alerts if any trial shows a cost above ₹0.
- The platform admin dashboard shows each society's cost this month; for trials it must read ₹0.

**Capacity before the first payment:**
- About **20–25 societies of 100 flats** fit in the free database for a year.
- Other free limits also cap how many trials can run at once: 200 simultaneous live connections, 50k monthly users, 500k background-function runs and 500k Redis commands a month. All are in the capacity table in [database.md §12](specs/database.md).
- Alerts fire at 80% of any limit. If a limit is near before anyone pays, **new trials pause**; nothing is ever billed to you.

**Not per-trial, but still real** (costs of being in business): the domain (~₹1,000/yr), the Play Store account (~₹2,100 one-time), and later the Apple account (~₹8,300/yr), which arrives after revenue.

**Trial end:**
- Reminders on day 20 and 27, with a usage summary: complaints fixed, dues collected, residents joined.
- Converting is one tap, or "pay from next quarter".
- If they don't pay, the society goes **read-only**: everything can be viewed and exported, but nothing new is created.
- Data is kept for 90 days, then deleted after a final notice.

**Abuse guard:** one trial per society; the committee president's phone is verified.

### 2.2 Unit economics

| Society | Revenue / month | Running cost / month | Gross margin |
|---|---|---|---|
| 40-flat building, Starter | ₹799 | ~₹80–120 (WhatsApp ~₹50, AI ~₹10, infra share) | ~87% |
| 150 flats, Essential | ₹2,250 | ~₹200–300 | ~88% |
| 400 flats, Complete (with gate) | ₹10,000 | ~₹450–700 | ~94% |

Payment-gateway fees are paid by the society or the resident, never by Aangan ([payments.md](specs/payments.md)).

### 2.3 Residents' money (summary)

- **Rule: Aangan never holds residents' money.** Holding it would make Aangan a payment aggregator, which needs RBI authorisation **[VERIFY]**.
- **v1:** each invoice has a UPI link and a QR code to the **society's own business UPI ID** (the bank-issued QR on its current account, never a committee member's personal UPI). NPCI ended UPI "collect" requests (person-to-person in Oct 2025, merchants from Feb 2026), so link + QR is the supported way to be paid. The resident enters the UTR, and the treasurer uploads the bank statement for automatic matching (with UTR-reuse and fake-screenshot guards) and confirms in one tap. No gateway, no fees, no approval wait.
- **Later:** Razorpay **Route** (the society as a KYC'd linked account) and **Smart Collect** (a virtual account per flat) for fully automatic matching. Cashfree is the backup, behind a swappable adapter.
- The ledger is double-entry, in integer paise, and append-only. Invoices are never edited; mistakes are fixed with credit notes.

Full detail: [payments.md](specs/payments.md).

### 2.4 Company, legal and compliance (in parallel with the build)

| Item | Why | When |
|---|---|---|
| Domain, company email | Credibility | Week 1 |
| **Private Limited company** (or LLP) | Razorpay KYC, contracts, fundraising | Start week 1; takes 2–4 weeks **[VERIFY]** |
| Current account, **GST registration** | Settlements; GST invoices for societies | After incorporation |
| **Trademark filing** (classes 9 and 42) | Protects the name | Month 1 |
| Meta Business verification + WhatsApp Business number | Login and notifications | Week 1 (can take days to 2 weeks) |
| Google for Startups credits; DPIIT Startup India; T-Hub | Free infrastructure, credibility, introductions | Month 1–2 |
| **D-U-N-S number** (free, from Dun & Bradstreet) → Google Play **organisation** account (exempt from the 12-tester rule) and Apple organisation account ($99/yr) | Publish the apps under the company | D-U-N-S right after incorporation (takes ~1–2 weeks); Play as soon as it arrives; Apple by month 2 |
| Privacy Policy, Terms of Service (with uptime and data-ownership clauses), Data Processing Agreement, Refund Policy, Grievance Officer page | DPDP; gateways require them | Before the first society goes live |
| CA (books, GST, TDS) and a lawyer (one-time document review) | Compliance | From incorporation |
| TRAI DLT registration | Only if a society insists on SMS | If needed |

Until the company exists, the first invoices can be issued as an individual or sole proprietor **[VERIFY with CA]**.

---

## 3. Architecture

### 3.1 Stack

| Layer | Choice | Notes |
|---|---|---|
| Web app | Next.js 16 (App Router), TypeScript strict | Route groups: `(marketing)`, `(auth)`, `(resident)`, `(committee)`, `(staff)`, `(guard)`, `(platform)`, plus `civic/` |
| UI | Tailwind v4, shadcn/Radix, Framer Motion, `next-intl` | Tokens in `@aangan/ui` ([ui-ux.md](specs/ui-ux.md)) |
| **Mobile** | **Installable web app on launch day**; **Capacitor** Android about days 18–25, iPhone by month 3 ([ADR 0009](adr/0009-launch-channels-and-store-rules.md)) | Same code; native push, camera, biometric unlock |
| Database | Supabase Postgres, Mumbai (free tier until first payment, own nightly backups); Drizzle; SQL migrations in git | [database.md](specs/database.md), [ADR 0002](adr/0002-supabase-postgres-mumbai.md), [ADR 0008](adr/0008-free-tier-first.md) |
| Auth | Supabase Auth + WhatsApp reverse OTP, email codes, Google, TOTP; passkeys later | [auth.md](specs/auth.md), [ADR 0006](adr/0006-authentication.md) |
| Files | Cloudflare R2 (private, signed URLs) | Free tier 10 GB |
| Hosting | Cloud Run, asia-south1, behind Cloudflare | [ADR 0003](adr/0003-cloud-run-hosting.md) |
| Jobs | Supabase `pg_cron` + Edge Functions; GitHub Actions for backups | |
| Rate limits | Upstash Redis | |
| AI | Gemini Flash-Lite → Flash through `@aangan/ai`; Vertex AI + startup credits | [ADR 0005](adr/0005-single-call-ai-helpdesk.md) |
| Messaging | WhatsApp Cloud API (direct, no reseller markup), FCM push, Resend email | `packages/notify` |
| Payments | Direct UPI (v1); Razorpay Route + Smart Collect (later); Cashfree backup | [ADR 0007](adr/0007-payment-gateway.md) |
| Monitoring | Sentry, PostHog, Better Stack (uptime and status page) | [operations.md §6](specs/operations.md) |
| CI/CD | GitHub Actions → Artifact Registry → Cloud Run (staging automatic, production manual) | [operations.md §4](specs/operations.md) |

**Monthly running cost:**
- **₹0 for infrastructure** while building and through trials (free tiers).
- Paid tiers start with the first paying society and are covered by its fee.
- Grows slowly with societies (§8).

How the code is organised and how each internal system works: [architecture.md](specs/architecture.md).

### 3.2 Repository layout (as built in Phase 0)

```
apps/web            Next.js app: Aangan (/) and Civic Mode (/civic)
apps/mobile         Capacitor shell (Phase 1)
packages/ai         @aangan/ai: Gemini client, model ladder, parsing (quotas and cache next)
packages/ui         @aangan/ui: tokens + shadcn primitives
packages/db         Drizzle schema, migrations, RLS policies + isolation tests (Phase 1)
packages/payments   ledger, invoices, UPI, bank-statement parsers, gateway adapters (Phase 1)
packages/notify     push/WhatsApp/email/in-app fan-out (Phase 1)
packages/i18n       en, te (v1); hi, ur (v1.x)
docs/               this plan, specs/, adr/
```

### 3.3 Multi-tenancy

One database with a shared schema. Every tenant table has `society_id`, RLS is on for every table, and one `has_permission()` SQL function backs both RLS and server code. CI runs isolation tests for every table. Detail in [security.md](specs/security.md) and [auth.md](specs/auth.md).

### 3.4 Data model (summary)

Main groups of tables:
- **Tenancy and people:** societies, blocks, units, profiles, memberships, roles.
- **Helpdesk:** categories, tickets, events, media.
- **Communication:** notices, polls, documents.
- **Billing and ledger:** rules, invoices, credit notes, double-entry ledger.
- **Payments:** UTR submissions, bank statements and matches, payments, allocations.
- **Plans and cost control:** entitlements, usage counters, `cost_events`.
- **Notifications:** inbox, deliveries, WhatsApp windows.
- **Platform:** audit log, consents, AI usage, imports/exports, subscriptions.
- Gate tables arrive in Phase 3.
- Added after research: opening balances, billing heads and funds, meter readings, parking, move requests, terms acceptances; elections tables in Phase 3.

Conventions:
- `uuid` v7 keys, `society_id` on every tenant table, RLS everywhere.
- Money in integer paise; append-only ledger and audit log.

**Every table, column, constraint, policy, trigger and index:** [database.md](specs/database.md).

### 3.5 Security (summary)

- RLS isolation tested in CI.
- WhatsApp reverse OTP + 2FA for money roles.
- Maker-checker on money actions.
- Two-person approval with a cooling-off period for bank-detail changes.
- Upload pipeline that strips location data.
- Masked phone numbers.
- Append-only audit log.
- DPDP roles: the society is the Data Fiduciary and Aangan the Data Processor.
- CERT-In 6-hour reporting.
- Nightly encrypted backups with monthly restore drills.
- **DPDP timeline:** the Rules were notified on 13 Nov 2025; the main obligations (notice, consent, security, breach reporting, rights, retention, children) apply from **13 May 2027** and cover processors like Aangan. Aangan is compliant from launch, which is also a sales point, since competitors advertise DPDP compliance.

Full spec: [security.md](specs/security.md).

---

## 4. AI engine: a real service, cheap and reliable

**No demo mode.** Every feature runs on real login, data and payment rails. There are three environments ([operations.md §4](specs/operations.md)):
- **local:** seed data, `MOCK_AI` allowed in unit tests only.
- **staging:** synthetic data, real services in test mode.
- **production:** real societies.

**Keeping AI cost near zero:**
1. **Compress photos** to about 1024 px on the phone.
2. **Never analyse the same photo twice** (content-hash cache).
3. **Skip the model when typed text is clear** ("lift not working in Tower B" is matched by rules).
4. **One structured call per ticket.** Duplicates are found in SQL and routing is a database lookup ([ADR 0005](adr/0005-single-call-ai-helpdesk.md)).
5. **Start cheap:** Flash-Lite first, Flash only when confidence is below 0.6.
6. **Per-plan quotas,** with every call logged in `ai_usage` and an alert at 2× the expected spend.
7. **AI failure never blocks a complaint:** the ticket is filed as "Uncategorised".
8. **Real residents' photos only go to Vertex AI or a paid key,** never a free tier that may train on them.

**Later AI features:**
- Auto-translation of notices.
- Monthly "society health" summaries for the AGM.
- Predictive maintenance (repeated leaks in one stack).
- A WhatsApp bot for complaints and dues.
- Telugu/Urdu voice complaints.
- Bill OCR for expenses.

---

## 5. UI/UX (summary)

- Minimal, calm and trustworthy: Courtyard teal + marigold, warm stone neutrals, Plus Jakarta Sans plus Noto fonts for Telugu, Hindi and Urdu.
- Every text colour pair is measured at WCAG AA in light and dark mode.
- **Three-tap rule** for raising a complaint, paying dues and approving a visitor.
- Resident bottom tabs: Home · Helpdesk · Dues · Notices · More.
- Committee sidebar on desktop; guard tablet with huge buttons.
- Designed for languages and right-to-left from the start, plus a Large-text setting for elderly residents.
- Hallway tests with 5 residents and 2 committee members before each module ships.

Full spec: [ui-ux.md](specs/ui-ux.md).

---

## 6. Roadmap

### 6.1 Phase 1: v1, the first real society

**v1 scope (option a: alongside MyGate, standalone apartments first):**
- **Society setup:** flat import, invite QR, join with approval, membership.
- **Login:** WhatsApp reverse OTP, email, Google, 2FA for money roles.
- **AI helpdesk:** assignment, deadlines, photo proof, rating.
- **Notices, polls, documents.**
- **Billing:** invoices, UPI link + QR, UTR submission, **bank-statement matching**, offline entries with maker-checker, receipts, defaulter list, transparency page.
- **Platform admin:** trials, entitlements, caps, billing state.
- **Migration and money basics:** opening balances per flat, billing heads with split methods, corpus/sinking funds, joint owners.
- **Society UPI check:** business UPI ID required, with a ₹1 test from GPay, PhonePe and Paytm at onboarding.
- **NRI owners:** international phone numbers, a caretaker role, reminders in their time zone.
- **Languages:** English + Telugu.
- **Apps:** the **installable web app is the launch vehicle on day 18**. The Android app (Capacitor) follows on the Play Store about days 18–25 ([ADR 0009](adr/0009-launch-channels-and-store-rules.md)).
- **Email:** Resend as the login and receipt email provider from day 1 (Supabase's built-in sender allows only 2 emails an hour).
- **Security essentials from [security.md §8](specs/security.md)**, monitoring, backups and the legal pages.

| Working days (full-time) | Build | You, in parallel |
|---|---|---|
| 1–3 | Supabase staging + production; schema; RLS + isolation tests; login (email + Google first, WhatsApp as soon as Meta approves) | Domain, company email, Meta verification, start incorporation; **first discovery conversations** |
| 4–7 | Society setup wizard, flat import, invite QR, join/approval, roles, app shells (resident tabs, committee sidebar, platform admin), Telugu catalogue | 5+ discovery conversations; collect a pilot's flat list and UPI ID |
| 8–13 | Built in parallel sessions: (a) AI helpdesk; (b) notices + polls + documents; (c) billing + UPI + UTR + bank-statement matching + receipts | 5+ more conversations; proposal template; Privacy/Terms/DPA drafts |
| 14–16 | Join everything up; notification fan-out; trial and entitlements; Android build; Play Store internal testing | Play Store listing; translations reviewed |
| 17–18 | Security pass (ZAP + checklist), backup restore drill, monitoring, end-to-end suite on staging → **go live with the first pilot society** | Onboarding call; QR standee; **2 signed pilot letters** |

**Part-time:** the same steps take about **7–9 weeks**. Parallel sessions help with code, not with conversations or approvals.

**What could slow it down:**
- **Meta verification:** email and Google login are equal options from day 1, so it doesn't block launch.
- **Play Store:**
  - With an organisation account (needs the company's D-U-N-S number), only the 1–3 day review applies.
  - With a personal account, Google requires a **closed test with 12 testers for 14 days**, so start it on day 4 with pilot residents.
  - The web app launches on day 18 either way.
- **WhatsApp login:** Meta restricts sending login codes to +91 numbers, and the user-sends-the-code design isn't officially documented. Test it in week 1.
- **Finding the first pilot society:** start conversations on day 1.

### 6.2 Phases after v1

| Phase | When (full-time) | Scope |
|---|---|---|
| **2: v1.x** | Weeks 5–10 | Usage charges from meter readings (water tankers, generator, electricity); move-in/move-out with tenant documents, NOC and police-verification checklist; parking slots and vehicles; Hindi + Urdu (RTL); offline mode; vendor signed links; referral programme; Aangan's own subscription billing automated; **Razorpay Route + Smart Collect** once company KYC is done; **iPhone app** (month 3, with Sign in with Apple, in-app account deletion and native features per [ADR 0009](adr/0009-launch-channels-and-store-rules.md)); external feedback fixes |
| **3: Gate module** | Months 3–4 | Guard tablet app (offline), visitor pre-approval, deliveries, daily help, parcels, vehicle log, SOS, amenities, staff attendance, AGM e-voting, **committee elections and governance** (bye-law settings, minutes and members registers under the Telangana Apartments Act 1987 **[VERIFY with lawyer]**). **Now Aangan can replace MyGate** and sell to gated communities, builders and FM companies |
| **4: Money and Civic** | Months 4–6 | Asset register linked to AMC renewals; DPDP readiness review (month 6); expenses with approvals, bank reconciliation, income/expense reports, Tally export, auditor login; vendors and AMC renewals; FM multi-society console; **Civic Mode relaunch** (new map tiles, shared AI engine, GHMC-ready export) |
| **5: Growth** | Month 7+ | WhatsApp bot, AI health reports, predictive maintenance, community features, vendor marketplace (commission), IoT (water-tank sensors, lifts), next city: Bengaluru → Pune → Chennai |

---

## 7. Go-to-market in Hyderabad

### 7.1 Customer discovery first

Talk to **15 committees in the first 2 weeks**, while v1 is being built: script, pipeline and decision rules in [operations.md §1](specs/operations.md). Discovery confirms (or changes) three assumptions before they become expensive:
- Dues and complaint tracking are the top pains.
- ₹15/flat or ₹799/building is acceptable.
- Committees will try Aangan alongside MyGate.

### 7.2 How committees buy

- Spending usually needs a **managing-committee resolution**, sometimes the **AGM**, and committees change every year.
- A trial can succeed and still take 2–3 months to convert.
- **Aangan's answers:**
  - A one-page **proposal** the president can table (English + Telugu).
  - A **"start paying from next quarter after approval"** option.
  - Timing the trial so it ends just before a committee meeting.
  - Mapping the decision-makers in the pipeline sheet.

### 7.3 Playbook

- **Founder-led:**
  - Visit committees in person and show the live app on a phone in Telugu.
  - Start the trial in the meeting; set-up is done for them.
- **Offer:** 30-day trial, free data migration (including opening balances), **no convenience fees on UPI dues**, lobby QR standee, founding-society pricing for the first 10.
- **Proof:** after 3 societies, case studies with numbers ("dues on time 62% → 91%", "complaints closed 4.1 → 1.3 days").
- **Referral:** 2 months free per referred society that pays.
- **Content:** Telugu/English reels and posts on running an RWA, GST on maintenance, handling defaulters.
- **Partners:** T-Hub; RWA federations; local FM companies (after Phase 3).

### 7.4 When to change course

Fewer than 2 of the first 5 trials converting within 90 days, fewer than 40% of flats joining, or most requests being for the gate each trigger the actions in [operations.md §1.4](specs/operations.md).

### 7.5 Numbers to watch weekly

- Conversations held
- Trials started
- % of flats joined by day 30
- % of dues paid on time
- Complaint deadline hit rate
- Weekly active residents
- Trial → paid conversion
- AI and WhatsApp cost per society
- Committee NPS
- Churn

---

## 8. Budget and milestones **[VERIFY all ₹ figures]**

### 8.1 Cash budget, months 1–6

| Item | M1 | M2 | M3 | M4 | M5 | M6 |
|---|---|---|---|---|---|---|
| One-time: domain ₹1k, Play ₹2.1k, trademark (2 classes) ~₹9k, incorporation ~₹10–15k, legal documents ~₹15–25k, QR standees ~₹1k | ~₹40–55k | — | — | — | — | — |
| Apple developer ($99/yr) | — | ~₹8.3k | — | — | — | — |
| Supabase Pro (from the first **paying** society, about month 2) | ₹0 | ₹2.1k | ₹2.1k | ₹2.1k | ₹2.1k | ₹2.1k |
| Company email | ₹0.2k | ₹0.2k | ₹0.2k | ₹0.2k | ₹0.2k | ₹0.2k |
| Cloud Run, R2, Redis, monitoring (mostly free tiers) | ₹0–0.5k | ₹0.5k | ₹1k | ₹1k | ₹1.5k | ₹2k |
| WhatsApp messages (**paying societies only**; trials cost ₹0) | ₹0 | ₹0.3k | ₹1k | ₹2k | ₹3k | ₹4k |
| AI (after credits) | ₹0 | ₹0 | ₹0 | ₹0.5k | ₹1k | ₹1k |
| CA retainer | — | ₹3k | ₹3k | ₹3k | ₹3k | ₹3k |
| Part-time onboarding/sales help (from ~5 paying) | — | — | — | ₹10k | ₹12k | ₹15k |
| **Total** | **~₹40–55k** (one-time items) | **~₹14k** | **~₹7k** | **~₹19k** | **~₹23k** | **~₹27k** |

**About ₹1.3–1.5 lakh over 6 months**, excluding your own living costs and any hardware for the gate module. Month 1 is almost entirely one-time business setup; **trials themselves cost ₹0**, and every running cost after month 1 starts only once a society pays.

### 8.2 Milestones

| By | Target |
|---|---|
| End of week 2 | 15 discovery conversations; 2 pilot letters |
| Day 18 (full-time) | First society live |
| Month 2 | 3 societies live; first 2 paying |
| Month 3 | 5–8 paying; iPhone app; Razorpay Route live |
| Month 4 | Gate module live; first gated community fully on Aangan |
| Month 6 | 20 paying societies (about ₹60k recurring revenue a month at a ~₹3k average); costs covered; case studies published |

---

## 9. Team and advisors

| When | Who | Why |
|---|---|---|
| Now | You (founder) + Claude Code | Build, sell, support |
| From incorporation | CA (retainer) | Books, GST, TDS, invoice formats |
| Before go-live (one-time) | Lawyer | Terms, Privacy Policy, DPA, society contract |
| Per release | Freelance Telugu/Urdu/Hindi reviewers | Translation quality |
| ~5 paying societies | Part-time onboarding and sales person (Telugu + Urdu/Hindi speaking) | Onboarding calls, follow-ups, support; frees you to build |
| ~₹1.5 lakh monthly revenue or funding | Second developer | Speed on the gate module and accounting |
| ~20 societies | External penetration tester | Independent security check |

---

## 10. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| The assumptions about pains and price are wrong | Medium | High | Customer discovery from day 1; decision rules (§7.4) |
| Committees take months to approve spending | High | Medium | Proposal template, "pay from next quarter", trial timed to meetings |
| Gated communities won't add a second app | Medium | Medium | Sell to standalone apartments first; gate module in Phase 3 |
| Treated as a payment aggregator | Low (with direct-to-society design) | Severe | Never hold residents' money; legal review before Route |
| Fake UTRs / payment disputes | Medium | Medium | UTR uniqueness, bank-statement matching, screenshots never auto-confirm |
| Meta verification or WhatsApp policy delays | Medium | Medium | Email/Google login; push/email notifications |
| iPhone users miss notifications before the iOS app | High (until month 3) | Medium | WhatsApp alerts for key events; iOS app by month 3 |
| Data leak between societies | Low | Severe | RLS + isolation tests; audit log |
| UPI/gateway fee or rule changes | Medium | Medium | Fee handling per society; adapter for switching gateways |
| Free tiers change or are hit before the first payment (Supabase database, live connections, monthly users and functions; Upstash; Resend; Meta's free window) | Medium | Medium | Own backups; 80% alerts; pause new trials rather than pay; trials never depend on paid WhatsApp |
| Solo-founder capacity | High | High | Narrow v1; parallel build sessions; part-time help at 5 paying |
| Play Store's 12-tester / 14-day rule for personal accounts | High (if no organisation account) | Medium | Organisation account via D-U-N-S; otherwise start the closed test on day 4; the web app launches regardless |
| Supabase free-tier email (2/hour) and live-connection (200) limits | Certain | High if ignored | Resend for email from day 1; live updates only on active screens, polling fallback |
| WhatsApp reverse-OTP login blocked or changed by Meta | Medium | Medium | Email and Google are equal options from day 1; paid SMS only for paying societies |
| Residents pay to a personal UPI ID, or UPI apps limit payments | Medium | High | Business UPI ID required; ₹1 test from three apps at onboarding |
| iPhone app rejected (wrapper, missing Sign in with Apple, no deletion) | Medium | Medium | Native features, Sign in with Apple, in-app deletion before submission (ADR 0009) |
| Name clash with an existing "Aangan" app | Medium | Medium | Trademark search and filing in week 1; store name "Aangan: Society Manager" |
| Wrong balances because existing arrears weren't imported | High (without the import) | High | Opening-balance import, checked with the treasurer before go-live |
| CARTO map tiles now need a key (Civic Mode) | Certain | Low | Switch tiles in Phase 4 |

---

## 11. Open questions for you

1. **Time:** full-time or part-time? (This decides between ~3½ weeks and 7–9 weeks.)
2. **Company:** started incorporation yet? (Needed for Razorpay and GST; not for v1.)
3. **First pilot:** do you have a society in mind (your own, family's or a friend's)?
4. **Budget:** is ~₹1.5 lakh over 6 months workable?
5. **Languages:** who can review Telugu and Urdu translations?

## 12. This week's actions (for you)

- [ ] Buy the domain; set up company email.
- [ ] Create a private GitHub repo and tell me its name so I can push.
- [ ] Create Supabase projects `aangan-staging` and `aangan-prod` (Mumbai). Put keys in `apps/web/.env.local`, not in chat.
- [ ] Start Meta Business verification and get a WhatsApp Business number.
- [ ] Apply for Google for Startups cloud credits.
- [ ] Start company incorporation and trademark search/filing.
- [ ] Check classes 9 and 42 for "Aangan" (an unrelated "Aangan — Home Manager" iPhone app exists).
- [ ] Request a free **D-U-N-S number** as soon as the company is registered (needed for organisation app-store accounts).
- [ ] Line up **12+ pilot residents** willing to be Play Store testers, in case the personal-account route is needed.
- [ ] Ask the pilot society for its **business UPI ID / bank QR** and its **current dues and advances per flat**.
- [ ] Book 5 committee conversations for this week ([script](specs/operations.md)).
