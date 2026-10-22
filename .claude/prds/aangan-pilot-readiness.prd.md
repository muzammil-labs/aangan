# Aangan pilot readiness

*Written 21 Oct 2026 with `/ecc:plan-prd`. Reworks the build order in [docs/board-review.md §13](../../docs/board-review.md) from Phase 1.2 onward, given what is already built. The board review stays the reference for what "good" means (§5, §6, §12.4); this PRD is the reference for **what ships, in what order, and how we know it worked**.*

## Problem
Committees in Hyderabad apartment societies run money, repairs and notices on WhatsApp groups and spreadsheets, so residents can't see what they owe or why, repairs have no visible owner, and every rupee is a matter of trust in one treasurer. Aangan already does the hard parts well: isolation between societies, a double-entry ledger, maker-checker in the database, and AI with fallbacks. But no society uses it yet. Until three real societies run on it, nobody knows which of the remaining gaps matter: silence outside the app, English only, slow pages from India, and no staff side.

## Evidence
- **Product gaps (observed, internal):** the 20 Oct audit of 25 screens on the seeded society (board-review §3) found an unexplained balance (fixed in 1.1), a Home with no "what needs me now", no channel outside the app, English only, 0.8–5.6 s server pages from India, and no way for staff to close a job.
- **Demand:** Assumption — needs validation via discovery calls with 5+ committees, then 3 pilots. No committee has been interviewed and no society has agreed to a trial (founder, 21 Oct).
- **Market:** incumbents (MyGate, NoBrokerHood, ADDA) lead on gate security and scale; none publishes prices (board-review §10.1). That Telugu and money transparency are the wedge is an assumption to test in the pilots.

## Users
- **Primary: the committee of a 20–150-flat Hyderabad society.** The treasurer bills, chases and confirms payments; the president or secretary posts notices and decides. Trigger: the monthly maintenance cycle, and arguments about where the money went.
- **Primary: residents of that society.** A tenant who opens the app only to pay (Ravi, 32), and a Telugu-first owner who won't type (Lakshmi garu, 67). Trigger: a bill, a broken lift, a notice.
- **Secondary: society staff** (plumber, electrician, lift technician). They won't install an app; they will open a link.
- **Not for:** gate and visitor management (MyGate stays at the gate); large townships (400+ flats) before a load test; FM companies before 5 pilots.

## Hypothesis
We believe **one clear statement of dues, payments by UPI with receipts, and complaints that visibly get fixed, in English and Telugu,** will **replace the WhatsApp-and-Excel routine** for **committees and residents of small and mid-size Hyderabad societies**.
We'll know we're right when **in 3 pilot societies, 60% of flats join within 30 days, on-time dues rise 20 points over each society's own baseline, and median fix time halves**.

## Success Metrics
Targets from board-review §5.4. Baselines come from each society's last three months, collected at onboarding.

| Metric | Target in pilots | How measured |
|---|---|---|
| Flats joined by day 30 | 60% | Approved memberships ÷ flats (committee overview) |
| Dues paid by the due date | +20 points over baseline | Invoices paid on or before the due date ÷ invoices raised; baseline from the society's ledger or spreadsheet |
| Median time to fix a complaint | Half the baseline | Complaint timeline (created → resolved); baseline TBD — needs validation via committee interview at onboarding |
| Complaints closed with a photo | 80% | Resolved complaints with an "after" photo |
| Lobby QR to first useful screen | Under 90 s | Timed walkthrough with 5 residents per pilot |
| Weekly active households | 50% | Distinct flats with a session in the week — TBD: analytics are not built yet (needs a privacy-safe count) |
| NPS (residents / committee) | 40+ / 50+ | Survey at day 30 |
| Trial → paid | 40%+ | Billing records at day 30 |

## Scope
**MVP:** what one pilot society needs on day one, and what keeps it there for 30 days:
1. A society can be set up from its spreadsheet in a day, and residents can join from the lobby QR.
2. Every resident sees one "To pay" amount that adds up, pays by UPI, and gets a receipt (built in 1.1; not live yet).
3. Complaints go from report to fixed, with a visible owner and an after photo.
4. Notices reach residents outside the app.
5. The resident screens a Telugu-first owner uses are in reviewed Telugu.
6. Nothing a resident does costs the society or Aangan money during the trial, and residents' data is never used to train models.

**Out of scope** (board-review §5.3: the module freeze holds until pilot numbers say otherwise)
- Gate and visitor management, and gate hardware — MyGate stays at the gate.
- *Exception (founder, 21 Oct):* two low-risk additions were built inside the freeze: the vendor and AMC register (improvement idea B6) and an emergency contacts page (call 112 first; no in-app SOS). Vehicles, AI meeting minutes and paid amenity bookings wait for pilot numbers.
- A social feed, classifieds, ads, data sales, resident convenience fees, lending — these break the brand promise.
- Holding residents' money; Razorpay Route — needs company KYC and contradicts "your money never passes through us" for the default flow.
- A native iPhone app; the Android app — the web app comes first; Android after push and email exist.
- WhatsApp Business API — blocked on Meta verification and now billed per message; use "Share to WhatsApp group" plus push and email for the pilot.
- Hindi and Urdu — after Telugu is signed off.
- An FM console, a vendor/AMC register, AGM tools — after 5 pilots.
- New committee modules (billing-run wizard, Tally export) — after a treasurer has run one real month.

## Delivery Milestones
*What's left after PR #9, as ordered tasks for the next session: [remaining-work.plan.md](../plans/remaining-work.plan.md).*
<!-- Business outcomes, not engineering tasks. /plan turns each into a plan. -->
<!-- Status: pending | in-progress | complete -->
*Order set by the council of 21 Oct 2026 (see [the plan](../plans/pilot-go-live.plan.md#council-verdict)).*

| # | Milestone | Outcome | Status | Plan |
|---|---|---|---|---|
| 1 | Pilot go-live | A signed committee's society is set up in a day from its spreadsheet; the committee has signed off every flat's opening balance and handed over its baseline (last 3 months of collections and complaint fix times); residents sign in at QR-join volume, see a statement that adds up, pay ₹1 by UPI and get a receipt on the live site | in-progress | [pilot-go-live.plan.md](../plans/pilot-go-live.plan.md) |
| 2 | Complaints that get fixed | Staff get a job by link, press "On my way" and "Done" with a photo; the resident confirms; AI suggests severity, owner and first reply | in-progress (built 21 Oct: 0019, 0020, /j pages, tracker, triage; journey `staff-job-link.e2e.ts` passes on a local stack, 22 Oct (run 23); a live AI evaluation on real data still to run) | [complaint-resolution.multi-plan.md](../plans/complaint-resolution.multi-plan.md) |
| 3 | Reach outside the app | Dues reminders and complaint updates by email first, then web push; grouped, with quiet hours; the badge counts only what needs action | in-progress (email built and checked 21 Oct; web push built 22 Oct (0028), off until the VAPID keys are set; complaint, payment, contract and report notifications worded in the reader's language (0029, 0030); journey `notifications.e2e.ts` passes on a local stack, 22 Oct (run 23); real push and email delivery still to check once the keys exist) | [reach-outside-the-app.plan.md](../plans/reach-outside-the-app.plan.md) |
| 4 | Today, for residents and the committee | Everything that needs a resident is on their first screen; the president clears the week from one queue | in-progress (built 21 Oct: 0023, Home and Committee as Today; journeys pass on a local stack, 22 Oct, run 23) | [today-screens.plan.md](../plans/today-screens.plan.md) |
| 5 | The monthly "Aangan Clear" report | One page per month, numbers equal to the ledger, shareable to the WhatsApp group — the referral loop; the first one ships before the pilot's first month-end | in-progress (built 21 Oct: 0024, report page, print, picture in English and Telugu; journeys pass on a local stack, 22 Oct, run 23) | [aangan-clear-report.plan.md](../plans/aangan-clear-report.plan.md) |
| 6 | Payments confirm themselves | A UPI screenshot fills in the UTR and warns if the payee isn't the society | in-progress (built 21 Oct: 0025, screenshot reading and payee check; the live reading check needs ~20 real screenshots) | [payment-screenshot.plan.md](../plans/payment-screenshot.plan.md) |
| 7 | Telugu, signed off | Every resident screen in reviewed Telugu; a Telugu voice note becomes a correct complaint. Blocked on a reviewer — recruit one now, ideally from the pilot society | in-progress (21 Oct: every resident screen is in Telugu as a **draft**, and the Telugu voice complaint is built (0027), 0 of 1027 strings reviewed; guard test, reviewer toolkit (`npm run i18n:export/import/status`), glossary and translatable dues reminders (0026) built. Still to do: name a reviewer, run the live voice check on real recordings) | [telugu-signoff.plan.md](../plans/telugu-signoff.plan.md) |
| 8 | Pilot review | Day-30 numbers for each pilot decide what's next (board-review §13 Phases 2–4); re-check this order at pilot day 14 | in-progress (22 Oct: the review page `/admin/review/<society>` (0035) and the [day 14 and day 30 runbook](../../docs/runbooks/pilot-review.md) are built; the numbers need a running pilot) | [pilot-review.md](../../docs/runbooks/pilot-review.md) |

## Open Questions
- [ ] **Which society pilots first, and when?** The founder wants to start next week (Mon 26 Oct), but no society has agreed yet. Council verdict: Monday is for signing, not launching; the pilot starts once a committee signs and milestone 1 is met (realistically the week of 2 Nov). Milestone 1 can be ready by Monday regardless.
- [ ] **Hosting:** the live site is frozen until about 19 Nov (Netlify deploy credits used up). Council verdict: upgrade to Netlify Pro now (from $20 a month for 3,000 credits per Netlify's April 2026 changelog — [VERIFY] on the billing page) and move to Mumbai hosting during the pilot, with a before/after measurement, not in launch week.
- [ ] **Email at pilot volume:** Supabase's built-in sender allows about 2 emails an hour. Is Google sign-in enough for a pilot, or are a domain and Resend required before day one?
- [ ] **Telugu reviewer:** who signs off milestone 5?
- [ ] **Do pilots pay?** Board-review §10.2 has "Founding 10" at 25% off for 24 months in exchange for a case study; confirm before the first pitch.
- [ ] **Baselines:** will committees share three months of dues and complaint history? Without it, "+20 points" and "half the fix time" can't be measured.

## Risks
| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| No society is ready to start next week | High | High | Milestone 1 doesn't depend on the date; book discovery calls now; the first committee that says yes starts within a day |
| Imported opening balances are wrong, and a resident's first statement shows arrears they already paid | Medium | Severe (trust lost in the WhatsApp group) | The committee checks and signs off every flat's balance before statements are visible to residents |
| QR-join day overwhelms login (built-in email ~2 an hour; Google sign-in limited to test users while the consent screen is in testing) | High until fixed | Severe (the 60% join metric is decided that day) | Publish the consent screen, and add a domain + Resend before go-live |
| No baseline, so the pilot can't show improvement | High | High | Collect 3 months of collections and complaint history at signing; record them before day 1 |
| The live site can't be updated before the pilot (deploy credits) | High | Severe | Owner decides hosting this week (open question 2); otherwise the pilot runs without 1.1's statement |
| A money screen disagrees with the ledger | Medium | Severe | 1.1's statement equals the balance by construction; nightly money check; ₹1 test before residents join |
| Residents' photos on Gemini's free tier | High until billing is on | High (trust, DPDP) | Turn on billing before the first real resident; AI stays off for the pilot until then |
| Supabase free project pauses after inactivity | Medium | Severe | Move to Supabase Pro before go-live |
| Polishing without customers | High | High | Milestones 2–7 ship during the pilot, in the order its numbers suggest; 2 weeks max before a re-plan |
| Solo-founder bandwidth (sales and setup in the same week as building) | High | High | Setup tasks are all 2–30 minutes (improvement-ideas §A); Claude builds while the founder sells |
| Machine translation reads badly to residents | Medium | Medium | Native reviewer signs off; never ship raw machine translation |

---
*Status: APPROVED SCOPE (framing, freeze and pilot target confirmed by the founder on 21 Oct 2026); evidence is an assumption until discovery calls. Implementation planning: [/plan](../plans/pilot-go-live.plan.md).*
