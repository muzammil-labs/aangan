# Aangan: next steps, from "built" to "first society paying"

*Master plan, v1 (22 Oct 2026). Owner: the founder. Builders: any Claude session (the engineering lanes are written so
a Sonnet session can pick one up cold). The build order and milestone status still live in
`.claude/prds/aangan-pilot-readiness.prd.md`, and the conventions for code still live in
`.claude/plans/remaining-work.plan.md`. This file answers a different question: **what happens next, in what order,
by whom, and how we know each step worked.***

---

## 0. The one-paragraph version

The software for a first pilot is built and its database is live (migrations 0001–0035 on staging and production).
What stands between Aangan and a paying society is, in order: **a signed committee**, about **two hours of setup
that only the founder can do** (keys, plans, accounts), **one production deploy**, **a one-hour setup day** with the
committee, a **QR-join day**, the **first due date**, and a **day-30 conversation**. Engineering's job until then is
to verify what's built (journeys on staging, live AI checks), fix what that turns up, and stay out of the critical
path. Everything else (committee screens in Telugu, WhatsApp, Hindi and Urdu, Android) waits for pilot evidence.

---

## 1. Where things stand (facts, 22 Oct 2026)

| Area | State | Evidence |
|---|---|---|
| Code for milestones 1–7 | Built, tested, merged (PR #8, #9) or in PR #10 | `npx turbo run lint typecheck test build` 14/14 green |
| Database | 0001–0035 on staging and production | Migrate workflow runs 27 (staging) and 29 (production), after backup run 10 |
| Live site | Last deployed by the founder; automatic production deploys are off to save Netlify credits | Founder confirmed "all seems good" on 22 Oct |
| Telugu | Every resident screen and the main notifications in Telugu, **all draft** | `npm run i18n:status`: 0 of ~1,090 strings reviewed |
| AI | Photo, voice, payment screenshot, triage, notice drafts, Ask Aangan: built with fallbacks, quotas and parsers | Live checks on real data not yet run |
| Signed-in journeys | 11 journeys written; **not run since the cloud sessions have no staging keys** | `apps/web/e2e/journeys/`, nightly workflow `journeys.yml` waits on secrets |
| Dark features (built, off until a key) | Web push, error monitoring, email delivery job, money check, journeys in CI | Switch map in §4 |

**What "built" does not mean yet:** nobody outside the team has used it, no real money has moved through it, no
native speaker has read the Telugu, and the AI has not seen a real resident's screenshot or voice note.

---

## 2. The critical path

Day **S** = the day a committee says yes. Everything is relative to it, because no date before it is in our control.

```
S-?  ──► Discovery calls (founder) ─────────────────────────► S: committee signs
                     │ in parallel, any time before S
                     ├─► Owner setup, ~2 h (§3)  ─► Deploy main (1 production deploy)
                     └─► Engineering: verify (§5 E0) ─► fix what it finds
S+0 … S+2  ► Collect the committee's data (flats sheet, balances, UPI ID, baseline, a Telugu reader)
S+3        ► Setup day, ~1 h with the treasurer (§6.1): import, balances signed off by a second person, ₹1 tests
S+4 … S+6  ► QR-join days (§6.2): poster in every lobby, WhatsApp post, approvals twice a day
S+7        ► First invoices issued once ~half the flats have joined
due day    ► First collection: sit with the treasurer for confirmations (§6.3)
S+14       ► Checkpoint (§7.1): keep / fix / stop, using the pilot review page
S+25       ► Conversion conversation with the numbers (§7.2)
S+30       ► Pilot review: decide the next 30 days (§7.3)
```

**Realistic pace:** a society can be live about a week after it signs. The slowest step is almost always the
committee's data (balances especially), not anything we control. Engineering must never be the reason a date slips.

---

## 3. Owner setup: the two hours only the founder can do

Do them in this order; each row says what it unlocks and how to know it worked. Times are estimates.

| # | Step | Unlocks | Done when | Time |
|---|---|---|---|---|
| O1 | **Hosting decision.** Netlify credits are the release bottleneck. Either upgrade the plan or keep batching deploys (one per week at most). Confirm the plan allows commercial use **[VERIFY Netlify terms]** | Any deploy at all | A deploy of `main` succeeds and the credit balance covers ~8 more this month | 10 min |
| O2 | **Supabase off the free plan** | No idle pause (an outage), point-in-time backups | Dashboard shows the paid plan; no pause notice | 5 min |
| O3 | **Gemini billing on** (or `AI_ENABLED=false` on the site until it is) | Residents' photos, voice and screenshots never go to the free tier; capacity beyond ~20 calls a day | AI Studio shows billing; one photo complaint reads correctly on the live site | 10 min |
| O4 | **Domain + Resend** (`docs/runbooks/domain-setup.md`), `RESEND_API_KEY`, `EMAIL_FROM` | Login codes at QR-join volume (the built-in sender allows ~2 an hour), all email notifications | 20 login codes in an hour all arrive | 30 min |
| O5 | **Publish the Google consent screen** | Google sign-in for anyone, not just test users | A non-test Google account signs in | 10 min |
| O6 | **`JOBS_SECRET`** (32+ random chars) on the site and as a repo secret, plus repo secret `APP_URL` | Hourly email/push delivery, the nightly money check | The "Deliver notifications" and "Money check" workflows run green | 5 min |
| O7 | **VAPID keys:** `node scripts/vapid-keys.mjs` → site env | Web push, the account switch, the test button | "Send a test" on an Android phone shows a notification | 5 min |
| O8 | **`SENTRY_DSN`** (free Sentry project) | Error reports from the field | A deliberate error on a preview shows up in Sentry | 10 min |
| O9 | **Rotate the keys pasted in chat**; set `SALES_WHATSAPP` / `SALES_EMAIL` | Security hygiene; the landing page's trial button | Old keys revoked; the button opens WhatsApp | 15 min |
| O10 | **Staging keys for verification:** cloud environment variables (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, staging `SUPABASE_SERVICE_ROLE_KEY`, `PLATFORM_ADMIN_EMAILS`, `MOCK_AI=true`) **and** the four `STAGING_*` repo secrets; run `node scripts/seed-demo.mjs` against staging once | E0 (journeys) can run, nightly journeys start | The "Journeys on staging" workflow runs and reports results | 20 min |

**Order matters:** O1 before any deploy; O4 and O5 before QR-join day; O3 before the first real resident uses AI.
O6–O8 can follow within the first week. O10 is what lets engineering prove the product before a resident does.

---

## 4. Switch map: every key, what it turns on, where it lives

| Variable | Where | Turns on | Without it |
|---|---|---|---|
| `GEMINI_API_KEY` (+ billing) | Site | All AI features | Keyword rules and manual entry everywhere |
| `AI_ENABLED=false` | Site | Kill switch for all AI | — |
| `RESEND_API_KEY`, `EMAIL_FROM` | Site | Email (login codes via Supabase SMTP settings, and notifications) | Notifications stay in the inbox; login limited to ~2 emails/hour |
| `JOBS_SECRET` | Site + repo secret | `/api/jobs/notify` (hourly), `/api/jobs/money-check` (nightly) | Both answer 503; workflows skip |
| `APP_URL` | Site + repo secret | Correct links in emails; the jobs' target | Links point at localhost |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Site | Web push and the account switch | Switch hidden; nothing pushed |
| `SENTRY_DSN`, `SENTRY_ENVIRONMENT` | Site | Error reports (scrubbed) | Nothing leaves the server |
| `PLATFORM_ADMIN_EMAILS` | Site | `/admin`, the pilot review page, money-check emails | No admin access |
| `SALES_WHATSAPP` / `SALES_EMAIL` | Site | Landing page trial button | Button falls back to log in |
| `BACKUP_DATABASE_URL`, `BACKUP_PASSPHRASE` | Repo secrets | Nightly backup, production migrations | — (already set) |
| `STAGING_DATABASE_URL` | Repo secret | Staging migrations | — (already set) |
| `STAGING_SUPABASE_*`, `STAGING_PLATFORM_ADMIN_EMAILS` | Repo secrets | Nightly journeys | Workflow skips |
| `MOCK_AI=true` | Tests/CI only | Canned AI answers | — (never on the live site) |

---

## 5. Engineering lanes until the first society is live

Rule for this period: **verification before features.** No new feature starts until E0 has run once.

### E0. Prove what's built (needs O10) — *blocking for go-live*
1. Run every journey against staging (`npm run test:journeys -w @aangan/web`). Fix the code when a journey finds a
   real bug; fix the test when it asserted wrong text. Done when all 11 pass twice in a row.
2. Walk the go-live matrix (§5.1) on the **live** site after the deploy, by hand, on a real Android phone and a
   laptop. Record results in the PRD.
3. One end-to-end money rehearsal on staging: issue invoices, pay ₹1 by UPI, submit the UTR, confirm as treasurer
   (a different person), receipt appears, monthly report says "Checked", money check returns 0 problems.

### E1. Live AI checks (needs O3 and the founder's real samples) — *not blocking; AI has fallbacks*
- Payment screenshots: the ~20 the founder provides, then 50; pass mark ≥98% exact UTR (board review §8.2).
- Telugu voice notes: the ~10 the founder collects; pass mark: category right on ≥8, English title usable on ≥8.
- Photos: re-run the 14-photo set on the paid tier; pass mark unchanged.
- Record scores and failure kinds only (never the samples) in the feature plans.

### E2. Telugu sign-off pipeline (needs a reviewer) — *not blocking; drafts ship, labelled as such*
- Export the sheet (`npm run i18n:export`), send it, import with the reviewer's name. Fix placeholder rejections.
- Order the review by what residents see first: `nav`, `today`, `dues`, `pay`, `receipt`, `complaints`, `inboxMsg`.
- Done when the reviewed share of those groups is 100%; the rest can follow.

### E3. Fix-forward budget
- Keep about half of each week free for what E0, setup day and the first week turn up. Ship fixes in one batched
  deploy a week (credits), except severity-1 bugs (money wrong, can't log in, data shown to the wrong person), which
  deploy the same day.

### 5.1 Go-live verification matrix (live site, after the deploy)

| # | As | Do | Pass when |
|---|---|---|---|
| V1 | Anyone | Open `/`, `/login` on a phone | Loads under 3 s on 4G; no console errors |
| V2 | New resident | Email-code login (via Resend) | Code arrives within a minute |
| V3 | New resident | Google login (non-test account) | Signs in |
| V4 | New resident | Scan lobby QR → choose flat → request | Request shows in Committee → Members |
| V5 | President | Approve the request | Resident sees Today with their flat |
| V6 | Resident | Raise a complaint with a photo | Category suggested; complaint appears for the committee |
| V7 | Resident | "Speak instead", a Telugu sentence | Transcript shown; English title filled |
| V8 | President | Assign, send job link on WhatsApp | Staff phone opens `/j/…` without login; "On my way" reaches the resident's inbox |
| V9 | Resident | Pay ₹1 by UPI, add the UTR (or screenshot) | Submission waits for the treasurer |
| V10 | Treasurer (not the importer) | Confirm the payment | Receipt appears; inbox item in the resident's language |
| V11 | Resident | Switch language to Telugu | Every screen in Telugu; dues reminder in Telugu |
| V12 | Resident | Account → turn on notifications → Send a test | Notification arrives on Android |
| V13 | President | Reports → this month → share picture | Picture in English and Telugu; "Checked" shown |
| V14 | Platform admin | `/admin/review/<society>` | Counts match what was done above |
| V15 | Anyone | Workflows: notify, money check, backup | All green the next morning |

---

## 6. Pilot operations playbook

### 6.1 Setup day (S+3, about an hour, with the treasurer)
Follow `docs/runbooks/first-signup.md` "Setting the society up". Non-negotiables:
- Opening balances checked flat by flat and **signed off by someone other than the importer** (the database refuses
  otherwise). A wrong arrears figure in a resident's first statement costs more trust than any feature earns.
- The baseline recorded (Committee → Get your society ready). Without it, day 30 can't show improvement.
- ₹1 from GPay, PhonePe and Paytm to the society's UPI ID before residents join.

### 6.2 QR-join days (S+4 … S+6)
- Posters in every lift lobby; one WhatsApp post from the president (template in the sales kit).
- Approvals twice a day; the founder watches `/admin/review` for joined flats.
- Target: 60% of flats joined by S+7 (PRD metric). Below 40% by S+7 → call the president the same day.

### 6.3 First due date
- Founder present (in person or on a call) for the treasurer's first confirmations.
- Watch for: UTR typos (the screenshot reader helps), payments to a personal UPI ID (the payee warning), residents who
  paid outside Aangan (the treasurer records them as offline payments; a second person approves).

### 6.4 Weekly rhythm during the pilot
- Monday: read the pilot review page; one message to the president with three numbers.
- Wednesday: batch deploy of the week's fixes (if any).
- Friday: write down every question residents and the committee asked → FAQ and next week's fixes.

---

## 7. Decision gates

### 7.1 Day 14 checkpoint
| Signal (pilot review page) | Keep going | Fix first | Stop and rethink |
|---|---|---|---|
| Flats joined | ≥ 60% | 40–60% | < 40% after a nudge |
| Complaints raised through Aangan | ≥ 1 per 10 flats | some | none |
| Payments through Aangan (share of collected) | ≥ 30% | 10–30% | < 10% |
| Committee using the Today queue | weekly | occasionally | not at all |

### 7.2 Day 25 conversion conversation
Bring: collections vs baseline (paid by due date), median days to fix vs baseline, complaints closed with a photo,
the monthly report picture. Offer: Starter or Essential, Founding-10 terms (25% off for 24 months for a case study)
**[confirm terms before the first pitch]**.

### 7.3 Day 30 review
Decide one of: **convert and replicate** (start pilots 2 and 3, case study draft), **extend 30 days with named
fixes**, or **stop** (write down why; the next pilot changes the pitch, not just the code).

---

## 8. After the first society: the build queue, ranked

Ranked by impact × confidence ÷ effort, and each only if the pilot shows the need. Sizes: S < 1 day, M 1–3 days,
L > 3 days.

| # | Item | Size | Why / trigger | Done when |
|---|---|---|---|---|
| B1 | Treasurer month-end: billing-run wizard, receivables ageing, reminder ladder, Tally/CSV export | L | Treasurer spends > 10 min on month-end, or asks for Tally | A month's billing in < 10 minutes; export opens in Tally |
| B2 | Committee screens in Telugu | M | A committee member asks, or a Telugu-first committee signs | Committee pages pass the same guard test as resident pages |
| B3 | Ask Aangan over the society's documents, with citations | M | Residents ask questions the notices don't answer | ≥95% on a 50-question set; every answer cites its source |
| B4 | Notices in 4 languages + read counts on the committee side | S–M | Notice read rate < 50% | Committee sees how many flats haven't read an important notice |
| B5 | Mumbai hosting and a before/after speed measurement | M | Pages feel slow on 4G, or credits keep blocking | p75 page time measured and halved, or a documented "no gain" |
| B6 | Load test: 400-flat society, 300 payments in an hour | S | Before the first society over 200 flats | No errors; p95 confirmation under 2 s |
| B7 | Nightly AI evaluation job (golden sets, pass marks) | M | Before any model change, or when AI suggestions are ignored | A failing eval fails a workflow |
| B8 | Android app (TWA) with push | M | Push works on the web and residents ask for "an app" | Play Store listing; push from the same outbox |
| B9 | Hindi and Urdu | M each | A Hindi- or Urdu-first society signs | Reviewed by native speakers; Urdu right-to-left verified |
| B10 | WhatsApp channel | L | Meta verification done; per-message cost budgeted | Reminders and complaint updates on WhatsApp, inside a per-plan allowance |

---

## 9. Risks, owners and triggers

| Risk | Owner | Trigger to act | Response |
|---|---|---|---|
| No committee signs within 3 weeks | Founder | 10 discovery calls, 0 yes | Change the offer (free setup + Founding 10), target an FM company instead |
| Wrong opening balances | Treasurer + founder | Any resident disputes their first statement | Adjustment entry (logged), apology in the group, re-check every flat |
| QR-join day overwhelms login | Founder | Login codes delayed > 2 min | O4 must be done; fallback: Google sign-in only for the day |
| Deploy credits run out mid-pilot | Founder | < 2 deploys left | Upgrade (O1) or freeze to severity-1 fixes only |
| AI misreads a screenshot | Engineering | A treasurer reports a wrong prefill | The treasurer still checks the bank; add the case to the eval set |
| A Telugu string reads badly | Reviewer | Any resident comment | Fix in the catalog; reviewer re-checks that group |
| Money check fails at night | Engineering | Workflow red + email | Severity-1: stop confirmations, find the row, fix by a logged adjustment |
| Founder bandwidth | Founder | Setup or support takes > 2 h/day | Pause new pilots; hire part-time onboarding help at ~5 paying societies |

---

## 10. Definition of "pilot-ready" (all must be true)

- [ ] O1–O5 done; O6–O8 within the first week.
- [ ] E0 complete: journeys green twice on staging; the go-live matrix V1–V15 passed on the live site.
- [ ] Production has every migration the deployed code needs (today: 0035).
- [ ] Backup and restore test green within the last 24 hours.
- [ ] Privacy notice and terms reviewed (lawyer) **[owner]**.
- [ ] The committee's data in hand: flats sheet, balances, UPI ID, baseline, committee emails.
- [ ] Telugu either reviewed for the core groups, or the committee told it is a draft and who to tell when it reads badly.
