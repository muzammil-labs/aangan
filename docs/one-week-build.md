# Aangan v1: the one-week build

The execution checklist for building Aangan v1 with Claude in 7 days. The full product, its reasons and its later phases are in [product-plan.md](product-plan.md); the specs in [specs/](specs/) are the reference for weeks 2+.

**Goal:** by day 7, **one real pilot society** is using a working, secure service. Residents join, raise complaints and pay dues by UPI; the treasurer confirms payments and residents get receipts.

**Assumes:** you're full-time this week and answer questions quickly. Claude writes the code and you test on your phone each evening. If any prerequisite below arrives late, launch slips a day rather than cutting security.

**Never cut, even to save time:**
- isolation between societies (row-level security + tests)
- nightly backups with a restore test
- correct money records (double-entry ledger, invoices that can't be edited)

---

## Before day 1 (from you)

- [ ] **Private GitHub repo**: tell me its name.
- [ ] **Two Supabase projects** (Mumbai, free tier): `aangan-staging`, `aangan-prod`. Put keys in `apps/web/.env.local`, never in chat.
- [ ] **Domain** + a **Resend** account with the domain verified (login emails can't be sent without it).
- [ ] **Google Cloud project with billing enabled.** Cloud Run's free tier needs a billing account but doesn't charge within its limits.
- [ ] **Google sign-in client** (OAuth client ID) in that project.
- [ ] **Pilot society data:**
  - flat list
  - current dues and advances per flat
  - billing rule (fixed or per sq ft)
  - their **business UPI ID or bank QR** on the society's current account
  - committee names and emails

## In scope (week 1)

| Area | Included | Kept simple |
|---|---|---|
| Login | Email code (Supabase Auth via Resend SMTP), Google sign-in | WhatsApp login comes after Meta verification |
| Society setup | Admin page to create a society; Excel import of flats **and opening balances**; invite QR/link; join request → committee approval | No self-serve society signup yet |
| Roles | Resident, committee admin, treasurer | The full permission matrix comes later |
| Complaints | Photo or text; category; assign to a staff member by name; status (open → assigned → in progress → resolved → closed); timeline; resident sees updates | Keyword-based categories. The existing Gemini AI sits behind a switch, **off until Google startup credits arrive**, so trials stay ₹0. Staff don't log in yet |
| Notices | Committee posts notices; residents see them in the app; **"Share to WhatsApp group"** button | Polls and documents later |
| Dues | Billing rule (fixed or per sq ft) + one-off charges; monthly invoice run; double-entry ledger; opening balances posted; invoice page with **UPI link + QR to the society's business UPI**; resident submits UTR (duplicate UTRs blocked); treasurer confirms; receipt page; defaulter list; collected-vs-outstanding summary | Bank-statement auto-matching and Razorpay later |
| Notifications | In-app inbox + email | No paid channels at all, so a trial can't cost money |
| Security | Row-level security on every table + isolation tests; security headers and CSP; Supabase's built-in login rate limits; photos resized and location data stripped; Privacy Policy, Terms and consent at signup | Upstash rate limits and Turnstile later |
| Running it | Staging + production on free tiers; GitHub Actions → Cloud Run; Sentry; nightly encrypted backup to R2 + one restore test; installable web app (home-screen icon, manifest, icons) | Android and iPhone apps, analytics, status page later |

## Day by day

| Day | Build (Claude) | Done when |
|---|---|---|
| **1** | `packages/db`: schema for societies, blocks, units, profiles, memberships, roles, consents; row-level security + isolation tests. Login (email code via Resend, Google). App shell: resident tabs (Home, Complaints, Dues, Notices), committee area, admin page. zod-validated config | You log in on staging; tests prove society A can't see society B |
| **2** | Society setup: create society, Excel import (flats + opening balances) with row-by-row error report, invite QR, join request + approval, roles | A test society with 120 flats and correct starting balances |
| **3** | Complaints: photo upload to Supabase Storage (resized, location stripped), categories, assign, status, timeline; in-app inbox + email alerts; notices + WhatsApp-share button | A complaint raised on your phone is assigned and closed by the committee, and you're notified |
| **4** | Billing: rules, invoice run, double-entry ledger, opening balances posted, invoice page with UPI link + QR, UTR submission | An invoice appears on your phone and is payable by UPI |
| **5** | Treasurer: confirmation queue, receipts, defaulter list, summary page | Pay ₹1 → submit UTR → treasurer confirms → receipt appears; ledger totals balance |
| **6** | Hardening: headers/CSP, all isolation tests green, legal pages + consent, home-screen install, Sentry, nightly backup + a restore test, production deploy, end-to-end tests of the 3 key flows (join, complaint, pay + confirm) | Production is live and the restore test passes |
| **7** | Pilot launch: import the pilot's real data; ₹1 tests from GPay, PhonePe and Paytm to their UPI ID; walkthrough with the committee on their phones; fixes; print the lobby QR poster | First real residents have joined |

**Each evening:** you test the day's "done when" on your own phone, and anything broken is fixed first thing the next morning.

## Moved to weeks 2–4 (in order)

1. **Week 2:**
   - WhatsApp login and free-window alerts (once Meta approves)
   - bank-statement matching
   - Telugu
   - polls and documents
   - offline cash/cheque entry with a second approver
   - Upstash rate limits + Turnstile
   - Android app on the Play Store ([ADR 0009](adr/0009-launch-channels-and-store-rules.md))
2. **Week 3:**
   - staff logins and work orders
   - complaint deadlines and escalation
   - trial and plan automation
   - billing heads with split methods + corpus/sinking funds
   - joint owners, NRI owners and caretakers
   - AI categorisation on (if credits have arrived)
3. **Week 4:**
   - Razorpay Route + Smart Collect (needs company KYC)
   - Hindi + Urdu
   - analytics and status page
   - DPDP data export/delete self-service
4. **Later**, as in [product-plan.md §6.2](product-plan.md):
   - usage charges, move-in/out, parking
   - iPhone app
   - gate module, accounting, elections, asset register
   - Civic Mode relaunch

## Risks this week

| Risk | Mitigation |
|---|---|
| A prerequisite arrives late | Collect all of them before day 1; slip launch to day 8 rather than cut security |
| The pilot's spreadsheet is messy | Template sent on day 1; the import lists errors row by row |
| Manual payment confirmation is tedious in big societies | Fine for a 20–150-flat pilot; bank-statement matching in week 2 |
| No WhatsApp alerts lowers engagement | "Share to WhatsApp group" for notices; email + inbox; WhatsApp in week 2 |
| A UPI app refuses the society's UPI ID | ₹1 tests on day 7 with all three apps; the QR code works as the fallback |

## Done means

- [ ] Pilot society live on production with real flats and opening balances signed off by the treasurer
- [ ] At least one real complaint raised and closed, and one real payment confirmed with a receipt
- [ ] Isolation tests, unit tests and end-to-end tests green in CI
- [ ] Backup ran last night and a restore was tested
- [ ] Trial cost so far: ₹0
