# Aangan: board review and master plan

**Date:** 20 October 2026 · **Status:** approved by the founder on 20 October 2026; Phase 0 in progress.
**Use this as the reference** for what "good" means in Aangan: every feature passes the quality bar in §12.4 before it ships.
Extends [product-plan.md](product-plan.md) (the v1 plan and its decisions). Once approved, its build order replaces §B of [improvement-ideas.md](improvement-ideas.md).

How the review was done:
- A hands-on audit of 25 screens on the seeded demo society: as a resident on a phone (390 px) and as the president on a desktop (1440 px).
- Live response times measured from India against aangan-society.netlify.app.
- A read of the money, notification, auth and AI code paths.
- Market research: competitors, WhatsApp's October 2026 pricing change, Kimi K3 and TokenRouter.
- ECC skills: `plan`, `council` (run inline, four voices), `product-lens`, `competitive-platform-analysis`, `cost-aware-llm-pipeline`, and the `ui-ux-pro-max` design-system search.

---

## 1. The verdict on one page

**Aangan is well built but not yet well felt.** The engineering is better than most products in this market: row-level security with isolation tests, a double-entry ledger in paise, maker-checker enforced by the database, 16 tested migrations, and four AI features with fallbacks and per-person allowances. What residents and committee members actually experience is weaker:

1. **It is silent.** Nothing reaches residents outside the app. The email sender isn't configured (`RESEND_API_KEY` is empty), and there is no push and no WhatsApp. An app nobody is pulled back into feels dead, whatever is inside it.
2. **It speaks one language.** The positioning promises English, Telugu, Hindi and Urdu; the product is English only.
3. **Money screens don't show the math.**
   - The demo resident sees "₹5,750 due", a "Pay ₹2,750" button and a single ₹2,750 invoice. The ₹3,000 of arrears appears nowhere.
   - An invoice 10 days late is labelled "Due", not "Overdue".
   - For a product sold on money transparency, this is the biggest single risk.
4. **Every screen is the same stack of cards.**
   - Home repeats itself: a dues card and a pay button, a complaints card and a complaints list, the latest notice and a notices list. It runs to three phone screens with no sense of "what needs me now".
   - AI lives in side boxes instead of inside the flows.
5. **It is slow from India.**
   - Server-rendered pages take 0.8–1.3 s to start arriving when warm and 5.6 s on a cold start; static files arrive in 0.2 s.
   - The server functions most likely run in the US (the host's default) while the database is in Mumbai, and every page checks the session over the network twice.
6. **"Complaints that get fixed" stops at the committee.** Staff (plumber, electrician, lift technician) have no way to receive a job, say they're on the way, or close it with a photo.
7. **The demo looks broken.**
   - The demo resident has 90 "Payment received" notifications, because the seed files every flat's payment as them, and the bell shows 99+.
   - The demo society has no UPI ID, so the core "pay" moment shows a warning.

**Proposed decision:**
- Freeze new modules.
- Spend about two weeks making five loops excellent, in Telugu as well as English, and reaching residents where they already are:
  - join
  - report → fix
  - bill → pay → receipt
  - notice → read
  - money → trust
- Then put Aangan in front of three pilot societies and let their numbers decide what comes next.

### Board scorecard

| Seat | Score | In one line |
|---|---|---|
| SaaS investor (India B2B) | 6/10 product · 3/10 business | Strong base, no customers yet. Prove dues and fix-time gains with 3 pilots before adding modules. |
| Resident, tenant (Ravi, 32) | 5/10 | "Tell me exactly what I owe and why, let me pay in two taps, and message me when something matters." |
| Resident, owner (Lakshmi garu, 67) | 3/10 | "English only, small text, too much on the screen. Let me speak my complaint in Telugu." |
| Treasurer | 6/10 | The payments queue and bank matching are good. Billing is one long form, with no ageing, no reminders and no Tally export. |
| President / secretary | 6/10 | The overview is useful. They want one "needs my decision" queue and a monthly report to share. |
| Staff (plumber, guard) | 1/10 | Not in the product yet. |
| Staff engineer | 7/10 | Excellent data foundations. Latency, monitoring and translation support are the gaps. |
| QA lead | 4/10 | Strong database tests, but only one end-to-end smoke test, no signed-in journeys and no AI evaluation in CI. |
| Product designer | 5/10 | Clean and accessible but generic: equal weight everywhere, repetition, few moments that feel good. |
| Brand strategist | 5/10 | Good name, voice and colours. The product doesn't carry the brand, and one landing photo is off-brand. |
| AI lead | 7/10 | Four grounded, allowance-guarded features. Next: AI inside triage, payments and voice, with evaluation sets. |
| Security & privacy counsel | 6/10 | Good controls, but free-tier Gemini may use photos to improve Google's products, pasted keys are unrotated and there's no rate limiting. |
| Growth lead | 3/10 | Nothing yet brings in the next society. The monthly transparency report should be that loop. |
| CFO | 5/10 | Pricing is sensible. WhatsApp stopped being free on 1 Oct 2026. Break-even needs about 17 paying societies. |

---

## 2. Council: what must change, and what comes next?

The council ran inline in four voices, without subagents, with each voice grounded in the audit.

**Architect:** Stop adding modules. Make the five core loops effortless and bilingual, reach residents outside the app, put AI inside each loop, then pilot.
*Why:* the feature list already exceeds what a pilot needs; the gaps are in the experience. Revenue comes from outcomes (dues on time, fixes on time), not from the number of modules.

**Skeptic:** "Top of the line" without a single customer is the founder's taste, not the market's. Fix the trust bugs and the demo in days, then let five committees define "satisfying".
*Why:* unvalidated polish can absorb months, and part of the lackluster feeling comes from fake data and having no real residents.

**Pragmatist:** Order the work by return:
1. Money clarity and a "Today" home.
2. Telugu.
3. Push and email.
4. Staff job links.
5. WhatsApp, once Meta verifies the business.

Use the free Kimi tokens for translation drafts.
*Why:* the first four have the highest impact for the effort and need nothing from outside.

**Critic:** These are the real failure modes:
- One wrong rupee loses a society for good.
- An AI answer could contradict the statement.
- Residents' photos are on a free tier that may be used to improve Google's products.
- An unknown gateway could see residents' data.
- A 5-second cold start greets people on first open.
- Everything depends on one founder's time.

*Why:* trust products fail at the edges, not in the feature list.

### Verdict
- **Consensus:** freeze modules; fix money clarity, Home and the demo first; add Telugu and outside-the-app channels; then pilot.
- **Strongest dissent:** the Skeptic's "don't polish in a vacuum". Accepted in part: discovery calls run alongside the build, and the polish phase is capped at about two weeks with pilot dates set now.
- **Premise check:** "top of the line" is redefined as measurable pilot results (§5.4), not a feature list.
- **Recommendation:** Phase 0 and Phase 1 of §13, then pilots.

---

## 3. What the audit found

| # | Finding | Where | Why it matters | Fix (phase) |
|---|---|---|---|---|
| 1 | Balance ₹5,750, pay button ₹2,750 and one ₹2,750 invoice; arrears not shown | Home, Dues (`dues/page.tsx` lists invoices, but the balance comes from `unit_balance`) | A transparency product that can't explain a balance loses trust | Statement view and one consistent amount (P1) |
| 2 | Invoice due 10 Oct shown as "Due" on 20 Oct; Home says "Next payment due 10 Oct" | Dues, Home | Lateness is misread by residents and committees | Overdue states everywhere (P1) |
| 3 | Home is three phone screens of repeated cards | Home | No "what needs me now" | Today feed (P1) |
| 4 | 99+ badge; one inbox item per event | Inbox | Notification fatigue: residents stop looking | Grouping, digests, preferences (P1); seed fix (P0) |
| 5 | No push, no email sender, no WhatsApp | Whole product | Nothing brings residents back | Push and email (P1), WhatsApp (P3) |
| 6 | English only | Whole product | The positioning promises four languages; elderly residents and staff are excluded | Translation layer + Telugu (P1), Hindi/Urdu (P2) |
| 7 | AI sits in separate boxes (photo box, Ask card, draft panel) | Complaint form, Home, Notices | Feels bolted on | AI inside triage, payments, voice (P1) |
| 8 | No staff side | Complaints | The fix loop never visibly closes | Staff job links with photo close (P1) |
| 9 | Server pages: 0.8–1.3 s warm, 5.6 s cold from India; two session round trips per request (`lib/supabase/proxy.ts:30`, `lib/auth.ts:22`) | Live site | Every tap feels slow | Functions in Mumbai, one RPC per screen, local session check (P0) |
| 10 | Billing page: one long form plus an unsearchable list of every invoice | Committee → Billing | Breaks down after a few months | Billing-run wizard, search, ageing (P2) |
| 11 | Landing "Dues" photo shows a phone full of social-media icons | Landing | Contradicts "no ads, no data selling" | Real product screens (P2) |
| 12 | Demo resident gets every flat's receipt (`packages/db/seed/demo-society.sql:124` submits all UTRs as them); no UPI ID | Demo society | Sales demos look broken | Seed realism (P0) |
| 13 | One smoke end-to-end test; signed-in flows untested in CI | `apps/web/e2e` | Bugs like the empty Notices page survive for weeks | Journey tests (P0) |
| 14 | Gemini free tier used for residents' photos | `@aangan/ai` | Free-tier data may be used by Google to improve products; contradicts product plan §4.8 | Paid tier before pilots (you) |

The 90 receipts are not a product bug: `confirm_utr` notifies only the person who submitted that UTR (`packages/db/migrations/0005_payments_receipts.sql:104`). The seed is what's wrong.

---

## 4. The board, seat by seat

### Investor (India B2B SaaS)
- **Keep:**
  - The wedge: the committee's money and trust, used alongside whatever gate app the society already has.
  - The rule that Aangan never holds money.
  - Gross margins of 85–93%.
- **Change:** sell outcomes, not features. A committee buys "dues on time went from 62% to 91%", not "we have polls".
- **Before any fundraising:**
  - 20+ paying societies.
  - A case study with before/after numbers.
  - One channel partner (an FM company or builder) that brings societies in bulk.
  - Societies that stay through a committee change.
- **The moat to build:**
  - A society's history (ledger, complaints, documents) becomes the asset nobody wants to migrate.
  - Language and WhatsApp reach, which national apps do poorly.

### Residents
- **Ravi (tenant, 32, IT):** opens the app only to pay. Wants the exact amount and why, two taps to the UPI app, a receipt he can forward, and a message instead of a badge.
- **Lakshmi garu (owner, 67, Telugu first):** needs Telugu, large text, a voice note instead of typing, and a number to call.
- **Ayesha (homemaker, 41, Urdu, Hindi and English):** cares about water, the lift and security. Wants to know who is coming and when, and to see the photo after the fix.
- **NRI owner:** pays from abroad. Wants statements and receipts by email, and reminders in their own time zone.

### Committee
- **Treasurer:** "My month is: bill, chase, confirm, record cash, pay vendors with two approvals, hand accounts to the auditor." Needs:
  - a billing-run wizard
  - receivables ageing
  - an automatic, polite reminder ladder
  - Tally export
  - an auditor login
- **Secretary:** templates for notices and AGMs, translation, read receipts, attendance and minutes.
- **President:** a weekly "needs your decision" digest, and a monthly report for the notice board and the WhatsApp group.

### Staff and facility manager
"I don't have the app and won't install one. Send me the job on WhatsApp; let me press 'On my way' and 'Done' with a photo." A signed link per job, with no login, is enough.

### Staff engineer
- **Strong:**
  - RLS with isolation tests and maker-checker in SQL.
  - An append-only ledger.
  - All model access goes through `@aangan/ai`.
  - Forward-only migrations tested in PGlite.
  - CI with a secret scan.
- **Gaps:**
  - Latency: the hosting region, sequential queries, and `getUser()` round trips in both the proxy and the page.
  - No error monitoring.
  - No translation layer.
  - Notifications are written straight to the inbox, with no channel layer.
  - Netlify's per-deploy credits slow every release.

### QA lead
- Database and unit tests are good; the browser layer is almost untested.
- Needs:
  - signed-in journey tests against a seeded society
  - visual snapshots of key screens
  - automated accessibility checks
  - AI evaluation sets in CI
  - a nightly check that the money adds up
  - a load test before the first large society

### Product designer
- **Diagnosis:** correct but not considered.
  - Every page is a header, cards and lists, all with the same visual weight.
  - Information repeats.
  - Few moments feel good: a receipt, a fixed photo, progress towards a deadline.
- **Direction:**
  - A "Today" feed instead of dashboards.
  - Money that always shows its working.
  - A delivery-style fix tracker.
  - Bigger, calmer type in a large-text mode.
- **From the design-system search:**
  - **Confirmed:** the teal trust palette Aangan already uses.
  - **Rejected:** glassmorphism, because blur is slow on budget Android phones and hurts contrast.
  - **Rejected:** Cinzel / Josefin Sans, a luxury real-estate register with no pairing for Telugu or Urdu.

### Brand strategist
- The name and voice are right; the product now needs to carry the brand:
  - the courtyard arch as a recurring motif
  - marigold reserved for the moments that matter
  - photos of real Hyderabad societies
- **Brand idea: "In the open."** Everything a society does, every rupee and every repair, is visible to the people who pay for it.

### AI lead
Four features are live, grounded and allowance-guarded. The next step is **classification inside every flow**, with evaluation sets so quality is measured, not assumed (§8):
- triage for the committee
- voice in four languages for residents
- payment screenshots read for the treasurer
- before/after checks when staff close a job

### Security & privacy counsel
- Before pilots, move residents' AI calls to Gemini's paid tier: free-tier data may be used to improve Google's products.
- Rotate the keys pasted in chat.
- Add rate limiting on login, uploads and AI.
- Keep Kimi and TokenRouter away from personal data (§11).
- DPDP basics:
  - a data processing agreement with each society
  - a breach runbook
  - retention rules
  - the list of processors in the privacy notice

### Growth lead
- **The loop that brings in the next society:** the monthly "Aangan Clear" report.
  - The committee shares it to the WhatsApp group and the notice board, with a quiet footer: "Run your society in the open · Aangan".
  - Residents sit in many groups, and their relatives live in other societies.
- **Channel partners:** FM companies (one contract, many societies), builders at handover, RWA federations.
- **Activation:** within 30 days, 60% of flats joined, one billing cycle paid through Aangan, and one complaint closed on time.

### CFO
- Keep the price list, but budget WhatsApp. Since 1 October 2026, Meta charges for:
  - service replies beyond 1,000 a month per business number
  - utility messages sent inside the 24-hour window
- Running costs after launch are about ₹30k a month, including part-time help but not the founder's pay. At about ₹2,000 average per society and ~88% margin, that is covered at **about 17 paying societies**.

---

## 5. Product north star

### 5.1 The 10-star experience
**For a resident, the society runs without them having to think about it.**
- When something matters, a message arrives in their language: "Maintenance for October is ₹2,750, due Friday. Pay."
- Two taps later the UPI app has paid the society, and the receipt is on their phone.
- A broken light is reported with a voice note or a photo. They see the electrician's name, when he's coming, and the photo after the fix.
- Once a month, a one-page report shows every rupee.

**The committee spends 15 minutes a week:**
- One queue: payments already matched to the bank, two bills to approve, one late complaint.
- The AGM pack writes itself.

### 5.2 The smallest version of that, built now
- Today feeds
- The dues statement
- The fix tracker with staff links
- Voice and photo complaints with triage
- The payment screenshot reader
- Telugu
- Push and email with digests
- The monthly report
- The speed work

### 5.3 Anti-goals (not now)
- Gate and visitor hardware (keep MyGate at the gate)
- A social feed or classifieds
- Ads or data sales
- Holding residents' money
- A general-purpose chatbot
- A native iPhone app before the web app is excellent

### 5.4 How we know it works

| Metric | Target in pilots |
|---|---|
| Resident time from lobby QR to first useful screen | Under 90 seconds |
| Flats joined by day 30 | 60% |
| Dues paid by the due date | +20 points over the society's own baseline |
| Median time to fix a complaint | Half the baseline |
| Complaints closed with a photo | 80% |
| Weekly active households | 50% |
| NPS (residents / committee) | 40+ / 50+ |
| Trial → paid | 40%+ |

---

## 6. Experience blueprint (UI/UX)

### 6.1 Principles
1. **One screen, one job.** The first thing on a screen is what needs the person.
2. **Money shows its working.** Every amount opens into the lines that make it up.
3. **Progress, not status labels.** Show who, when, and what happens next.
4. **Speak like a neighbour, in their language.** Telugu, Hindi and Urdu are first-class, including right-to-left.
5. **Calm by default.** One badge count that means something; digests instead of floods; quiet hours.
6. **Moments that feel good.** A receipt worth forwarding, a before/after photo, a report worth sharing.
7. **Fast on a ₹10,000 phone on 4G.** Speed is a feature.

### 6.2 Signature screens

**Resident: Today** (replaces Home's card stack)
```
┌────────────────────────────────────┐
│ Aangan              తెలుగు  [2] (RK)│
│ Good evening, Ravi · B-304         │
├────────────────────────────────────┤
│ NEEDS YOU                          │
│ ┌────────────────────────────────┐ │
│ │ ₹5,750 to pay · overdue 10 days│ │
│ │ October maintenance     ₹2,750 │ │
│ │ Arrears before October  ₹3,000 │ │
│ │ [ Pay ₹5,750 by UPI ]          │ │
│ └────────────────────────────────┘ │
│ ┌────────────────────────────────┐ │
│ │ Vote: repaint the clubhouse?   │ │
│ │ Closes Friday · 41% voted [Vote]│ │
│ └────────────────────────────────┘ │
│ YOUR COMPLAINTS                    │
│ Kitchen sink leak                  │
│ Suresh is on the way · by 6 pm ●●●○│
│ YOUR SOCIETY THIS MONTH            │
│ 76% collected · 9 fixed · ₹1.5L    │
│ spent  → See every rupee           │
│ [ mic  Speak ]  [ camera  Snap ]   │
└────────────────────────────────────┘
```

**Dues statement**
```
Flat B-304 · statement
Arrears before October          ₹3,000
October maintenance (INV-000060) ₹2,750
Paid this month                     ₹0
──────────────────────────────────────
To pay                          ₹5,750   overdue since 10 Oct
[ Pay ₹5,750 ]   [ Pay only October, ₹2,750 ]
How is maintenance worked out?  ₹2.50 × 1,100 sq ft
```

**Fix tracker**
```
#2 Lift stuck between 3rd and 4th floor
Reported ── Seen ── Assigned ── On the way ── Fixed ── You confirm
   ●─────────●─────────●───────────○─────────────○─────────○
Suresh (lift technician) · arriving by 6:30 pm        [ Call ]
Before [photo]        After [appears when fixed]
3 flats affected · escalated to the president at 8:20 pm
```

**Committee: Today**
```
Today · Lakeview Residency                                Tue 20 Oct
┌ Needs a decision (4) ──────────────────────────┐ ┌ This month ─────────┐
│ 3 payments matched to the bank   [Confirm all] │ │ Collected 76%       │
│ TSSPDCL bill ₹38,500 (2nd approval) [Review]   │ │ Overdue flats 29    │
│ #2 Lift, overdue 23 h               [Assign]   │ │ Fixed on time 82%   │
│ Join request: B-702, owner          [Approve]  │ │ Notice read 31%     │
└────────────────────────────────────────────────┘ └─────────────────────┘
```

### 6.3 Design-system upgrades
- **New components:**
  - ActionCard (one primary action, one-line why)
  - StatementRow
  - ProgressTracker
  - PulseRing
  - ReceiptCard (exports as a shareable image)
  - LanguageSwitch
  - VoiceButton
  - a skeleton set
- **Type:** Plus Jakarta Sans with Noto Sans Telugu, Noto Sans Devanagari and Noto Nastaliq Urdu, plus a Large-text setting (+25%).
- **Motion:**
  - 150–250 ms state changes.
  - A short success animation for payments and fixes.
  - Skeletons instead of spinners; nothing that loops.
  - Reduced-motion settings respected.
- **Illustration:** a small set drawn from the courtyard arch, two-tone teal and marigold, for empty states and success moments (allowed by brand guide §5).
- **Photography:** real Hyderabad society photos, used with permission. Replace the stock phone photo on the landing page now.

---

## 7. Brand platform

| Element | Aangan |
|---|---|
| Purpose | Make living together in a society fair and calm. |
| Promise | Every rupee and every repair, in the open. |
| Idea | "In the open": the courtyard is the open, shared space of a home. |
| Personality | Clear, fair, neighbourly, calm (brand guide §4). |
| Tagline candidates (test with residents) | "Run your society in the open." · Hindi: "सब कुछ साफ़, सबके सामने।" · Telugu: written by a native writer, not translated |
| Signature moments | The receipt, the fixed photo, the monthly report, the lobby QR poster |
| Trust marks | "Your money never passes through us" · "Your data stays in India" · "No ads, ever" |

**Brand assets to produce:**
- an in-app illustration set
- receipt and report designs
- a 60-second demo video in English and Telugu
- a sales deck
- the one-page committee proposal, in English and Telugu
- lobby poster v2
- WhatsApp message templates in four languages
- a case-study template

---

## 8. Aangan Intelligence: AI inside every flow

### 8.1 Rules
- **AI suggests; people decide.** AI never moves money, closes a complaint or posts a notice by itself.
- **Every answer shows its source:** the statement line, the notice, the bye-law clause.
- **Every AI feature has:**
  - a path that works without AI
  - a per-person allowance (migration 0016)
  - an evaluation set with a pass mark
- **Residents' data goes only to providers** that commit to no training and sign a data processing agreement.

### 8.2 Capability map

| Capability | Input → output | Who sees it | Status / phase | Pass mark |
|---|---|---|---|---|
| Complaint reader | Photo, text or voice in any of 4 languages → category, severity, safety flag, location, title and description (English + the resident's language) | Resident (prefill), committee | Photo live; voice, severity, safety P1 | ≥90% category on 100 photos; every safety hazard flagged |
| Triage and routing | Complaint + staff roster + workload → suggested assignee, deadline, first reply | Committee | P1 | Committee accepts ≥70% of suggestions |
| Duplicate finder | New complaint → open complaints about the same thing | Resident | Keyword match live; AI confirmation P1 | ≥85% precision |
| Fix check | Before + after photo → "looks fixed" / "not the same place" | Resident, committee | P2 | Flags ≥90% of mismatched photos |
| Payment screenshot reader | UPI screenshot → UTR, amount, date, payee UPI ID; warns if the payee isn't the society | Resident (prefill), treasurer | P1 | ≥98% exact UTR on 50 screenshots |
| Bank statement reader | Any bank's CSV or PDF → entries; narration → likely flat | Treasurer | CSV live; PDF + narration P2 | ≥95% correct flat on matched rows |
| Bill reader + anomaly flags | Bill photo → expense fields; flags unusual amounts and repeated bill numbers | Treasurer, second approver | Reader live; flags P2 | — |
| Ask Aangan | Question → grounded answer + next step | Residents | Live; documents with citations P2; WhatsApp P3 | ≥95% correct on 50 questions; every injection attempt refused |
| Notice writer + translator | Rough notes → notice in 4 languages; plain-language rewrite | Committee | English + Telugu live; 4 languages P1 | Native reviewer rates ≥4/5 |
| Monthly report narrative | The month's numbers → one-page summary in 4 languages | Everyone | P2 | Numbers match the ledger exactly (checked in code, not by the model) |
| Recurring-problem finder | Complaint history → "3 leaks in the B-stack this quarter; consider an AMC" | Committee | P3 | — |
| Meeting minutes | AGM recording → draft minutes | Secretary | P4 | — |

### 8.3 Model routing

| Work | Personal data? | Model | Fallback |
|---|---|---|---|
| Resident and committee features at runtime | Yes | Gemini Flash-Lite, paid tier | The second Flash-Lite model (hedged), then Flash when confidence is below 0.6 |
| Offline, non-personal work: interface translation drafts, synthetic demo data, help articles, evaluation grading, marketing drafts | No | Kimi K3 through TokenRouter, while the free model lasts | Gemini |

At expected volumes, AI costs about ₹10–40 per society per month on Gemini's paid tier **[VERIFY current Gemini rates]**.

### 8.4 Evaluation and red-teaming
- **Golden sets** in `packages/ai/evals/` (photos, screenshots, bills, questions):
  - run in CI against recorded fixtures
  - run nightly against the live model
  - held to the pass marks above
- **A prompt-injection set** (questions and photos with embedded instructions) that must always be refused.
- **A drift alert** if live accuracy on sampled, consented complaints drops by 5 points.

---

## 9. Channels and notifications

**One outbox, many channels.** Every event becomes one notification record, which is then delivered by the person's preference: in-app, push, email or WhatsApp.
- Digests: one morning summary instead of ten messages.
- Quiet hours, 10 pm to 7 am, except emergencies.
- Preferences per notification type.

| Channel | Notes | Phase |
|---|---|---|
| Push (web) | Free. Works on Android Chrome and installed web apps; on iPhone, only once the app is added to the home screen. | P1 |
| Email | Resend, once the domain exists. | P1 (needs you) |
| WhatsApp | After Meta business verification. See policy and pricing below. | P3 |
| SMS | Never for trials; a paid add-on only. | — |

**WhatsApp policy:** business support bots are allowed. General-purpose AI chatbots were banned from the WhatsApp Business API on 15 January 2026, so Ask Aangan must stay a society helpdesk.

**WhatsApp pricing:** billing is per delivered message. Since 1 October 2026:
- Service replies are free only up to 1,000 a month per business number.
- Utility messages sent inside the 24-hour window are charged.

---

## 10. Making it lucrative and profitable

### 10.1 Where we stand in the market

| Tier | Who | What they win on | Where Aangan wins |
|---|---|---|---|
| Direct | MyGate (4M+ households, 30+ cities; gate + ERP), NoBrokerHood (free, marketplace), ADDA / ApnaComplex (accounting) | Gate security, scale, brand, "free" | Committee trust (statements, maker-checker, transparency page), Telugu and Urdu, AI that drives complaints to closure, never holding money, no ads |
| Adjacent | WhatsApp groups + Excel; the society's accountant; FM companies' own tools | Everyone already uses them | Audit trail, receipts, deadlines, reports |
| Aspirational | Condo Control (AI helpdesk), FixMyStreet (report → fix loop), Loomio (decisions), CRED-style money design | The quality bar to aim at | — |

None of the Indian incumbents publishes a price list. Blog estimates, mostly from vendors who sell a competing app, range from ₹3 to ₹25 per flat a month. Get written quotes during discovery calls.

### 10.2 Pricing: keep it, with small changes
**Keep:**
- Starter ₹799 a building (up to 50 flats)
- Essential ₹15 a flat
- Complete ₹25 a flat
- All plus GST
- A 30-day trial
- Annual prepay = pay for 10 months, get 12

**Change:**
- Include a WhatsApp allowance in each plan, with usage beyond it passed through at cost.
- Keep the "Founding 10" offer (25% off for 24 months, in exchange for a case study).

### 10.3 Revenue streams, ranked by fit with our promises

| Stream | Fit | When |
|---|---|---|
| Society subscriptions | Core | Now |
| Onboarding and data migration (₹4,999, waived on annual plans) | Core | Now |
| FM partner console (many societies, 25% off at 5+) | High | After 5 pilots |
| Builder handover package (first year bundled into the handover) | High | After case studies |
| Vetted vendor bookings (tank cleaning, pest control, AMCs), with the vendor's fee shown on the transparency page | Medium | After 20 societies |
| Optional gateway payments (Razorpay Route), only where the society chooses, with the fee shown up front | Medium | After company KYC |
| Ads, data sales, resident convenience fees, lending | Never | — |

### 10.4 Unit economics and break-even

| | Starter, 40 flats | Essential, 150 flats | Complete, 400 flats |
|---|---|---|---|
| Revenue / month | ₹799 | ₹2,250 | ₹10,000 |
| WhatsApp (pricing from 1 Oct 2026) | ~₹40–80 | ~₹100–250 | ~₹250–600 |
| AI (paid tier) | ~₹10 | ~₹20–40 | ~₹40–80 |
| Infrastructure share | ~₹50 | ~₹100 | ~₹200 |
| Gross margin | ~85% | ~86% | ~93% |

**Running costs after launch, about ₹30k a month:**
- Supabase Pro: ~₹2.1k
- Hosting in Mumbai: ~₹2–4k
- Monitoring: free tiers
- CA: ₹3k
- Part-time onboarding help: ₹15k
- Miscellaneous: ~₹5k

**Break-even:** about 17 societies paying ~₹2,000 on average, excluding the founder's pay **[VERIFY all ₹ figures against current rate cards]**.

### 10.5 Go-to-market
1. **Three pilots in 30 days**, starting from your own network. Aangan sets each one up within a day.
2. **A case study after 60 days**, with before/after numbers.
3. **Channel partners:** two FM companies and one builder.
4. **The monthly report as the referral loop**, plus 2 months free for each referred society that pays.
5. **Short videos for committees** in Telugu and English: reading a maintenance bill, GST on maintenance, handling overdue dues kindly.

### 10.6 Twelve-month targets

| Month | Paying societies | Monthly recurring revenue |
|---|---|---|
| 3 | 3 pilots live, 2 paying | ~₹5k |
| 6 | 20 | ~₹40–60k |
| 12 | 60–80, including one FM partner | ~₹1.5–2 lakh |

---

## 11. Kimi K3 through TokenRouter: verdict

- **The model is real and strong.** Moonshot's Kimi K3 (API since July 2026) understands images and has a context of about 1M tokens. Moonshot's own API charges about $3 per million input tokens and $15 per million output tokens.
- **The free offer is narrower than "free for any amount of output":**
  - TokenRouter is a third-party gateway, not Moonshot.
  - Its `moonshotai/kimi-k3-free` model was promoted as a capped token grant (posts say 50M tokens), labelled for testing and evaluation.
  - Reports describe it as capacity-limited, and it could be throttled or withdrawn without notice.
  - I found no published retention, no-training or data-processing terms.
  - Posts disagree on the domain (tokenrouter.com vs tokenrouter.me), so use only the one where you created your key.
- **Verdict:** use it, but only for offline, non-personal work:
  - Telugu, Hindi and Urdu drafts of the interface text, each reviewed by a native speaker
  - synthetic demo data
  - help-centre drafts
  - evaluation grading
  - marketing drafts
  - a second opinion in code review
- **Never:**
  - send it residents' photos, names, flats, dues or questions
  - let the running product depend on it

  That way, nothing breaks when the free model disappears.
- **How:**
  1. Put `TOKENROUTER_API_KEY=` in `apps/web/.env.local` yourself (not in chat).
  2. I'll add a dev-only `scripts/kimi.mjs` (OpenAI-compatible, with the base URL and model read from the environment).
  3. I'll run a short test: latency, JSON reliability, Telugu quality judged against Gemini, and image reading on the 14 stock test photos.

---

## 12. Engineering and quality

### 12.1 Speed

| Change | Effect | Needs you? |
|---|---|---|
| Run server functions in Mumbai, next to the database: a region setting on Netlify's paid plans **[VERIFY]**, Vercel Pro (`bom1`) or Cloud Run (`asia-south1`, per ADR 0010) | Removes a US↔India round trip from every query | Yes: hosting choice and plan |
| Check the session locally (`getClaims()` with asymmetric JWT signing keys **[VERIFY]**) instead of calling `getUser()` in both `lib/supabase/proxy.ts:30` and `lib/auth.ts:22` | Removes 1–2 auth round trips per page | Enable signing keys in Supabase |
| One RPC per screen (`home_feed`, `dues_statement`, `committee_today`) | 6+ sequential queries become 1–2 | No |
| Stream secondary sections with Suspense and skeletons | The first paint doesn't wait for everything | No |

**Targets:**
- p75 time to first byte under 400 ms from Hyderabad.
- LCP under 2 s on a mid-range Android phone on 4G.
- No cold start over 2 s.

### 12.2 Reliability
- Sentry (needs a DSN).
- A free uptime monitor on `/` and `/login`.
- A nightly money check: debits equal credits, and invoices' paid totals equal their payment allocations.
- A status page.

### 12.3 Test strategy and release gates

| Layer | What | Gate |
|---|---|---|
| Unit + database (exists) | Pure logic, RLS isolation, money functions | Every push |
| Journeys (new) | 8 signed-in journeys against a seeded society: join, raise a complaint, staff close, pay + confirm + receipt, post a notice, vote, book an amenity, approve an expense | Every PR to main |
| Visual (new) | Snapshots of 12 key screens at 390 and 1440 px, light and dark | Every PR |
| Accessibility (new) | axe on every journey page; large-text mode; right-to-left for Urdu | Every PR |
| AI evaluations (new) | Golden sets with the pass marks in §8.2 | Nightly, and before any model change |
| Load (new) | A 400-flat society on dues day: 300 payments in an hour | Before the first large society |
| Chaos (new) | Gemini down, Supabase slow, email failing | Monthly |

### 12.4 The Aangan quality bar (every feature, before it ships)
- Works at 360 px and 1440 px, with one primary action per screen.
- Every string is in the message catalogue, Telugu is present, and Urdu doesn't break the layout.
- Empty, loading, error and success states are designed and written in the brand voice.
- Money amounts show their working and match the ledger.
- Accessible:
  - 4.5:1 contrast and 44 px targets
  - labels and visible focus
  - reduced motion
  - large text
- AI features have:
  - a path that works without AI
  - an allowance kind
  - an evaluation set
  - a line in the privacy notice
- Tests: unit or database tests for the logic, and a journey test for the flow.
- The matching spec is updated in the same change.
- p75 server time under 300 ms for the screen's data.

### 12.5 Security and privacy
- Gemini's paid tier before pilots.
- Rotate the keys pasted in chat.
- Rate limits on login, uploads and AI.
- A DPA template for societies, and a breach runbook.
- The list of processors in the privacy notice.
- A penetration test at about 20 societies.
- Kimi only for non-personal data.

---

## 13. The plan

> **From 21 Oct 2026 the build order lives in [the pilot-readiness PRD](../.claude/prds/aangan-pilot-readiness.prd.md)** (milestones, status, and a link to each plan). Phase 0 below is history; Phase 1–2 items were regrouped into its milestones by a council (verdict in [pilot-go-live.plan.md](../.claude/plans/pilot-go-live.plan.md#council-verdict)). This section stays as the reasoning behind the order.

### Why this order (impact × confidence ÷ effort)

| Item | I | C | E | Score |
|---|---|---|---|---|
| Demo realism | 3 | 5 | 1 | 15 |
| Money clarity (statement, overdue, one amount) | 5 | 5 | 2 | 12.5 |
| Today home | 4 | 4 | 2 | 8 |
| Payment screenshot reader | 4 | 4 | 2 | 8 |
| Speed (RPCs, local session check; region with you) | 4 | 4 | 2 | 8 |
| Fix tracker + staff links | 5 | 4 | 3 | 6.7 |
| Voice complaints | 4 | 3 | 2 | 6 |
| Push + notification outbox | 4 | 4 | 3 | 5.3 |
| AI triage | 4 | 4 | 3 | 5.3 |
| Monthly report | 4 | 4 | 3 | 5.3 |
| Telugu | 5 | 4 | 4 | 5 (strategically essential: it is the positioning) |
| Journey tests + monitoring | 3 | 5 | 3 | 5 |
| WhatsApp channel | 5 | 3 | 4 | 3.75 (blocked on Meta) |

### Phase 0: Foundations (about 2–3 build days)

**Progress (20 Oct 2026):**
- **0.1 done.** The three project skills exist and are linked from CLAUDE.md.
- **0.2 done.** The demo resident's inbox went from 100 items to 10.
- **0.3 done locally.** Four journeys run with `npm run test:journeys -w @aangan/web` and pass. They skip in CI until a separate test database exists.
- **0.4 done for the app shell.** Sidebar, bottom tabs, header and account menu use the catalogs; Telugu draft added; a language switch is in the account menu. Each screen moves to the catalogs when it is rebuilt in Phase 1.
- **0.5 partly done.** Sessions are now checked locally against the project's signing key (no Auth round trip), and the layout and page share one profile and membership read. The `home_feed` RPC moves into 1.2.
- **0.6 waiting on you** (uptime monitor account, Sentry DSN).
- **0.7 script done.** The evaluation waits for your key.

| # | Task | Done when |
|---|---|---|
| 0.1 | Create project skills `aangan-quality-bar`, `aangan-ai-feature` and `aangan-journey-test`; link this review from CLAUDE.md | Skills are in `.claude/skills/` and referenced from CLAUDE.md |
| 0.2 | Demo society realism: receipts only for the resident's own flat, believable activity, clear handling of the missing UPI ID in demos | The demo resident's inbox shows ≤10 meaningful items |
| 0.3 | First 4 signed-in journey tests in CI, against a seeded society | CI fails if seeded notices or dues don't appear |
| 0.4 | Translation layer (message catalogues, language switch, right-to-left support); English extracted | No user-facing string outside the catalogues on resident screens |
| 0.5 | Speed: `home_feed` RPC and local session check, measured before and after | Home server time halved locally; live once hosting is decided |
| 0.6 | Monitoring: uptime monitor now; Sentry when the DSN arrives | Alerts reach you |
| 0.7 | Kimi dev script and evaluation (after you add the key) | A report on latency, JSON reliability and Telugu quality |

### Phase 1: The core loops (about 8–10 build days)

**Progress (20 Oct 2026):**
- **1.1 built, waiting on migration 0017.**
  - The Dues screen is now a statement: arrears, open bills and advance add up to one "To pay" amount, which Home and Ask Aangan also use.
  - Late bills say "Overdue since …", on resident and committee screens.
  - "Pay everything" and "Pay only this bill" both work.
  - Payments now clear arrears before becoming advance.
  - Receipts list arrears and can be shared as a picture.
  - Dues, bill, pay and receipt screens use the message catalogs (Telugu draft).
  - Before merging, apply 0017 to staging and production (improvement-ideas A8).

| # | Task | Done when |
|---|---|---|
| 1.1 | Dues statement: arrears, invoices, payments, advance; overdue states; one consistent "To pay" amount; receipts as shareable images | The balance always equals the sum of the visible lines |
| 1.2 | Resident Today feed (replaces Home's card stack) | Everything that needs the resident is on the first screen |
| 1.3 | Committee Today queue | The president clears the week from one screen |
| 1.4 | Notification outbox: grouping, digests, quiet hours, preferences; web push | The badge counts only unread items that need action |
| 1.5 | Fix tracker + staff job links (signed, no login): "On my way" and "Done" with a photo; the resident confirms and rates | Staff can close a complaint end to end from a link shared on WhatsApp |
| 1.6 | AI triage: severity, safety flag, suggested assignee and first reply; AI confirmation of duplicates | The committee accepts ≥70% of suggestions in testing |
| 1.7 | Voice complaints in 4 languages | A Telugu voice note becomes a correct English complaint |
| 1.8 | Payment screenshot reader: prefills the UTR and checks the payee | ≥98% exact UTR on a 50-screenshot evaluation |
| 1.9 | Telugu on every resident screen (Kimi/Gemini drafts, then native review) | A native reviewer signs off |
| 1.10 | Notices: drafts in 4 languages, and read receipts | — |

### Phase 2: Brand and growth (about 4–6 build days; can overlap Phase 1)

| # | Task | Done when |
|---|---|---|
| 2.1 | Brand refresh: illustration set, success moments, a landing page with real screens and a Telugu toggle, the demo video script | — |
| 2.2 | Monthly "Aangan Clear" report (PDF and image, 4 languages) | Its numbers match the ledger exactly |
| 2.3 | Sales kit: deck, one-page proposal in English and Telugu, lobby poster v2, case-study template | — |
| 2.4 | Treasurer: billing-run wizard, invoice search, receivables ageing, reminder ladder, Tally export | A treasurer completes a month's billing in under 10 minutes |
| 2.5 | Hindi and Urdu (right-to-left) | A native reviewer signs off |
| 2.6 | Ask Aangan over the society's documents, with citations | ≥95% on a 50-question evaluation |

### Phase 3: Channels and money operations (after your setup)
- WhatsApp:
  - Ask Aangan
  - photo and voice complaints
  - reminders
  - poll voting
  - templates in 4 languages
- Razorpay Route as an option.
- An auditor login.
- An Android app (Capacitor or TWA) with push.

### Phase 4: Expansion (on pilot evidence)
- An FM partner console.
- A vendor and AMC register with disclosed fees.
- The recurring-problem finder.
- AGM tools, including minutes from recordings.
- A gate partnership or module.

### Patterns to mirror

| Category | Source | Pattern |
|---|---|---|
| AI feature | `packages/ai/src/helpdesk.ts:18`, `:36`, `:51` | A prompt, a strict parser, and a hedged runner that returns `null` on failure |
| AI call path | `apps/web/app/(app)/home/ask-actions.ts:14` | Server action: auth → validate → mock → `takeAiQuota` → model → typed result |
| Allowance | `packages/db/migrations/0016_ai_usage.sql:26` | A security-definer RPC with `search_path = ''` and an advisory lock |
| Errors shown to people | `apps/web/app/(app)/polls/actions.ts:45` | Database error codes mapped to plain sentences |
| Notifications | `packages/db/migrations/0005_payments_receipts.sql:104` | `app.notify_profile(...)` called from inside the money function |
| Database tests | `packages/db/tests/ai-usage.test.ts:16` | PGlite, `as(db, user, …)`, RLS proven by failing writes |
| Facts for AI | `apps/web/lib/society-facts.ts:17` | Read with the person's own RLS client |

### Validation
```bash
npx turbo run lint typecheck test build
```
The journey tests join this command once they're added (Phase 0.3).

### Complexity
- **Phase 0:** medium.
- **Phase 1:** high.
- **Phase 2:** medium.
- **Phase 3:** high, and dependent on Meta and company KYC.
- Pushes stay batched: one production deploy per phase where possible.

---

## 14. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| A money screen disagrees with the ledger | Medium | Severe | Statement view, nightly money check, journey tests |
| Polishing without customers | High | High | Book pilots now; cap Phase 1 at about two weeks |
| An AI answer contradicts the statement | Low | High | Answers link to the source line; evaluation sets |
| WhatsApp cost or policy changes again | Medium | Medium | A per-plan allowance; push and email as equal channels |
| The free Kimi model disappears or logs data | High | Low (dev-only use) | Non-personal use only; Gemini as fallback |
| Netlify credits block releases | High | Medium | Decide hosting in Phase 0 |
| Solo-founder bandwidth | High | High | Parallel build sessions; part-time help at ~5 paying societies |
| Translation quality | Medium | Medium | Native reviewers sign off; never ship raw machine translation |

---

## 15. What I need from you

| # | Decision or input | Why |
|---|---|---|
| 1 | Approve this plan, or change the order | Nothing gets built until you do |
| 2 | Hosting: upgrade Netlify (and set a Mumbai region if offered), or move to Vercel Pro or Cloud Run in Mumbai | Speed, and Netlify's deploy credits |
| 3 | Turn on Gemini billing | Privacy (no training on residents' data) and capacity |
| 4 | Domain + Resend; a Sentry DSN | Email and error monitoring |
| 5 | Add `TOKENROUTER_API_KEY` to `apps/web/.env.local` | The Kimi evaluation |
| 6 | A Telugu reviewer (Hindi and Urdu later) | Translation sign-off |
| 7 | Three pilot societies, and where discovery calls stand | The real test of this plan |
| 8 | Rotate the keys pasted in chat | Security |
| 9 | Meta business verification (for Phase 3) | WhatsApp |

---

## 16. ECC skills
- **Used for this review:**
  - `plan`
  - `council` (inline)
  - `product-lens` (diagnostic, founder review, journey audit, impact scoring)
  - `competitive-platform-analysis`
  - `cost-aware-llm-pipeline`
  - `ui-ux-pro-max` (design-system search)
- **To use in each phase:**
  - Phase 0: `tdd-workflow`, `e2e-testing`, `i18n-sync`, `react-performance`.
  - Phase 1: `frontend-design-direction`, `motion-patterns`, `accessibility`, `eval-harness`, `ai-regression-testing`, `prompt-optimizer`, `security-review`.
  - Phase 2: `brand-voice`, `design-system`, `seo`, `marketing-campaign`, `investor-materials`.
  - Every phase: `browser-qa`, `code-review`, `verification-loop`.
- **Project skills to create in Phase 0:**
  - `aangan-quality-bar`: the §12.4 checklist, run before any feature is called done.
  - `aangan-ai-feature`: how to add AI safely (prompt, parser and runner; an allowance kind; an evaluation set; a privacy-notice line).
  - `aangan-journey-test`: how to write a signed-in journey test against the seeded society.

---

## 17. Sources

**Kimi K3**
- [Kimi K3 is live: pricing and benchmarks (Trilogy AI)](https://trilogyai.substack.com/p/kimi-k3-is-live-pricing-benchmarks)
- [Kimi API pricing in 2026 (CloudZero)](https://www.cloudzero.com/blog/kimi-api-pricing/)
- [Kimi K3 guide (Codersera)](https://codersera.com/blog/kimi-k3-complete-guide-2026/)

**TokenRouter's free model**
- [Promotion post (X)](https://x.com/Alan_Earn/status/2083074222713418110)
- [Setup post (X)](https://x.com/0x0SojalSec/status/2083175673552855211)
- [Threads post](https://www.threads.com/@_anilzzz/post/DbccAKrEzeQ/kimi-k-is-free-on-token-router-right-now-moonshotai-kimi-k-free-per-m-tokens/)
- ["Read this before signing up" (Medium)](https://medium.com/ai-tomorrow/a-third-party-site-is-giving-away-free-kimi-k3-access-read-this-before-signing-up-92850dcb19c3)
- [Is Kimi K3 free? (FreeLLM)](https://freellm.net/blog/is-kimi-k3-free-api-pricing-openrouter-alternatives)

**WhatsApp pricing**
- [Meta: pricing on the WhatsApp Business Platform](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)
- [AiSensy: October 2026 pricing update](https://m.aisensy.com/blog/whatsapp-pricing-update-october-2026/)

**WhatsApp AI policy**
- [respond.io: the general-purpose chatbot ban](https://respond.io/blog/whatsapp-general-purpose-chatbots-ban)
- [9to5Mac: WhatsApp bans AI chatbots from its Business API](https://9to5mac.com/2025/10/20/whatsapp-bans-ai-chatbots-from-using-its-business-api/)
- [Business Standard: the ban takes effect January 2026](https://www.business-standard.com/technology/tech-news/meta-bans-ai-chatbots-from-whatsapp-business-api-chatgpt-to-shut-down-jan-2026-125102200335_1.html)

**Competitors**
- [MyGate's comparison with NoBrokerHood](https://mygate.com/nobrokerhood-vs-mygate/society-management/)
- [MyGate on Similarweb (household reach)](https://www.similarweb.com/app/apple/1101762651)
- [MyGate reviews (Capterra)](https://www.capterra.com/p/212555/MyGate/reviews/)
- [MyGate alternatives (Codingclave; a vendor blog, so treat prices with caution)](https://codingclave.com/blog/mygate-alternatives-india-2026)
