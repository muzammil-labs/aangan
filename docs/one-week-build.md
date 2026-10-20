# Aangan v1: the one-week build

The execution checklist for building Aangan v1 with Claude in 7 days. The full product, its reasons and its later phases are in [product-plan.md](product-plan.md); the specs in [specs/](specs/) are the reference for weeks 2+.

**Goal:** by day 7, a working, secure, **sales-ready** service on staging, ready to start a real society's trial the week they sign up. Residents join, raise complaints and pay dues by UPI; the treasurer confirms payments and residents get receipts.

**Assumes:** you're full-time this week and answer questions quickly. Claude writes the code and you test on your phone each evening. If any prerequisite below arrives late, launch slips a day rather than cutting security.

**Never cut, even to save time:**
- isolation between societies (row-level security + tests)
- nightly backups with a restore test
- correct money records (double-entry ledger, invoices that can't be edited)

---

## Before day 1 (from you): all free, no card needed

There are **no clients yet**, so anything that only matters for a real society is deferred to the first sign-up (list below).

- [x] **Private GitHub repo:** `muzammil-labs/aangan` (connected and pushed).
- [ ] **Supabase:** one free project, `aangan-staging`, in **Mumbai** (sign in with GitHub). Put its URL and keys in `apps/web/.env.local`, never in chat.
- [ ] **Netlify:** sign in with GitHub → import `muzammil-labs/aangan` (the root `netlify.toml` sets the build) → add the same env vars. Free plan, for building only ([ADR 0010](adr/0010-hosting-until-first-society.md)).
- [ ] **Google sign-in client:**
  - Google Cloud Console → new project → APIs & Services → OAuth consent screen + Credentials → OAuth client ID (Web).
  - **No billing account is needed.**
  - Paste the client ID and secret into Supabase → Authentication → Providers → Google.

**Not needed now:**
- **Domain:** later, in ~30 minutes, with [runbooks/domain-setup.md](runbooks/domain-setup.md). Everything reads one setting, `APP_URL`.
- **Resend:** comes with the domain. Until then, email-code login uses Supabase's built-in sender (2 emails an hour, fine for testing), and Google sign-in works fully.
- **Google Cloud billing / ₹1,000 prepayment:** not needed. The production host is chosen when the first society signs up.
- **Pilot society data:** not needed. A seeded test society ("Lakeview Residency", 120 flats) stands in until a real one signs up.

**Deferred to the first real sign-up:**
- Production Supabase project and production host ([ADR 0010](adr/0010-hosting-until-first-society.md)).
- Domain + Resend (runbook).
- Importing the society's flats and opening balances.
- ₹1 UPI tests from GPay, PhonePe and Paytm.
- Committee walkthrough and lobby QR poster.

## In scope (week 1)

| Area | Included | Kept simple |
|---|---|---|
| Login | Google sign-in + email code (Supabase's built-in sender until the domain and Resend exist) | WhatsApp login comes after Meta verification |
| Society setup | Admin page to create a society; Excel import of flats **and opening balances**; invite QR/link; join request → committee approval | No self-serve society signup yet |
| Roles | Resident, committee admin, treasurer | The full permission matrix comes later |
| Complaints | Photo or text; category; assign to a staff member by name; status (open → assigned → in progress → resolved → closed); timeline; resident sees updates | Keyword-based categories. The existing Gemini AI sits behind a switch, **off until Google startup credits arrive**, so trials stay ₹0. Staff don't log in yet |
| Notices | Committee posts notices; residents see them in the app; **"Share to WhatsApp group"** button | Polls and documents were pulled forward (see below) |
| Dues | Billing rule (fixed or per sq ft) + one-off charges; monthly invoice run; double-entry ledger; opening balances posted; invoice page with **UPI link + QR to the society's business UPI**; resident submits UTR (duplicate UTRs blocked); treasurer confirms; receipt page; defaulter list; collected-vs-outstanding summary | Bank-statement auto-matching and Razorpay later |
| Notifications | In-app inbox + email | No paid channels at all, so a trial can't cost money |
| Security | Row-level security on every table + isolation tests; security headers and CSP; Supabase's built-in login rate limits; photos resized and location data stripped; Privacy Policy, Terms and consent at signup | Upstash rate limits and Turnstile later |
| Running it | Staging on free tiers (Supabase + Netlify); CI on GitHub; Sentry; nightly encrypted backup + one restore test; installable web app (home-screen icon, manifest, icons); everything host-neutral (`APP_URL`, Dockerfile) | Production host, Android and iPhone apps, analytics, status page at the first sign-up or later |

## Day by day

| Day | Build (Claude) | Done when |
|---|---|---|
| **1** | `packages/db`: schema for societies, blocks, units, profiles, memberships, roles, consents; row-level security + isolation tests (run in CI with an in-process Postgres, no Docker needed). Login (Google, email code). App shell: resident tabs (Home, Complaints, Dues, Notices), committee area, admin page. zod-validated config | You log in on staging; tests prove society A can't see society B |
| **2** | Society setup: create society, Excel import (flats + opening balances) with row-by-row error report, invite QR, join request + approval, roles | A test society with 120 flats and correct starting balances |
| **3** | Complaints: photo upload to Supabase Storage (resized, location stripped), categories, assign, status, timeline; in-app inbox + email alerts; notices + WhatsApp-share button | A complaint raised on your phone is assigned and closed by the committee, and you're notified |
| **4** | Billing: rules, invoice run, double-entry ledger, opening balances posted, invoice page with UPI link + QR, UTR submission | An invoice appears on your phone and is payable by UPI |
| **5** | Treasurer: confirmation queue, receipts, defaulter list, summary page | Pay ₹1 → submit UTR → treasurer confirms → receipt appears; ledger totals balance |
| **6** | Hardening: headers/CSP, all isolation tests green, legal pages + consent, home-screen install, Sentry, nightly backup + a restore test, end-to-end tests of the 3 key flows (join, complaint, pay + confirm) | Staging is solid and the restore test passes |
| **7** | **Sales-ready:** full walkthrough on your phone as resident, committee and treasurer using the seeded test society; fixes; a 2-minute screen recording and the committee pitch deck ([sales/committee-pitch.html](sales/committee-pitch.html), prints to PDF); the "first sign-up" checklist ready to run | You can show the live app to a committee and start their trial the same week |

**Each evening:** you test the day's "done when" on your own phone, and anything broken is fixed first thing the next morning.

## Day 7 kit

- **Setup, all at once:** [runbooks/setup.md](runbooks/setup.md)
- **Demo society:** `npm run db:seed-demo` and [runbooks/demo-society.md](runbooks/demo-society.md)
- **Committee walkthrough and recording shot list:** [sales/demo-walkthrough.md](sales/demo-walkthrough.md)
- **Pitch deck:** [sales/committee-pitch.html](sales/committee-pitch.html)
- **First sign-up checklist:** [runbooks/first-signup.md](runbooks/first-signup.md)

## Pulled forward from later weeks (built, tested, live)

- **Polls**: one vote per flat, secret ballot, results hidden until your flat votes (migration 0006).
- **Expenses with a second approver and a resident Transparency page**: collected vs spent, spending by category, fund balance, complaint performance (0007).
- **Offline cash / cheque / bank-transfer receipts with a second confirmer**, posted like UPI payments (0008).
- **Snap the bill (AI)**: the treasurer photographs a vendor bill and Aangan fills amount, date (Indian day-first), vendor and category; tested on real-looking bills, about 2 s. Pattern from the MIT-licensed bhimrazy/receipt-ocr, with our own validation.
- **"Me too" complaints**: while a resident describes a common-area problem, matching open complaints appear; one tap adds their flat instead of a duplicate, and the committee sees how many flats are affected (0014).
- **Complaint escalation**: every 15 minutes (pg_cron on Supabase) open complaints past their fix-by time alert the committee, tell the resident, and show on the timeline, once each (0012).
- **Your data and account (DPDP)**: residents correct their details, download everything Aangan holds about them, and delete their account; personal data goes, the society's records stay without a name (0013). Public `/account/delete` page for the Play listing.
- **Ask Aangan (AI helpdesk)**: residents ask routine questions on Home ("when is maintenance due?", "clubhouse timings?", "which of my complaints are late?") and get answers only from their own society's facts, read with their own permissions, plus a one-tap next step. Declines what it doesn't know and ignores prompt injection; about 1 to 4 s. Idea from Condo Control's AI resident helpdesk.
- **AI notice drafts with Telugu**: the committee jots rough notes and gets a clear notice, optionally with a Telugu version below, to edit before posting.
- **AI fair use**: a per-person daily allowance on every AI feature, so one person can't use up the society's AI (0016).
- **"Me too" updates and poll quorum** (0015): residents who pressed "Me too" hear when the complaint moves; polls can require a share of flats to vote (Loomio-style quorum).
- **AI photo reading tested**: 14/14 correct on a set of society photos (including 4 that show no problem), about 2 s, with two fast models hedged.
- **Bank-statement matching**: the treasurer uploads the bank's CSV, Aangan finds each resident's UTR in it, and confirms all exact matches in one click (amount differences and missing UTRs stay in the manual queue). The file is read once and never stored.
- **Amenity booking**: clubhouse/courts with slots, no double-booking guaranteed in the database, per-flat limit, committee cancel with notice (0010).
- **Documents**: bylaws, minutes, audit reports; content-checked uploads, private storage, signed links (0009).
- **Activity log** (plain-English audit trail), **setup checklist** for a new society, **CSV export** of flats with dues.
- **AI photo reading is on** (Gemini, hedged across two models). The free key allows ~20 reads a day per model, so **turn on billing before real residents use it**.
- Light theme by default with an opt-in dark mode; desktop sidebar shell; branded 404 and error pages.

## Moved to weeks 2–4 (in order)

1. **Week 2:**
   - WhatsApp login and free-window alerts (once Meta approves)
   - Telugu
   - Upstash rate limits + Turnstile
   - Android app on the Play Store ([ADR 0009](adr/0009-launch-channels-and-store-rules.md))
2. **Week 3:**
   - staff logins and work orders
   - trial and plan automation
   - billing heads with split methods + corpus/sinking funds
   - joint owners, NRI owners and caretakers
   - AI categorisation on (if credits have arrived)
3. **Week 4:**
   - Razorpay Route + Smart Collect (needs company KYC)
   - Hindi + Urdu
   - analytics and status page
   - DPDP society-level export (individual export/delete is done)
4. **Later**, as in [product-plan.md §6.2](product-plan.md):
   - usage charges, move-in/out, parking
   - iPhone app
   - gate module, accounting, elections, asset register

## Risks this week

| Risk | Mitigation |
|---|---|
| A prerequisite arrives late | Collect all of them before day 1; slip launch to day 8 rather than cut security |
| The pilot's spreadsheet is messy | Template sent on day 1; the import lists errors row by row |
| Manual payment confirmation is tedious in big societies | Fine for a 20–150-flat pilot; bank-statement matching in week 2 |
| No WhatsApp alerts lowers engagement | "Share to WhatsApp group" for notices; email + inbox; WhatsApp in week 2 |
| A UPI app refuses the society's UPI ID | ₹1 tests on day 7 with all three apps; the QR code works as the fallback |

## Done means

- [ ] All three roles (resident, committee, treasurer) work end to end on the seeded test society, on your phone
- [ ] A test complaint raised and closed, and a ₹1 test payment confirmed with a receipt
- [ ] Isolation tests, unit tests and end-to-end tests green in CI
- [ ] Backup ran last night and a restore was tested
- [ ] Trial cost so far: ₹0
