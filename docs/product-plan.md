# Product Plan: CivicPulse → Gated-Community Platform (Hyderabad first)

**Status:** DRAFT, waiting for founder approval
**Date:** 2026-10-19
**Complexity:** Large (about 6 months to a full v1 for a solo founder working with AI tools; the first paying pilot comes at about week 12)

> Money, legal and tax items are marked **[VERIFY]**. Rates change often. Before you commit to any of them, confirm with a Chartered Accountant (CA) and with the vendor's current rate card. This plan is not legal or financial advice.

---

## 0. What exists today (what I found in the repo)

This is a Next.js 16 app, not a single HTML file, and it is a reasonable base to build on.

| Asset | Where | Keep / Rework / Drop |
|---|---|---|
| 4-step Gemini chain (classify → duplicate check → severity → routing), streamed over SSE, with fallback models and `MOCK_AI` mode | `civicpulse/app/api/analyze/route.ts` | **Keep the idea, rework it.** It becomes the AI Helpdesk engine. Society categories replace road categories. |
| Bounding-box overlay and reasoning reveal UI | `components/BoundingBoxOverlay.tsx`, `ReasoningReveal.tsx` | **Keep.** It is a real "wow" moment for residents and in sales meetings. |
| Upload flow (42 KB single component) | `components/upload-section.tsx` | **Split it.** It holds about 25 `useState`s in one file. Break it into hooks and steps. |
| Leaflet map, heatmap and clustering | `components/civic-map.tsx` | **Keep for Civic Mode** (the road product as a secondary interface). |
| State in `localStorage` (`lib/report-context.tsx`) | — | **Drop.** Replace it with the database. |
| Seed data (Hyderabad locations) | `lib/seed-reports.ts` | **Repurpose.** It becomes the local/staging test-society seed. |
| Tailwind v4, shadcn/radix, Framer Motion | `globals.css`, `components.json` | **Keep the stack** and replace the design tokens. |

**Gaps to close:**
- No authentication.
- No database.
- No multi-tenancy.
- The rate limiter is an in-memory counter, so it resets on every cold start.
- Images are sent as base64 JSON. This hits serverless body limits and leaks EXIF location data.
- Nominatim geocoding has a 1 req/s usage policy, so it is not usable at production scale.
- The README claims a "Command Center" whose stats come from fake counters (it starts at `1240`).

**Decision:** restructure in place. Keep the Next.js 16 / TS / Tailwind v4 baseline and port the AI engine and the good components into a new structure. A full rewrite would waste working parts. Patching the current structure would carry the hackathon shortcuts into a paid product.

---

## 1. The product

### 1.1 Name (decision needed)

Indian names, easy to say in Telugu, Hindi and Urdu, that carry "home/community" without sounding like MyGate:

| Name | Meaning | Feel |
|---|---|---|
| **Aangan** *(recommended)* | Courtyard, the shared space of a home | Warm, pan-Indian, community-first, not a security brand |
| **Basera** | Abode, a place you settle (Urdu/Hindi) | Soft, Hyderabadi-friendly |
| **Darwaza** | Gate/door, very Hyderabadi | Strong local identity, but sounds security-only |
| **Nivaas** | Residence (Sanskrit/Telugu usage) | Formal, trustworthy |
| **Mohalla** | Neighbourhood | Friendly, but may feel "not premium" to gated communities |

**[VERIFY] before you commit to a name:**
1. Search the IP India trademark registry (class 9 for software and class 42 for SaaS).
2. Check that the `.in` and `.com` domains are available, or a variant such as `getaangan.in` or `aangan.app`.
3. Check Play Store name collisions.
4. Check that the Instagram and X handles are free.

Keep "CivicPulse" as the brand name for **Civic Mode**, the road-issue product.

### 1.2 Positioning

> **"Your society, run transparently. Complaints fixed, dues collected, money accounted for, in English, తెలుగు, हिंदी and اردو."**

The incumbents and where they are weak:

| Incumbent | Strength | Weakness you exploit |
|---|---|---|
| MyGate | Gate and visitor management, brand | Ads in the app, privacy concerns, pricey for mid-size societies, weak on helpdesk and accounting |
| NoBrokerHood | Free | Pushes NoBroker's own services, and committees distrust the "free" model |
| ADDA / ApnaComplex | Accounting | Dated UI, poor resident experience |
| WhatsApp groups and Excel | Everyone already uses them | No accountability, no audit trail, dues chased by hand |

**Your wedge (what makes you different):**
1. **An AI helpdesk that actually closes tickets.** A resident photographs a leak. The AI classifies it, de-duplicates it against other reports, sets priority, assigns it to the society plumber, starts an SLA timer and escalates to the committee when the timer runs out. You already have 70% of this engine.
2. **Money transparency.** Every rupee collected and spent is visible to residents (the committee configures how much). This kills committee-trust fights, the #1 RWA pain point.
3. **Built around WhatsApp.** Notifications, reminders and payment links go to WhatsApp, with deep links into the app. Residents don't need to "learn a new app" to pay dues.
4. **Local languages,** including **Urdu (RTL)**, which no major competitor does well. That is a big edge in old-city and central Hyderabad.
5. **No ads, no data selling,** written into the contract. Committees care about this.
6. **Standalone apartments (up to 50 flats)** get an affordable flat-price Starter plan (₹799/month for the whole building). The big apps ignore this huge Hyderabad segment (Tolichowki, Mehdipatnam, Kukatpally, Ameerpet).

### 1.3 Users and roles

| Role | Device | Core jobs |
|---|---|---|
| **Platform super-admin** (you) | Web | Onboard societies, support, billing, abuse handling |
| **Committee** (President, Secretary, Treasurer, Members) | Web dashboard and mobile | Approve residents, set dues, approve expenses (maker-checker), notices, AGM voting, reports |
| **Facility Manager** (often from an FM company, may run several societies) | Web | Assign tickets, manage staff, vendors, amenities |
| **Resident**: Owner, Tenant, Family member | Mobile PWA / Android app | Raise tickets, pay dues, book amenities, approve visitors, polls |
| **Staff**: Guard, Plumber, Electrician, Housekeeping, Lift tech | Android (guard tablet, staff phone) | Gate logs, ticket work-orders with photo proof |
| **Vendor** (external AMC companies) | Web link or WhatsApp | Receive work orders and update status (no login needed, signed link) |
| **Civic Mode user** | Web | Report road and outside-the-gate issues (the old CivicPulse) |

### 1.4 Complete feature map

**Tiers:** All = every paid plan (Starter, Essential, Complete); E = Essential and up (Starter gets these too); C = Complete only. **Phases** refer to section 6.

| # | Module | Features | Tier | Phase |
|---|---|---|---|---|
| 1 | **Society onboarding** | Setup wizard, towers/blocks/flats import (CSV/Excel, with a template that copes with MyGate/ADDA exports), flat area (sq ft), parking slots, invite links/QR | All | 1 |
| 2 | **Residents and households** | Join request → admin approval (prevents strangers joining), owner/tenant/family, move-in/move-out, vehicles, pets, emergency contacts, privacy controls (hide my number) | All | 1 |
| 3 | **AI Helpdesk** ⭐ | Photo/voice/text complaint; AI category (plumbing, electrical, lift, water supply, STP, housekeeping, security, parking, noise, garden, pest, civil, other); common-area vs in-flat; duplicate merge ("12 others reported this"); priority; auto-assign by category and staff roster; SLA timers with escalation; staff close with "after" photo; resident rating; reopen | All | 2 |
| 4 | **Notices and communication** | Notices with read receipts, WhatsApp push, attachments, emergency broadcast, auto-translation | All | 2 |
| 5 | **Polls and AGM e-voting** | One vote per flat (owner only, if configured), anonymous or named, quorum tracking, results PDF | All (polls) / C (AGM) | 2 |
| 6 | **Documents** | Bylaws, minutes, NOCs, audit reports, access by role | All | 2 |
| 7 | **Maintenance billing** ⭐ | Billing rules (flat rate / per sq ft / per BHK / custom); periodic invoice generation; one-off charges (corpus, event); late fees; GST on maintenance where it applies; credit notes; advance credit; PDF invoices | E | 3 |
| 8 | **Online payments** ⭐ | UPI/cards/netbanking **paid directly into the society's bank account**; per-flat virtual accounts/UPI IDs for auto-reconciliation; WhatsApp payment links; auto receipts; offline entry (cash/cheque) with maker-checker | E | 3 |
| 9 | **Expenses and accounting** | Vendor bills, approvals (maker-checker), categories, bank reconciliation, income-vs-expense, defaulter list, Tally export, auditor read-only login | C | 6 |
| 10 | **Transparency dashboard** | Resident-facing: collections, spends by category, corpus balance, open complaints and SLA performance | E | 3 |
| 11 | **Amenity booking** | Clubhouse/courts/party hall, slots, rules, deposits and fees, cancellations | C | 5 |
| 12 | **Gate and visitor management** | Guard app; pre-approved guests (OTP/QR); deliveries (leave at gate); cabs; daily help with attendance; parcels; vehicle log; frequent-visitor passes; overstay alerts | C | 5 |
| 13 | **Staff management** | Roster, attendance (gate-logged), work orders, performance from ticket SLAs | C | 5 |
| 14 | **Vendors and AMCs** | Vendor directory, AMC contracts with renewal reminders (lift, DG, fire, STP, WTP), work orders over signed links | C | 6 |
| 15 | **SOS and safety** | Panic button → guards and committee; fire/medical contacts; incident log | All | 5 |
| 16 | **Community** | Events, classifieds/marketplace, lost and found, helpers directory with ratings | All | 7 |
| 17 | **Civic Mode** (CivicPulse) | Report outside-the-gate issues (roads, streetlights, drains); map; aggregate by locality; auto-formatted complaint for GHMC/HMWSSB with copy and share; a society can "adopt" its approach road | All | 6 |
| 18 | **Analytics** | Committee: collection %, ageing, ticket SLA, staff performance, resident engagement. Platform: usage, AI cost per society | E/C | 3–6 |
| 19 | **Platform admin** | Tenants, plans, subscriptions, feature flags, impersonation (audited), support inbox, AI usage and cost | — | 1–6 |

---

## 2. Business model and payment plan

### 2.1 Your revenue: pricing (SaaS charged to the society)

There is no free-forever plan. Every society gets a **30-day free trial**, then pays. All prices are **plus 18% GST [VERIFY with CA]**.

| Plan | Price | Who | Includes |
|---|---|---|---|
| **Free trial** | ₹0 for **30 days** | Any society (see 2.1.1) | **Everything in Complete**, on the real product, with cost caps |
| **Starter** | **₹799/month flat** | Standalone buildings, up to 50 flats | Everything in Essential, with lower WhatsApp/AI quotas |
| **Essential** | **₹15/flat/month** | Societies of 51+ flats that want the core | Residents and households, AI helpdesk, notices, polls, documents, SOS, maintenance billing, online dues, transparency dashboard, WhatsApp notifications, Civic Mode |
| **Complete** | **₹25/flat/month** | Gated communities | Everything in Essential, plus gate/visitor management and guard app, amenity booking, staff management, AGM e-voting, accounting and Tally export, vendors/AMC, advanced analytics, priority support |
| **FM Partner** | 25% off list (minimum 5 societies) | Facility-management companies | Multi-society console, white-label option |

**Billing terms:**
- **Billable flats** = every flat in the society, occupied or vacant. This is the industry norm, and it stops month-to-month haggling.
- **Minimum invoice** on per-flat plans: **₹1,999/month**.
- **Annual prepay:** pay for 10 months, get 12 (about 17% off). **Quarterly:** list price. **Monthly:** Starter only, through UPI AutoPay.
- **Onboarding fee:** ₹4,999 one-time. It covers data migration from Excel/MyGate, a committee training session and lobby QR standees. It is **waived on annual prepay**, which pushes societies toward paying a year upfront.
- **Founding-society offer:** the first 10 paying societies get 25% off, locked for 24 months, in exchange for a case study and testimonial. Discount through offers, not through a low list price. Raising list prices later is hard; dropping a discount is easy.
- **Price lock:** the annual price is fixed for the term. Increases are capped at 10% a year with 60 days' notice.

**Why these numbers (and why the earlier ₹9/₹16 was too low):**
- **Relative to the money involved.** A 400-flat Hyderabad gated community collecting ~₹3,500/flat/month in maintenance moves about **₹14 lakh a month**. Complete costs it **₹10,000/month (₹1.2 lakh/yr)**, about 0.7% of the money the platform helps it collect and track. Better collection rates alone pay for it many times over.
- **Relative to the market.** Incumbents reportedly charge about ₹20–25/flat/month (unofficial figures, unverified). ₹25 for Complete is at parity. You win on value (AI helpdesk, money transparency, no ads, local languages), not on being cheapest. Committees read a very low price as "this won't last" or "they'll sell our data".
- **Room for discounts and channels.** At ₹9, a 25% FM-partner discount or a founding offer would have left almost nothing.

**What revenue looks like (average society 300 flats at a blended ~₹20/flat):** about ₹6,000/month, or ₹72k/year per society.

| Paying societies | Annual recurring revenue |
|---|---|
| 10 | ~₹7.2 lakh |
| 50 | ~₹36 lakh |
| 140 | ~₹1 crore |

#### 2.1.1 Free trial (30 days) that costs you ₹0

**Why 30 days is right:** RWA committees meet about once a month and collect dues monthly. A trial has to cover one committee meeting and one full dues cycle, or the committee never sees the product's main value. 14 days is too short for that. 60 days lets them postpone deciding.

**The clock starts at go-live, not at signup.** Go-live is when the first 10 residents have joined. Setup and flat import happen before that and don't use up trial days.

The trial is the real, full product. It is not a sandbox, and data entered during the trial is kept when the society pays. Every paid service is either replaced by a free channel during the trial or covered by credits:

| Paid service | During the trial (₹0) | After they pay |
|---|---|---|
| **Phone login (OTP)** | **WhatsApp "reverse OTP":** the resident taps "Log in with WhatsApp", which opens WhatsApp with a one-time code already typed in. They send it to your number, and the webhook verifies their phone number. Messages a user sends you are free, and so is your reply inside the 24-hour window. Email OTP and Google sign-in are backups. | Same. It is cheaper than SMS forever, so keep it. |
| **Notifications** | Web/app push (FCM, free), email (Resend free tier), in-app inbox. For notices, a **"Share to society WhatsApp group"** button: the committee's own phone posts it for free. | Utility WhatsApp templates (≈ ₹0.115 each) for dues reminders and visitor alerts |
| **AI helpdesk** | Gemini through **Vertex AI paid for by Google for Startups cloud credits**, with a cap of 2 AI photo analyses per flat for the trial. Vertex doesn't train on your data, which the free AI Studio tier may do. Above the cap, tickets fall back to rules and manual categorisation. | Same credits, then paid at about ₹0.10–0.30 per analysis |
| **Online dues** | **Direct UPI pay links** (`upi://pay?pa=<society's UPI ID>&am=3500&tn=INV-0042`). Money goes straight to the society's own UPI/bank account with no gateway and no fee. The resident uploads the UTR or a screenshot, and the treasurer confirms it with one tap. | Razorpay Route + Smart Collect for automatic matching; the society pays the gateway fees |
| **Hosting, database, storage** | Free tiers (Cloud Run, Supabase, R2, Cloudflare) plus cloud credits | Shared cost, covered by subscriptions |

- **Real cash cost per trial: ₹0.** The only cost is your time on onboarding calls, so make setup self-serve (flat import from Excel, invite QR) and keep onboarding to a single 45-minute call.
- **Fixed costs exist whatever the number of trials:** domain (~₹1,000/yr), and Supabase Pro ($25/mo) from your first paying customer for backups and to stop the free-tier pause. One paying 100-flat society covers both.
- **No card or mandate needed to start**, which removes friction for committees.
- **Trial end:**
  - Reminders to the committee at day 20, 27 and 30 (WhatsApp + email), with a usage summary: tickets resolved, dues collected, residents joined.
  - Converting is one tap: a GST invoice plus a payment link.
  - If they don't pay by day 30, the society goes **read-only**: residents and the committee can view and export everything, but can't raise new tickets or collect payments.
  - Read-only data is kept for 90 days, then deleted after a final notice (DPDP data-minimisation). Paying at any point in those 90 days restores everything.
- **Abuse guard:** one trial per society address/registration. The committee president is verified by phone (through the same WhatsApp reverse OTP) before the trial starts.
- **Instrumentation:** a cost-per-trial dashboard in platform admin, built from `ai_usage` + `notifications.cost_paise`. The target is ₹0.

**Add-on revenue (later):**
- Convenience fee on card payments (pass-through).
- Vendor marketplace commission (plumbers, pest control, painting) at 8–12%.
- Rent agreement and police-verification services for tenants.
- Home insurance referral.
- Hardware such as a gate tablet and QR standees.

### 2.2 Unit economics (per 400-flat society per month, Complete plan)

| Cost item | Assumption | ≈ ₹/month |
|---|---|---|
| AI (Gemini Flash-Lite) | ~300 tickets × ~3 calls × small tokens; cache plus a rules pre-filter | ₹30–80 |
| WhatsApp utility messages | 400 flats × ~6 messages (dues, tickets, visitors) × ₹0.115 [VERIFY rate card] | ~₹280 |
| SMS/WhatsApp OTP | ~100 logins × ₹0.115–0.25 | ~₹20 |
| Infra share (DB, storage, hosting) | Shared across tenants | ~₹100–200 |
| Payment gateway | **Paid by residents or absorbed by the society, never by you** (see 2.3) | ₹0 |
| **Total cost** | | **~₹450–600** |
| **Revenue** | 400 × ₹25 | **₹10,000** |
| **Gross margin** | | **~94%** |

On Essential (400 × ₹15 = ₹6,000) costs are lower (no visitor messages), so the margin is about 93%.

### 2.3 Resident → society payments: the payment system

This is the part that can sink you legally if you get it wrong.

**Rule #1: the platform never holds residents' money.**
If maintenance dues land in *your* bank account first and you pay them out later, you are acting as a **Payment Aggregator**, and that needs RBI authorisation. **[VERIFY with CA/lawyer.]**
The fix: each society goes through KYC as its own **sub-merchant / linked account**, and money settles **directly into the society's bank account** through the gateway's split-settlement product. You only ever receive your own SaaS fee.

**Recommended setup:**

| Need | Primary | Backup |
|---|---|---|
| Collections into the society's account | **Razorpay Route** (linked accounts) or a sub-merchant per society | **Cashfree Easy Split** |
| Auto-reconciliation | **Razorpay Smart Collect**: a unique virtual account and UPI ID per flat, so any transfer is auto-matched to the flat | Cashfree Auto Collect |
| Your SaaS billing | Razorpay Subscriptions (UPI AutoPay / e-mandate) **or** plain annual invoices with a payment link (simpler; most RWAs pay annually anyway) | Bank transfer against a GST invoice |
| Payment links over WhatsApp | Razorpay Payment Links (attach the invoice ID as a note) | — |

**Society KYC checklist (collect during onboarding):**
- Association/society registration certificate.
- PAN of the association.
- Bank account in the association's name with a cancelled cheque.
- Authorised signatory ID.
- GSTIN, if registered.

Committees in Hyderabad often have all of this. Standalone apartments sometimes don't, so they use "record offline payment" (cash/cheque/NEFT entries with receipts) until their KYC is done.

**Fees:**
- Razorpay advertises a ~2% platform fee + GST on standard plans, with promotional 0% windows for new merchants.
- UPI from bank accounts has historically had zero MDR, but **reports conflict about a new UPI charge in late 2026 [VERIFY with NPCI/DFS before launch]**.

Design for this uncertainty:
- Fee handling is a **per-society setting**: `absorb` (the society pays), `pass_to_resident` (shown as a separate "convenience fee" line on cards, where allowed), or `upi_only_free`.
- Default the payment page to **UPI first**.

**Bulletproof payment engineering (non-negotiable):**
1. **Money is stored as integer paise** (`bigint`). Never use floats.
2. **Double-entry ledger.** Every invoice, payment, refund and adjustment writes balanced `ledger_entries`, and a flat's balance is always *computed* from the ledger, never stored in an editable field.
3. **Webhooks are the source of truth.** The client "success" screen only shows pending until the verified webhook arrives.
4. **Verify webhook signatures** (HMAC), store raw events in `payment_events`, and process them **idempotently** (unique on gateway event ID).
5. **Nightly reconciliation job.** Pull settlements and payments from the gateway API and diff them against the ledger. Any mismatch alerts the platform admin and the treasurer.
6. **Partial payments, over-payments and advances** are allocated oldest-invoice-first (configurable).
7. **Refunds** only through maker-checker (Treasurer requests, President approves). Every action goes to the audit log.
8. **Offline payments** (cash/cheque/NEFT): the treasurer records them, a second committee member approves, and a receipt is generated.
9. **Receipts and invoices are immutable.** Mistakes are corrected with credit notes, never edits.
10. **GST on maintenance:**
    - Maintenance up to ₹7,500 per flat per month is exempt for RWAs.
    - Above that, GST may apply on the whole amount, and only if the RWA's turnover is over ₹20 lakh.
    - Model this as a society setting with per-line tax rules. **[VERIFY with CA]**

### 2.4 Your own company and compliance setup (do this in parallel with the build)

| Item | Why | When |
|---|---|---|
| Register a **Private Limited** company (or an LLP to start cheaper) | Razorpay KYC, B2B contracts, credibility with committees, future fundraising | Weeks 1–4 |
| Current bank account | Settlements | After incorporation |
| **GST registration** | B2B customers want GST invoices so they can claim credit. Register voluntarily even below the threshold | After incorporation |
| **DPIIT Startup India recognition** | Tax benefits, credibility | Month 2 |
| **T-Hub / Telangana startup programs** (Hyderabad) | Mentors, intro to builders and FM companies, credits | Month 2–3 |
| Cloud credits: Google for Startups (you already use GCP), Microsoft for Startups | Months of free infrastructure | Month 2 |
| **TRAI DLT registration** (sender ID and SMS templates) | Needed to send OTP/transactional SMS in India; takes 1–2 weeks | Week 2 |
| **Meta Business verification** and WhatsApp Cloud API | WhatsApp notifications and OTP | Week 2 |
| Privacy Policy, Terms, Data Processing Agreement (with societies), Refund Policy | Razorpay requires these pages, and they are needed for DPDP Act compliance | Before the pilot |

---

## 3. Architecture

### 3.1 Stack (optimised for low cost, solo-founder speed and India latency)

| Layer | Choice | Why | Free tier → paid path |
|---|---|---|---|
| Web app | **Next.js 16 (App Router) + TypeScript strict** (existing) | Already known; route groups for each interface | — |
| UI | **Tailwind v4 + shadcn/ui + Radix + Framer Motion** (existing) + **next-intl** | Polished, accessible, i18n with RTL | — |
| Mobile | **PWA first** → **Capacitor** wrapper for the Play Store (resident app and guard app) | One codebase; native push and camera; Play Store presence builds trust | Play Console ₹~2,100 one-time |
| Database | **Supabase Postgres, Mumbai region** | Postgres + Auth + Storage + Realtime + RLS in one; data stays in India | Free (pauses after 7 days idle, so keep it warm with cron) → Pro ~$25/mo at the pilot |
| ORM / queries | **Drizzle ORM** + SQL migrations in git | Typed, light, plays well with RLS | — |
| Auth | **Supabase Auth**: phone OTP for residents/staff; email + password + **TOTP 2FA** for committee/admin; Google sign-in optional | The norm in India; strong security for the people who handle money | OTP via **MSG91** (DLT) or WhatsApp auth template |
| File storage | **Cloudflare R2** (zero egress) for ticket photos and documents; signed URLs | Cheapest for images | 10 GB free |
| Hosting | **Google Cloud Run, asia-south1** (you already deploy there) behind **Cloudflare** (DNS, CDN, WAF, DDoS) | Commercial use allowed; scales to zero; Mumbai latency. ⚠️ Vercel Hobby **forbids commercial use**, so avoid it for production | 2M req/month free |
| Background jobs | **Supabase pg_cron + Edge Functions** for schedules (invoice runs, reminders, SLA checks, reconciliation); **Inngest** if workflows grow | Free and reliable | — |
| Rate limiting / cache | **Upstash Redis** | Real rate limits (replaces the in-memory counter) | Free tier |
| AI | **Gemini 2.5 Flash-Lite** (default) → Flash (fallback/hard cases) through your own **AI gateway module** | Cheapest capable vision model; you already use the SDK | Free tier for local dev only; paid key on staging and production |
| Email | **Resend** | Transactional email, invoices | 3k/month free |
| WhatsApp | **Meta WhatsApp Cloud API directly** (no BSP markup) | Utility ≈ ₹0.115/msg; service replies free within 24h | Pay per message |
| Push | **Firebase Cloud Messaging** / Web Push | Free | Free |
| Payments | **Razorpay** (Route, Smart Collect, Payment Links, Subscriptions), with Cashfree as backup | See section 2.3 | Per transaction |
| Maps (Civic Mode) | Leaflet + OSM tiles (existing); geocoding via **Ola Maps** or Google with a key and cache; never hammer Nominatim | Free or cheap within quotas | — |
| Monitoring | **Sentry** (errors), **PostHog** (product analytics, feature flags, session replay with masking), **Better Stack / UptimeRobot** (uptime) | All have free tiers | — |
| CI/CD | **GitHub Actions**: lint, typecheck, unit, RLS tests, e2e (Playwright), deploy | Free for private repos within minutes quota | — |
| Backups | Nightly `pg_dump` from GitHub Actions → encrypted → R2, kept 30 days, **restore tested monthly** | The Supabase free tier has no point-in-time recovery | — |

**Monthly cost:**
- **Building (local + staging): ₹0–500/month.**
- **Pilot with 3–5 societies: about ₹3–5k/month** (Supabase Pro, domain, WhatsApp, a little AI).

### 3.2 Repository layout (restructured in place)

```
civicpulse-main/            → rename the repo to <brand>
├─ apps/
│  ├─ web/                  Next.js 16 app (all web interfaces)
│  │  └─ app/
│  │     ├─ (marketing)/    landing, pricing, start-free-trial, legal pages
│  │     ├─ (auth)/         login, OTP, join-society, invite accept
│  │     ├─ (resident)/     /home /tickets /dues /bookings /visitors /notices /polls
│  │     ├─ (committee)/    /admin/... dashboard, billing, approvals, reports, settings
│  │     ├─ (staff)/        /staff/... work orders, attendance
│  │     ├─ (guard)/        /gate/... tablet UI: big buttons, offline-tolerant
│  │     ├─ (platform)/     /platform/... super-admin
│  │     ├─ civic/          Civic Mode (separate visual identity, reuses map + AI)
│  │     └─ api/            webhooks/razorpay, webhooks/whatsapp, ai/*, cron/*
│  └─ mobile/               Capacitor shell (resident + guard flavours)
├─ packages/
│  ├─ db/                   Drizzle schema, migrations, seed (test society for local/staging), RLS policies + tests
│  ├─ ai/                   AI gateway: prompts, schemas (zod), model routing, cache, quotas, mocks
│  ├─ payments/             Razorpay adapter, ledger service, reconciliation
│  ├─ notify/               WhatsApp/SMS/email/push fan-out with templates & preferences
│  ├─ ui/                   design system (tokens, components, icons)
│  └─ i18n/                 en, te, hi, ur message catalogs
└─ docs/                    this plan, ADRs, runbooks
```

The tooling is **pnpm workspaces + Turborepo**. If a monorepo feels heavy, start with a single app using the same `packages/`-style folders under `src/` and split them out later.

### 3.3 Multi-tenancy and security model

- **One database, shared schema; every tenant table has `society_id`.**
- **Postgres Row-Level Security on every table.** A policy reads the caller's memberships from `auth.uid()`, so even an app-code bug cannot leak another society's data.
- **Automated RLS tests** in CI: for every table, "user from society A tries to read, write or delete society B" must fail.
- Role-based permissions (`permissions` table + `has_permission(society_id, 'billing.approve')` SQL function) instead of hardcoded role checks.
- **Service-role key only on the server**, never shipped to the client. Webhooks and cron jobs use it with an explicit `society_id` scope.

### 3.4 Core data model (first pass)

```
societies(id, name, slug, address, city, geo, plan, settings jsonb, kyc_status, created_at)
blocks(id, society_id, name)
units(id, society_id, block_id, number, floor, area_sqft, bhk, type)
profiles(id = auth.users.id, name, phone, email, lang, avatar_url)
memberships(id, society_id, unit_id?, profile_id, role, relation[owner|tenant|family], status[pending|active|left], approved_by, start_at, end_at)
staff(id, society_id, profile_id?, name, phone, type, active)
roles / permissions / role_permissions

ticket_categories(id, society_id?, key, label_i18n, default_assignee_type, sla_minutes)
tickets(id, society_id, unit_id?, raised_by, area[common|unit], category_id, title, description, priority, status, ai_confidence, duplicate_of?, assigned_to?, sla_due_at, resolved_at, rating)
ticket_events(id, ticket_id, actor_id, type, payload jsonb, created_at)      -- full timeline, immutable
ticket_media(id, ticket_id, r2_key, kind[before|after], width, height)        -- EXIF stripped

notices(id, society_id, title, body, audience, pinned, created_by) + notice_reads
polls(id, society_id, question, options jsonb, one_per_unit, closes_at) + poll_votes(unique poll_id+unit_id)
documents(id, society_id, title, r2_key, visibility_roles[])

billing_rules(id, society_id, name, method[flat|per_sqft|per_bhk|custom], amount_paise, frequency, due_day, late_fee_rule jsonb, gst_rule jsonb)
invoices(id, society_id, unit_id, number (sequence per society), period, due_date, status, total_paise)  -- immutable after issue
invoice_lines(id, invoice_id, description, amount_paise, tax_paise)
payments(id, society_id, unit_id, method, gateway, gateway_payment_id UNIQUE, amount_paise, fee_paise, status, received_at)
payment_events(id, gateway, event_id UNIQUE, raw jsonb, processed_at)         -- idempotent webhook inbox
ledger_entries(id, society_id, unit_id?, account, debit_paise, credit_paise, ref_type, ref_id, created_at) -- double-entry
expenses(id, society_id, vendor_id?, category, amount_paise, bill_r2_key, status, requested_by, approved_by)
virtual_accounts(id, society_id, unit_id, gateway_va_id, upi_id)

amenities + bookings
visitors, visitor_passes(otp/qr, valid_from/to), gate_logs, daily_help, parcels, vehicles

notifications(id, profile_id, channel, template, status, cost_paise) + notification_prefs
audit_log(id, society_id, actor_id, action, entity, entity_id, before jsonb, after jsonb, ip, at) -- append-only
consents(id, profile_id, purpose, version, granted_at, withdrawn_at)            -- DPDP
ai_usage(id, society_id, feature, model, input_tokens, output_tokens, cost_micros, cached, at)

platform_subscriptions(id, society_id, plan, units_billed, period_start/end, status, gateway_sub_id)
civic_reports(id, society_id?, reporter_id?, geo, category, severity, status, ...)  -- Civic Mode
```

Conventions:
- Use `uuid` primary keys.
- Use `timestamptz` for every timestamp.
- Index `society_id` everywhere.
- Soft deletes (`deleted_at`) on user-facing data only. Money tables are never deleted.

### 3.5 Security checklist

- [ ] RLS on 100% of tables, with CI tests that prove tenant isolation.
- [ ] Zod validation on every API input and on every AI output (the model can return garbage).
- [ ] Rate limits per IP, per user and per society (Upstash) on OTP, AI and payment-link endpoints.
- [ ] OTP abuse protection: cooldowns, per-number daily cap, Cloudflare Turnstile on the login page (free, invisible to the user).
- [ ] 2FA (TOTP) required for Treasurer, President and platform admins.
- [ ] Maker-checker for refunds, expense approvals, offline payment entries, bank-detail changes and role grants.
- [ ] Append-only `audit_log` for every money and permission action, visible to the committee.
- [ ] Image pipeline:
  - Client compresses to ≤1600 px.
  - The server strips EXIF (residents' home GPS!).
  - Upload straight to R2 with a pre-signed URL. No base64 JSON.
  - Validate MIME type and magic bytes.
  - Size cap.
- [ ] Phone-number masking: guards see "Flat B-402 resident", not the number; calls go through an in-app call/WhatsApp bridge later.
- [ ] Security headers: strict CSP, HSTS, `frame-ancestors 'none'`, `X-Content-Type-Options`.
- [ ] Secrets in GCP Secret Manager; `.env` never committed; secret scanning in CI (gitleaks).
- [ ] Dependency audit (Dependabot / `pnpm audit`) and a weekly update cadence.
- [ ] Backups: nightly, encrypted, off-site, **restore tested monthly**.
- [ ] **DPDP Act 2023 / DPDP Rules [VERIFY current compliance timelines]:**
  - Consent screen at signup with purpose-specific consents.
  - Privacy notice in English and Telugu.
  - Data export and deletion requests.
  - Breach-notification runbook.
  - Data stored in India (Mumbai region).
  - A named grievance officer.
  - Retention policy (for example, gate logs purged after 1 year).
- [ ] Pen-test before charging large societies: run OWASP ZAP yourself first, then a paid audit after funding.

---

## 4. AI engine: cheap and reliable in production

### 4.1 A real service from day one, not a demo

There is **no demo mode**. Every feature is built against real auth, a real database and real payment rails. There are three environments:

| Environment | Purpose | Data | Payments | AI |
|---|---|---|---|---|
| **local** | Development | Seeded test society (a seed script, not a product feature) | Razorpay **test** keys | `MOCK_AI` allowed for unit tests only |
| **staging** | Every merge to `main` deploys here; e2e tests run against it | Synthetic test data | Razorpay **test** keys | Real Gemini (paid key, low quota) |
| **production** | Real societies | Real residents | Razorpay **live** keys | Real Gemini (paid key, per-plan quotas) |

- Separate Supabase projects for staging and production. Production keys exist only in production Secret Manager.
- Releases to production are a manual promotion of a build that passed staging.
- Prospects get a **30-day free trial on production** with cost caps (see 2.1.1), not a fake demo. For a first meeting, walk the committee through staging, then set up their trial society on the spot.

### 4.2 Keep production AI cost near zero

The request goes through these layers in order:

1. **Client-side compression** to ~1024 px JPEG. Fewer image tokens means lower cost and faster responses.
2. **Content-hash cache.** The same photo is never analysed twice (hash stored in `ai_usage`).
3. **Text-only shortcut.** If the resident typed "lift not working in Tower B", a keyword/rules classifier handles it with **no AI call**. AI runs only for photos or ambiguous text.
4. **Collapse the 4 sequential calls into 1 structured call.** Today's chain (classify → duplicate → severity → routing) costs 4 round trips. In the new version:
   - **Category, priority, description and bounding box** come from **one** Gemini call with JSON schema output.
   - **Duplicate check** happens in **SQL** (same society + same category + same area/tower + open + last 72h). It needs no AI at all.
   - **Routing** is a **database lookup** (category → assignee rules).
   - Keep the streamed reveal by streaming that one call's reasoning.
5. **Model ladder.** Start with Flash-Lite. Escalate to Flash only when confidence < 0.6. Pro is never needed for this.
6. **Quotas per plan.** Trial: 3 AI analyses per flat per month. Starter and Essential: ~6. Complete: ~10 (fair use). Every call is logged to `ai_usage` with its cost, and an alert fires if a society exceeds 2× expected.
7. **Graceful degradation.** If AI fails or the quota is hit, the ticket is still created with "Uncategorised", and the FM categorises it manually. The product never blocks on AI.
8. **Free tier for development** only. The free tier's data may be used for model improvement, so **use a paid key for real residents' photos** (privacy). **[VERIFY Google's current data terms.]**

### 4.3 More AI features (Phase 7+)

- **Auto-translate** notices and tickets (en ↔ te/hi/ur).
- **Monthly "Society Health Report"**: a plain-language summary for the AGM.
- **Predictive maintenance:** repeated leak tickets in one stack flag a pipe-replacement need; lift-ticket frequency flags an AMC review.
- **WhatsApp bot:** residents raise tickets and check dues by sending a WhatsApp message.
- **Voice complaints** in Telugu/Urdu, transcribed and categorised.
- **Bill/receipt OCR** for expense entry.

---

## 5. UI/UX direction

**Principles:**
- **Mobile-first for residents.**
- **Dashboard-first for committees.**
- **Glove-friendly, huge buttons for guards.**
- **Three taps max** for the top three jobs: raise a complaint, pay dues, approve a visitor.

**Design system (replacing the current serif/ivory/gold hackathon look):**
- **Tone:** calm, trustworthy, warm. The app should feel like a well-run society office, not a security company.
- **Typography:** **Inter** or **Plus Jakarta Sans** for Latin, with **Noto Sans Telugu**, **Noto Sans Devanagari** and **Noto Nastaliq Urdu** as language fallbacks. Test every screen in Urdu RTL.
- **Colour: "Courtyard teal" (chosen 2026-10-19):**

  | Token | Light | Dark | Use |
  |---|---|---|---|
  | `--brand` | `#0F766E` (teal 700) | `#2DD4BF` (teal 400) | Primary buttons, active tab, header |
  | `--brand-strong` | `#134E4A` | `#99F6E4` | Text on brand tints, pressed states |
  | `--brand-soft` | `#F0FDFA` | `#042F2E` | Brand-tinted surfaces and chips |
  | `--accent` | `#F59E0B` (marigold) | `#FBBF24` | Highlights, "assigned" and "due soon" chips, celebration moments |
  | `--accent-soft` / `--accent-strong` | `#FEF3C7` / `#92400E` | `#451A03` / `#FDE68A` | Accent chip background / text |
  | `--page` | `#FAFAF7` (warm off-white) | `#0C0A09` | App background |
  | `--surface` | `#FFFFFF` | `#1C1917` | Cards |
  | `--text` / `--text-muted` | `#1C1917` / `#57534E` | `#FAFAF9` / `#A8A29E` | Body / supporting text |
  | `--border` | `#E7E5E4` | `#292524` | Hairlines |
  | `--success` / `--warning` / `--danger` | `#15803D` / `#B45309` / `#B91C1C` | `#4ADE80` / `#FBBF24` / `#F87171` | Status only, never decoration |

  - Warm stone neutrals (not cold grey) keep it homely. Teal says trust and calm. Marigold is a familiar Indian festive colour, used sparingly.
  - Tokens are defined on `:root` with dark-mode overrides, and every pair is checked for WCAG AA contrast.
- **Components (shadcn-based):**
  - Bottom tab bar on mobile: Home, Helpdesk, Dues, Gate, More.
  - Sheet-based forms, skeleton loaders, empty states with illustrations.
  - Optimistic updates and toasts.
- **Delight moments:**
  - The AI bounding-box reveal.
  - A "Paid ✓" receipt animation.
  - The ticket timeline with before/after photos.
  - A society "health score" on the home screen.
- **Accessibility:**
  - Screen-reader labels.
  - Large-text mode for elderly residents (a big Hyderabad demographic).
  - Voice input (you already have the Web Speech API).
- **Performance budget:** under 200 KB JS on resident routes, LCP under 2.5s on a mid-range Android over 4G. Lazy-load maps and charts.
- **Offline:** the guard app queues gate entries offline and syncs later (service worker + IndexedDB), because Wi-Fi at the gate is unreliable.

**Process:** before coding each module, run `ui-ux-pro-max` / `design-system` to produce tokens and key screens:
- Resident home
- Raise ticket
- Pay dues
- Committee dashboard
- Guard home

Validate them with 3 real residents and 1 committee member, then build.

---

## 6. Phased build plan

Each phase ends with working features deployed to staging. The week numbers assume one focused builder using Claude Code.

### Fast track: first real society live in about 3 weeks

The phases below describe the complete product. To get it working for real users as fast as possible, launch a **narrow but fully working v1** first, then add modules every week while real societies use it.

**In v1:**
- Society onboarding, Excel flat import, resident join with approval
- Login by WhatsApp reverse OTP and email
- AI helpdesk with assignment, SLA and photo proof
- Notices and polls
- Dues: invoices, **direct UPI pay links**, offline payment entry, receipts, defaulter list, basic transparency page
- English and Telugu
- Installable web app (PWA)

**Deferred until after launch:**
- Gate/guard app
- Amenities
- Accounting and Tally export
- Razorpay Route automatic matching
- Hindi and Urdu
- Play Store apps

| Working days | Build | You, in parallel |
|---|---|---|
| 1–2 | Phase 0: repo, CI, staging + production, Supabase, Courtyard teal design tokens | Buy the domain; apply for Google for Startups credits; start Meta Business verification; **line up 1–2 pilot societies now** (your own, family's or friends') |
| 3–6 | Login, tenancy + RLS, onboarding wizard, Excel flat import, resident join with approval | Get the pilot committee's flat list in Excel and their society UPI ID |
| 7–11 | Three modules **built at the same time in separate sessions**: AI helpdesk, notices + polls, dues with UPI links and receipts | Privacy policy, terms; start company registration |
| 12–14 | Join the three modules together, security pass, backups and restore drill, monitoring, full end-to-end test on staging | Book the pilot committee's onboarding call |
| **15** | **Go live with the pilot society** | Lobby QR standee; first 10 residents join |
| 16+ | Daily fixes from pilot feedback, then a new module roughly every week: Razorpay automatic matching → gate/guard app → amenities → accounting → Play Store | GST registration, Razorpay KYC |

**What it takes to hit about 3 weeks:**
- You working on this full-time, quickly answering questions, and testing each piece on your phone the day it's built.
- A pilot society already agreed before day 15. Finding one is often slower than building.
- Running modules in parallel sessions on days 7–11. That only works once the foundation (days 1–6) is done, because every module depends on login and the database.

**What can't be rushed:**
- **Meta WhatsApp verification** can take from a few days to two weeks. Until it's through, login uses email OTP and Google sign-in, and notifications use push and email. WhatsApp login switches on when approved.
- **Security, backups and the end-to-end test (days 12–14) are not skipped.** Real residents' phone numbers, flat details and dues records will be in the system from day 15.

**Why this is realistic:**
- The AI flow, map and UI parts already exist.
- Supabase gives auth, database, storage and realtime without writing a backend from scratch.
- UPI direct links avoid waiting for gateway approval.

Your first invoices can be issued as an individual or sole proprietor while the company registration completes. **[VERIFY with CA]**

### Phase 0: Foundations and decisions (Week 1)
- [ ] Pick the name; buy the domain; reserve social handles. (Start company incorporation, DLT and Meta verification in parallel; see 2.4.)
- [ ] `git init` and push to a private GitHub repo. Today the folder **is not a git repository**, and the old hackathon code is in a public GitHub repo, so make sure no secrets are in its history.
- [ ] Restructure into the layout from 3.2. Move the current app's useful parts into `packages/ai` (engine), `packages/ui` (overlay, reveal, toast) and `apps/web/app/civic` (map).
- [ ] CI: lint, typecheck and build on every PR. Pre-commit with gitleaks.
- [ ] Environments: local, staging and production (see 4.1), each with its own secrets. Cloud Run services for staging and production.
- [ ] Write ADRs (architecture decision records) for:
  - Supabase
  - Cloud Run
  - Razorpay Route
  - The single-call AI design
- **Validate:** `pnpm lint && pnpm typecheck && pnpm build` is green, and the old Civic flow still works under `/civic`.

### Phase 1: Tenancy, auth and onboarding (Weeks 2–4)
- [ ] Supabase project (Mumbai); Drizzle schema for societies/blocks/units/profiles/memberships/roles/audit_log/consents.
- [ ] RLS policies plus the **RLS isolation test suite**.
- [ ] Auth:
  - Phone OTP (MSG91 or WhatsApp auth template; Supabase test OTPs in dev).
  - Email + TOTP for committee.
  - Turnstile on login.
- [ ] Society setup wizard plus CSV flat import. Invite QR/link → join request → committee approval.
- [ ] App shells: resident (mobile tabs), committee (sidebar dashboard), platform admin.
- [ ] i18n scaffold (en + te first; hi/ur in Phase 4), with an RTL layout check.
- [ ] Design system v1 (tokens, typography, core components).
- **Validate:**
  - The RLS tests pass.
  - A new user can join a test society and is blocked until approved.
  - Playwright e2e covers signup → approval → home.

### Phase 2: AI Helpdesk and communication (Weeks 5–7)
- [ ] Port and **rework the AI engine** in `packages/ai`:
  - Single structured call, zod-validated.
  - Society categories.
  - Cache and quota.
  - `ai_usage` logging.
  - Mocks for unit tests only.
- [ ] Image pipeline: client compression → pre-signed R2 upload → EXIF strip.
- [ ] Tickets: create (photo/voice/text), SQL duplicate merge, auto-assign rules, SLA timers (pg_cron), escalation, staff work-order view, close with an "after" photo, rating, reopen.
- [ ] Notifications package: WhatsApp utility templates (get them approved by Meta early), push and email, with per-user preferences.
- [ ] Notices (with read receipts), polls (one-per-flat), documents.
- **Validate (on staging, with real services):**
  - Photo → categorised ticket → assigned → WhatsApp to the assignee → closed with a photo → resident rates it.
  - AI cost per ticket is logged in `ai_usage` and stays under ₹0.50.
  - AI outage drill: with the Gemini key revoked, tickets still get created as "Uncategorised".

### Phase 3: Billing and payments (Weeks 8–10)
- [ ] Ledger service (double-entry) with property tests: the sum of debits always equals the sum of credits.
- [ ] Billing rules → scheduled invoice generation → PDF invoices → WhatsApp/email delivery with a pay link.
- [ ] Razorpay: linked accounts/Route for each society, payment links, webhook inbox (signature + idempotency), Smart Collect virtual accounts per flat.
- [ ] Offline payment entry with maker-checker; receipts; credit notes; late fees; advance allocation.
- [ ] Nightly reconciliation job plus a mismatch alert.
- [ ] Resident dues screen (UPI first); committee collections dashboard; defaulter list; transparency dashboard.
- **Validate:**
  - Full test-mode cycle: invoice → resident pays by UPI → webhook → ledger → receipt → dashboard.
  - Replaying the same webhook 5× changes nothing.
  - Reconciliation flags a deliberately injected mismatch.

### Phase 4: Pilot hardening and launch (Weeks 11–12)
- [ ] Security pass using the 3.5 checklist; run `/security-review` and OWASP ZAP; fix everything High/Critical.
- [ ] Sentry, PostHog, uptime checks, backups plus a **restore drill**.
- [ ] Legal pages, DPDP consent flow, grievance officer, DPA template for societies.
- [ ] Plans and entitlements: self-serve 30-day trial signup, per-plan feature flags, usage caps from 2.1.1 (AI, WhatsApp, storage) with fallbacks, the trial-end flow (reminders at day 20/27/30 → convert, or read-only for 90 days → deletion after notice) and a cost-per-trial dashboard.
- [ ] Hindi and Urdu translations; large-text mode.
- [ ] Marketing site: landing, pricing, "Start free trial" (self-serve signup) plus WhatsApp click-to-chat, Telugu landing page.
- [ ] Onboarding kit: Excel template, QR standee PDF for the lobby, a 1-page Telugu/English guide for residents, a 2-minute video.
- [ ] **Onboard 2–3 pilot societies** (30-day trial, then the founding-society offer from 2.1 in exchange for feedback and a testimonial).
- **Validate:**
  - The pilot society has ≥60% of flats joined within 30 days.
  - The first real online dues payment lands in the society's account.

### Phase 5: Gate, amenities and staff (Weeks 13–18)
- [ ] Guard app (Capacitor Android, tablet layout, offline queue): visitor entry with photo, pre-approved OTP/QR passes, delivery flow, daily-help attendance, parcels, vehicle log, SOS receive.
- [ ] Resident: approve or deny visitors (push plus WhatsApp fallback), guest passes, frequent visitors.
- [ ] Amenity booking with rules, fees and deposits (through the same payment rails).
- [ ] Staff roster and attendance.
- [ ] Publish the resident app and guard app on the Play Store.
- **Validate:** visitor approval round-trip takes under 10 seconds; the guard app survives airplane mode and syncs later.

### Phase 6: Accounting, vendors, Civic Mode, SaaS billing (Weeks 19–24)
- [ ] Expenses with approvals, vendor bills, bank reconciliation, income/expense and balance reports, Tally export, auditor login.
- [ ] Vendors/AMC register with renewal reminders; signed-link work orders.
- [ ] **Civic Mode relaunch** at `civic.<brand>.in`:
  - Old CivicPulse UI, re-skinned, sharing the AI engine.
  - Residents report outside-the-gate issues.
  - A society dashboard shows "issues near us".
  - Formatted complaint export for GHMC.
- [ ] Automate platform subscription billing (your revenue): plans, GST invoices, dunning (reminders at T-7, T-0 and T+7; read-only after 21 days overdue; data kept 90 days in read-only, then deleted after notice).
- [ ] FM Partner multi-society console.

### Phase 7+: Growth features (month 7 onward)
- WhatsApp bot (raise tickets and pay dues inside WhatsApp).
- AI health reports, predictive maintenance, auto-translation.
- Vendor marketplace (commission revenue), tenant police verification, rent agreements.
- Community: events, marketplace, helpers directory.
- IoT integrations: water-tank level sensors, DG/STP monitoring, lift alarms.
- iOS app.
- City expansion: Bengaluru → Pune → Chennai, using the same playbook.

---

## 7. Go-to-market in Hyderabad

**Targets, in priority order:**
1. **Mid-size gated communities, 150–600 flats.** Gachibowli, Kondapur, Kokapet, Narsingi, Manikonda, Tellapur, Miyapur, Bachupally, Kompally. Committees there are tech-savvy, and many are unhappy with cost or ads.
2. **Standalone apartments, 20–80 flats** (Starter plan, ₹799/month per building). Tolichowki, Mehdipatnam, Masab Tank, Kukatpally, Ameerpet, Himayatnagar. Huge volume, and Urdu/Telugu matter here.
3. **Builders at handover.** New projects in Kokapet and Tellapur. Get bundled into the handover kit so you own the society from day 1.
4. **Facility-management companies** as a channel: one deal can cover 10–50 societies.

**Playbook:**
- **Founder-led sales.** Visit committees in person, show the live app on a phone (with the Telugu/Urdu UI), and start their free trial in the meeting. Ask for **15 minutes in the next committee meeting**.
- **Offer:** 30-day free trial, founding-society pricing for the first 10, **you do the data migration** (Excel/MyGate export → import), and a lobby QR standee.
- **Proof:** after 3 pilots, publish case studies with numbers, such as "dues collection went from 62% to 91% in 2 months" or "average complaint closure 4.1 days → 1.3 days".
- **Referral:** a committee that refers another society gets 2 months free per signed society.
- **Content:** Telugu/English Instagram Reels on "how to run your RWA AGM", "GST on maintenance explained", "how to stop dues defaulters". Committees search for these.
- **Partnerships:** T-Hub network; Hyderabad RWA federations (for example the city's apartment owners' associations); local FM companies.

**Metrics to watch weekly:**
- Societies onboarded.
- % flats activated by day 30.
- % dues paid online.
- Ticket SLA hit rate.
- WAU/MAU of residents.
- AI cost per society.
- NPS of committee members.
- Logo churn.

---

## 8. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Treated as a payment aggregator (holding resident funds) | Med if done wrong | **Severe** | Route/split settlement straight to society accounts; never pool funds; legal review before launch |
| UPI MDR/fee changes in late 2026 | Med | Med | Fee-handling setting per society; UPI-first; pass-through option |
| Committees distrust a new app; MyGate lock-in | High | High | Free migration, free pilot, local language, transparency features, in-person onboarding |
| Low resident adoption | High | High | Built around WhatsApp so pay/raise works without installing; QR standees; dues reminders force adoption |
| Cross-tenant data leak | Low with RLS | **Severe** | RLS everywhere and CI isolation tests; audit log |
| AI cost spike or free-tier changes | Med | Low–Med | Single-call design, cache, rules pre-filter, quotas, trial caps, graceful fallback |
| OTP/SMS abuse (SMS pumping) | Med | Med | Turnstile, per-number caps, WhatsApp OTP, monitoring |
| DLT / Meta template approval delays | High | Med | Apply in week 1–2; email/push fallback |
| Solo-founder bandwidth | High | High | Strict phase scope; Gate module only after billing works; hire a part-time sales/onboarding person once 5 societies pay |
| Supabase free tier pauses or has limits | Med | Low | Keep-alive cron; move to Pro at the pilot |
| Guard-side hardware and connectivity | Med | Med | Offline-first guard app; recommend a ₹8–10k Android tablet + 4G SIM |

---

## 9. Decisions needed from you before Phase 0

1. **Name:** Aangan / Basera / Darwaza / Nivaas / Mohalla / your own idea?
2. **Team:** solo with Claude Code, or will someone else join (sales/onboarding or a second dev)?
3. **Company:** have you registered a company yet? (Payments need it.)
4. **Scope of v1 for the first pilot:** helpdesk + notices + dues (recommended), or do you need the gate module up front because a specific society asked for it?
5. **Budget:** can you spend about ₹3–5k/month from the pilot onward, plus about ₹10–15k one-time (domain, Play Store, incorporation is extra)?
6. **Do you already have a pilot society** (your own, family's or a friend's committee)? That changes week 11 a lot.

---

## Acceptance (for the whole plan)
- [ ] Name chosen, domain bought, company registration in progress
- [ ] Phases 0–4 complete; 2–3 pilot societies live; first real dues collected into a society account
- [ ] RLS isolation tests, payment idempotency tests and reconciliation tests all green in CI
- [ ] Staging and production environments separated; every production release passed staging e2e first
- [ ] Security checklist (3.5) complete; backup restore drill passed
