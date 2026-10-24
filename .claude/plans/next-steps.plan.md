# Aangan: next steps, from "built" to "first society paying"

*Master plan, **v5** (22 Oct 2026). Owner: the founder. Builders: any Claude session (each engineering item is written
so a Sonnet session can pick it up cold, with files and a "done when"). The build order and milestone status live in
`.claude/prds/aangan-pilot-readiness.prd.md`; code conventions live in `.claude/plans/remaining-work.plan.md`. This file
answers: **what happens next, in what order, by whom, and how we know each step worked.** What changed in each version is at the end
(§13).*

---

## 0. The one-paragraph version

The software for a first pilot is built and the database is live (migrations 0001–0035 on staging and production;
0036 (export audit), 0037 (balance corrections), 0038 (society erasure) and 0039 (review fixes) go to staging, then
production before that code is deployed).
**The only thing on the critical path now is a committee saying yes**, so the founder spends most of the week selling
(§2), not setting up or testing. Setup is split into what to do now (a few minutes), what to do the day a committee
says yes (about two hours, ending in **one** deploy), and what to do on setup day. Engineering's job is to make sure
the first demo and the first ₹1 can't embarrass us (a short verification pass), to close the three gaps that lose
sales or trust (a whole-society export, the privacy page, help for residents on join day), and then to stay out of the
way. Everything else waits for pilot evidence, each item with a named trigger.

---

## 1. Where things stand (facts, 22 Oct 2026)

| Area | State | Evidence |
|---|---|---|
| Code for milestones 1–7 | Built and tested; PR #10 (hardening) merging | `npx turbo run lint typecheck test build` 14/14 green; CI green |
| Database | 0001–0035 on staging and production; **0036–0039 on staging** (0036–0039 to production before deploying) | Migrate runs 27, 30 and 32 (staging), 29 (production), after backup run 10 |
| Live site | Deployed by hand by the founder; automatic production deploys off. The PRD notes Netlify credits run out until about 19 Nov | PRD open question 2 |
| Telugu | Every resident screen and most notifications in Telugu, **all draft** | `npm run i18n:status`: 0 of 1,094 reviewed |
| AI | Photo, voice, screenshot, triage, notice drafts, Ask Aangan: built with fallbacks, quotas, parsers | No live check on real data yet |
| Journeys | 13 written; **none run** (no staging keys in cloud sessions) | `apps/web/e2e/journeys/`; nightly `journeys.yml` waits on secrets |
| Not covered by any journey | Amenity *booking* (the journey reads the clubhouse but books nothing), the whole-society export | Board review §12.3 listed five; three now have journeys |
| Dark until a key | Web push, error monitoring, hourly email job, nightly money check, nightly journeys | §5 switch map |
| Sales assets | Demo walkthrough, committee deck, discovery script, pipeline stages, change-course signals | `docs/sales/`, `docs/specs/operations.md` §1 |

**"Built" does not yet mean:** used by anyone outside the team, moved real money, read by a Telugu speaker, or seen a
real resident's screenshot or voice note.

---

## 2. How the founder's week splits (until a committee signs)

| Share | Work | Output each week |
|---|---|---|
| **~75%** | **Selling** (§3) | 8–10 committee conversations, 2–3 live demos, every one in the pipeline sheet |
| ~15% | "Now" setup (§4.1) and reviewing what engineering verified | Keys rotated, staging keys in place, verification results read |
| ~10% | Collecting real samples for the AI checks | Screenshots and voice notes, anonymised, in a private folder |

**Weekly sales review (Fridays, 15 minutes):** calls done, demos done, yeses, and the top objection of the week. If 10+
calls pass with no yes, change the offer or segment (§3.6) before building anything (one threshold, used everywhere).

### 2a. The next two weeks, by date
| When | Founder | Engineering (a Claude session) |
|---|---|---|
| **Thu 22 – Fri 23 Oct** | N1 rotate keys; N2 staging keys; list 25 societies to call (family, friends, neighbours first) | Merge PR #10; E3 whole-society export; E4 privacy page draft |
| **Sat 24 – Sun 25 Oct** | First 5 discovery calls (weekends reach committee members); N5 start collecting samples | E0.1 journeys on staging (once N2 lands) |
| **Mon 26 – Wed 28 Oct** | 5 more calls; 2 demos with the demo society; review the pilot agreement and proposal drafts; N3 hosting decision | E0.2 money rehearsal; E0.3 five new journeys; E5 join card |
| **Thu 29 – Fri 30 Oct** | Friday sales review (§2): calls, demos, yeses, top objection; N4 start Meta verification | Fix what E0 found; one batched deploy if N3 allows |
| **Sat 31 Oct – Wed 4 Nov** | Push for the first verbal yes; on a yes: the Y wave (§4.2) and the data request (§8.1) | E1 live AI checks if N5 samples are in; on a yes: stand by for setup day |
| **Thu 5 Nov →** | Setup day ≈ S+3 after the yes; join days follow (§8) | Fix-forward (E6) |

If there is no yes by Fri 6 Nov (about 15 conversations by then), apply §3.6 before anything else.

---

## 3. Sales lane (the critical path)

### 3.0 Who buys, who uses, and each one's first win
| Person | Role in the decision | What they fear | First win (week 1) |
|---|---|---|---|
| Committee (meeting or AGM) | **Pays**; software spend often needs a meeting | Wasted money, a resident backlash, an app that dies | The monthly report picture they can show residents |
| President | **Champion**; brings it to the committee | Looking foolish if residents don't join | Join requests arriving the day the poster goes up |
| Treasurer | **Daily user and real veto**; owns collections | More work; mistakes in the books; losing control | The first ₹1 receipt on setup day; 10 confirmations without chasing anyone |
| Residents | **Adoption** (the 60% metric) | Another app, another login, being chased | Pay in under a minute with a receipt; see who's fixing their complaint |
| Staff | **Close the loop** | Being blamed | A job link with no app or login; "Done" with a photo |

**Time to first value:** the treasurer sees a real receipt for a real ₹1 on setup day, within the hour. Plan every
setup day around that moment.

### 3.1 Who to call first (ideal first pilot)
- **20–150 flats**: big enough to matter, small enough to set up in an hour.
- **No society app today, or one nobody uses.** A second app beside a working MyGate or NoBrokerHood is the most
  likely way to fail. Ask in every call: *"What do you use today, and who pays for it?"*
- **A treasurer who handles collections** and is willing to try (sell the treasurer, not only the president).
- **Two committee members with smartphones**: confirming money and approving cash payments need a second person.
- Areas from the discovery plan: Tolichowki, Mehdipatnam, Masab Tank, Kukatpally, Ameerpet, Himayatnagar, Manikonda.
  Start with family, friends and neighbours.

### 3.2 The pitch: lead with money, not the helpdesk
"Why switch from a free app?" has one answer: **your society's money, visible and checked, without anyone holding
it.** UPI goes straight to the society's account; every flat gets a receipt; nobody can quietly edit the books (a second
person confirms cash and spending); a one-page monthly report the WhatsApp group can read. Complaints that get fixed
come second. AI and Telugu are how it feels easy, not the reason to switch. Show the **monthly report picture** in
every demo.

### 3.3 Objections to have answered before the first call
| They say | Answer | Status |
|---|---|---|
| "We use MyGate / NoBrokerHood (free)." | Keep it for the gate; Aangan is the money and complaints side. If nobody uses yours, Aangan replaces it. | Ready (`docs/sales/demo-walkthrough.md`) |
| "Older residents won't use it." | Lobby QR, pay in the UPI app they already use, Telugu on every screen; a helper at the lobby on join day | Ready (help desk: §8.3, join cards: E5) |
| "What if you disappear?" | One click exports everything the society owns (flats, members, dues, payments, receipts, complaints, expenses) as spreadsheets | **Built** (E3); photos and documents sent as files on request |
| "Is our data safe?" | Walled off per society (tested on every change), backed up nightly, listed processors, a grievance contact | **Drafted** (E4); lawyer review left |
| "Our treasurer uses Excel / Tally." | Dues and complaints export to CSV today; Tally format is the first post-pilot item | Partly ready |
| "Residents pay cash." | The treasurer records it; a second person approves; the resident still gets a receipt | Ready |

### 3.4 Assets
**Exist:** demo walkthrough (`docs/sales/demo-walkthrough.md`), committee deck (`docs/sales/committee-pitch.html`),
discovery script and pipeline (`docs/specs/operations.md` §1.1–1.3), demo society (`docs/runbooks/demo-society.md`).
**Drafted 22 Oct (founder to review; Telugu versions go through the reviewer):**
- `docs/sales/pilot-agreement.md`: one page both sides sign: what each commits to, data ownership, export and exit.
- `docs/sales/one-page-proposal.md`: for the president to table at a committee meeting.
- `docs/sales/whatsapp-messages.md`: the president's join post, reminders, and the day-14 check-in.
- `docs/sales/call-script-and-outreach.md` (22 Oct): first-contact messages for five channels, the sales-call script,
  objections with truthful answers, follow-ups, and what to say and not say today (no customers yet, Telugu is a draft).
- `docs/runbooks/treasurer-guide.md`: confirm a UPI payment, record cash, approve, correct a balance; one page.
- `docs/runbooks/join-day.md`: the lobby help desk, the join card text, the block champion's brief.

### 3.5 Offer
30-day free trial; Founding-10 terms (25% off for 24 months in exchange for a case study) **[founder to confirm before
the first pitch]**. Because software spend often needs a committee meeting or the AGM, offer **"start free now, pay
from the next quarter once your committee approves"** (already in `docs/specs/operations.md` §1.3). Ask for the
commitment at **day 14**, while things go well, not only at day 25.

### 3.5a Discovery answers are the baseline
Ask the discovery questions with numbers ("what share paid by the due date last month?", "how many hours a month does
the treasurer spend chasing?", "how long did the last lift complaint take?") and write them in the pipeline sheet. On
setup day they become the recorded baseline (Committee → Get your society ready), and on day 30 they are the "before"
of the case study.

### 3.6 When to change course (from `docs/specs/operations.md` §1.4, applied now)
- 10+ conversations, no yes → change the offer (free setup, Founding-10) or the segment (an FM company that runs
  several societies).
- Most objections are about the gate → revisit "alongside MyGate".
- Most balk at ₹15/flat → lead with the ₹799 whole-building price (Starter, up to 50 flats).

---

## 4. Owner setup, in three waves

### 4.1 Now (any day; ~45 min)
| # | Step | Why now | Done when |
|---|---|---|---|
| N1 | **Rotate every key pasted in chat** (Supabase, Gemini, Google OAuth) | Security; independent of everything else | Old keys revoked; new ones in the site env |
| N2 | **Staging keys for verification:** cloud environment variables (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, staging `SUPABASE_SERVICE_ROLE_KEY`, `PLATFORM_ADMIN_EMAILS`, `MOCK_AI=true`) and the four `STAGING_*` repo secrets; run `node scripts/seed-demo.mjs` against staging once | Lets engineering prove the product before a committee sees it (E0) | "Journeys on staging" workflow reports results |
| N3 | **Decide hosting** (PRD open question 2): upgrade Netlify (or another host that allows commercial use **[VERIFY terms]**), or accept that nothing deploys before ~19 Nov | The first pilot needs at least one deploy, and fixes during it | Decision written in the PRD |
| N4 | **Start Meta business verification** (it takes weeks; WhatsApp is the most likely post-pilot ask) | Long lead time, zero cost to start | Verification submitted |
| N5 | **Collect samples:** ~20 UPI screenshots, ~10 short Telugu voice notes (anonymised, private folder, never the repo) | Live AI checks (E1) | Folder shared with the session doing E1 |

### 4.2 On a verbal yes (~2 h; finish with ONE deploy)
Set every site variable first, then deploy once. `NEXT_PUBLIC_*` values (the push key) are read at build time, and a
domain change needs a redeploy, so a deploy before these are set is wasted credit.

| # | Step | Unlocks | Done when |
|---|---|---|---|
| Y1 | **Supabase off the free plan** | No idle pause | Paid plan shown |
| Y2 | **Gemini billing on**, or set `AI_ENABLED=false` until E1 passes | Residents' data never on the free tier | Billing shown, or AI off |
| Y3 | **Domain + Resend** (`docs/runbooks/domain-setup.md`): `RESEND_API_KEY`, `EMAIL_FROM`; **Resend Pro for at least the join month** (the free plan pauses sending after 100 emails a day); **raise the email limit in Supabase → Authentication → Rate Limits** (Supabase's own sender allows 2 an hour; with custom SMTP the hourly limit is yours to set, and the setup script doesn't touch it) | Login codes at join-day volume | 20 login codes from **three different networks** arrive within a minute each (the app caps codes at 15 per network per 10 minutes, so one Wi-Fi can't test volume) |
| Y4 | **New `APP_URL` everywhere:** site env, repo secret `APP_URL`, the migrate command in `CLAUDE.md` and the runbooks; re-run `scripts/setup-supabase.mjs` so Supabase's site URL and redirect URLs use the domain; add the domain to Google OAuth's authorised redirects | Links, login redirects, QR posters | Login and an email link both land on the new domain |
| Y5 | **Publish the Google consent screen** | Google sign-in for anyone (the fallback for residents without email access) | A non-test account signs in |
| Y6 | **`JOBS_SECRET`** on the site and as a repo secret | Hourly email/push, nightly money check | Both workflows green |
| Y7 | **VAPID keys** (`node scripts/vapid-keys.mjs`) | Web push | "Send a test" works on Android |
| Y8 | **`SENTRY_DSN`** | Error reports | A test error appears in Sentry |
| Y9 | `SALES_WHATSAPP` / `SALES_EMAIL`; the society's real UPI ID ready for setup day | Trial button; ₹1 tests | Button opens WhatsApp |
| Y10 | **Deploy `main` once**; then walk the go-live matrix (§7) | Everything above | Matrix passed |

### 4.2a What going live costs each month (checked 22 Oct 2026; confirm on each pricing page before paying)
| Service | Plan | Price | Why this plan |
|---|---|---|---|
| Netlify | Pro, 3,000 credits | $20/month ([changelog, Jul 2026](https://www.netlify.com/changelog/2026-07-14-pro-plan-credit-tiers.md)) | ~200 deploys at 15 credits; free is 300 credits (~20 deploys) |
| Supabase | Pro | $25/month + compute beyond the included $10 credit; small apps typically $35–60 ([guide](https://makerkit.dev/blog/md/saas/supabase-pricing), third-party) | No idle pause; backups |
| Resend | Pro (50,000 emails) | $20/month ([review](https://automationatlas.io/answers/resend-pricing-explained-2026/), third-party) | Free pauses after 100 emails/day: one join day breaks it |
| Gemini | Paid tier, pay per use | A few hundred rupees a month at pilot volume (board review §10.4 **[VERIFY on the first bill]**) | Residents' data off the free tier |
| Sentry | Free (Developer) | $0 | Enough for one to three societies |
| Domain | `.in` or `.com` | ~₹800–1,200 a year | Email sender and a trustworthy address |
| **Total** | | **≈ $65–100 a month (≈ ₹5,500–8,500 at ~₹85/$)** | Against Starter at ₹799/building or ₹15/flat: one 100-flat society (₹1,500) doesn't cover it; ~5 do |

Cheaper path if cash is tight: keep Netlify free and batch to one deploy a week (≈20 a month), and drop Resend to free
outside join weeks. Never skip Supabase Pro once residents are on it.

### 4.3 Setup-day morning
- Run the **Nightly backup** workflow by hand and check its restore test is green.
- Confirm the money check ran green overnight.
- Print posters **only now** (their QR encodes the domain from Y4).

---

## 5. Switch map: every key, what it turns on, where it lives

| Variable | Where | Turns on | Without it |
|---|---|---|---|
| `GEMINI_API_KEY` (+ billing) | Site | All AI features | Keyword rules and manual entry |
| `AI_ENABLED=false` | Site | Kill switch for all AI | — |
| `RESEND_API_KEY`, `EMAIL_FROM` | Site (+ Supabase SMTP via the setup script) | Login codes at volume, email notifications | Inbox only; ~2 login emails an hour |
| `JOBS_SECRET` | Site + repo secret | `/api/jobs/notify` hourly, `/api/jobs/money-check` nightly | Both 503; workflows skip |
| `APP_URL` | Site + repo secret + `CLAUDE.md` command | Links, redirects, poster QR, job targets | Links point at the old host |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (build time), `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Site | Web push | Switch hidden |
| `SENTRY_DSN`, `SENTRY_ENVIRONMENT` | Site | Scrubbed error reports | Nothing leaves |
| `PLATFORM_ADMIN_EMAILS` | Site | `/admin`, pilot review, money-check emails | No admin |
| `SALES_WHATSAPP` / `SALES_EMAIL` | Site | Trial button | Falls back to log in |
| `BACKUP_DATABASE_URL`, `BACKUP_PASSPHRASE`, `STAGING_DATABASE_URL` | Repo secrets | Backups, migrations | — (set) |
| `STAGING_SUPABASE_*`, `STAGING_PLATFORM_ADMIN_EMAILS` | Repo secrets | Nightly journeys | Skip |
| `MOCK_AI=true` | Tests/CI/staging journeys only | Canned AI | — (never live) |

---

## 6. Engineering lanes until the first society is live

**Rule:** verification and sales-blocking gaps only. No new product feature starts before the first society is live.

### E0. Prove what's built — *blocks the first demo (E0.1–E0.2) and go-live (all)*. Needs N2.
1. **E0.1** Run all 13 journeys on staging; fix code for real bugs, tests for wrong text. Done: green twice in a row.
2. **E0.2** Money rehearsal on staging: invoices issued; ₹1 by UPI + UTR; treasurer confirms; receipt; a cash payment
   recorded by the treasurer and approved by a second person; monthly report "Checked"; money check 0 problems.
3. **E0.3** Journeys for the uncovered flows. **Written 22 Oct:** `second-person-money.e2e.ts` (expense and cash-payment
   maker-checker; the ₹1 cash entry is rejected at the end, so no money moves). Opening balances are covered by
   `committee-setup.e2e.ts`. Polls and amenities: the demo seed now has an open poll and a clubhouse, and
   `polls-and-amenities.e2e.ts` reads them (it skips on a society seeded before; re-seed staging). Done: all journeys
   green on staging twice.

### E1. Live AI checks — *gate: AI stays off for residents (`AI_ENABLED=false`) until it passes*. Needs Y2, N5.
- **Built 22 Oct:** "is it up right now?" is one click: Actions → **AI live check** (`.github/workflows/ai-live.yml`,
  `packages/ai/tests/live.test.ts`). It needs the repo secret `GEMINI_API_KEY` (Settings → Secrets and variables →
  Actions; never paste it in chat). It asks every model in the ladder for one word, then runs each feature on a small
  made-up input: payment screenshot (UTR and amount must come back exactly), bill, complaint photo, triage (a sparks
  complaint must be flagged as safety and high), helpdesk (answers a known fact, says "not found" for an unknown one),
  and a notice in English and Telugu. For accuracy on real photos, run it locally with `AI_SAMPLE_PHOTOS=<folder>`.
- **First results, 22 Oct (run 3, all green):** every feature answered correctly. The payment screenshot gave the exact
  UTR and ₹4,125.00; the bill gave vendor, ₹2,350 and category; a sparks-from-the-lift complaint was `urgent` with
  `safety: true`; the helpdesk answered a known fact and said "I don't know" for an unknown one; the notice came back
  in English and Telugu script. The two models features use (`gemini-3.5-flash-lite`, `gemini-flash-lite-latest`)
  answered in about 0.7 s each time. `gemini-flash-latest` and `gemini-3.1-flash-lite` returned 503 "high demand" in all
  three runs, but **no feature calls them** (`DEFAULT_MODEL` and `FALLBACK_MODELS` are unused), so they are info only.
  **Still open:** accuracy on the society's own photos (run locally with `AI_SAMPLE_PHOTOS`), and a Telugu reviewer
  for the notice wording (`docs/runbooks/telugu-review.md`).
- **Real photos, 22 Oct (run 5, 24 photos of real problems from Wikimedia Commons, all 12 real categories offered):**
  17 of 24 matched what a careful person would pick (plumbing and flooding 4/4, garbage 3/4, cracked and damaged walls
  4/6, exposed wiring 2/2, and **4 of 4 photos with no problem correctly left alone**, so no false alarms). All 7 misses
  were "no problem" answers on photos titled things like "Electricity meter and fuse box" or "Street scene"; the labels
  came from search terms, not from looking, and the workflow now saves the photos (artifact "sample-photos") so they
  can be looked at. Typical answer 1 to 2 s.
- **Billing: the key's project is on the free tier (very likely).** Google answered `429 You exceeded your current quota,
  please check your plan and billing details` once a run passed about 16 requests in a minute (run 5: exactly 16 ok, 44
  rejected), and the earlier run hit it on every call after ~45. A billing-enabled project would not. **Owner: turn
  billing on for the key's Google Cloud project before real residents use AI** (AI Studio → API keys → the key's project →
  "Usage tier"). Until then most residents' photo and voice requests would fall back to the keyword rules at busy times
  (join day), and the free tier may use data to improve Google's products, which the privacy page says never happens.
- **Photo check, 22 Oct (run 24, after the "blank result" report): 22 real photos, 6 got no answer.** Every
  unanswered photo came back in under 0.5 s with Google's `429 You exceeded your current quota`; the same run's burst test
  got 30 of 60 requests answered and 28 refused. That is the free tier running out, not a bad photo. Of the 16 answered,
  15 were scored: 12 right, 3 wrong (two "electricity meter and fuse box" photos and one garbage pile called "no
  problem"; the labels came from search terms, so these are arguable). Answer times were 2.9 to 18.3 s (median about
  7 s); 4 of the 15 took longer than the app's 8 s limit, so under that limit roughly 10 of 22 photos (about 45%) would
  have shown no suggestion in this run. Caveat: several of today's other AI runs used the same key, so quota was
  partly spent beforehand and the 429 share is likely higher than a quiet day's. Fixes: the form now says it couldn't
  read the photo and offers Try again (shipped); Gemini billing is the real fix.
- Screenshots ≥98% exact UTR (start with the ~20, then 50); voice: category right on ≥8 of 10, English title usable
  on ≥8; photos re-run on the paid tier. Record scores and failure kinds only, in the feature plans.

### E2. Telugu review pipeline — *drafts can ship, labelled; the committee is told*. Needs a reviewer.
- Brief the reviewer with `docs/runbooks/telugu-review.md` (what to check, in order; also the Telugu the AI writes).
- `npm run i18n:export` → reviewer → `npm run i18n:import -- --reviewer "Name"`. Order: `nav`, `today`, `dues`, `pay`,
  `receipt`, `complaints`, `inboxMsg`, `push`. Done: those groups 100% reviewed.

### E3. Whole-society export — **built 22 Oct** (migration 0036; Committee → "Download everything"). Was: *sales blocker ("what if you disappear?")*.
- **What:** Committee → a "Download everything" button (billing or society managers only) returning a zip of CSVs:
  flats, members (names and contact only as the society holds them), invoices, payments and allocations, receipts,
  offline payments, expenses, opening balances, complaints with their timelines, notices, polls and results, vendors.
- **How:** a route handler like `app/(app)/committee/dues/export/route.ts`, reading with the person's own RLS client
  (never the service role), `@aangan/core` CSV helpers, money in rupees with paise columns kept. Audit-log the export.
- **Done when:** a PGlite or unit test proves a member of another society gets nothing and a resident gets 403; the
  zip opens in Excel and Google Sheets; the privacy page mentions it.
- **Hardened after review (22 Oct):** every table is read in primary-key order (a test checks the keys), the first page
  asks for the exact row count and a mismatch fails the export instead of handing over a file that only looks complete,
  and a society over 150,000 rows gets a clear "ask Aangan" message instead of a failed download. A negative amount
  stays a number in the CSV.
- **Streamed and compressed (22 Oct):** the zip was stored without compression and built whole in memory, so Netlify's
  6 MB response limit would have stopped it at roughly 25,000 rows, long before the 150,000 cap. It is now deflated and
  streamed (`zipStream` in `@aangan/core`, `lib/export-deflate.ts`, the route): the first page of every table is read
  before anything is sent (exact counts, the size check, the audit entry, normal error codes), the rest as the download
  proceeds, and a row-count mismatch or read error mid-way ends the download as a failure, never a complete-looking
  file. Measured on 150,000 synthetic ledger rows with random ids: 13.8 MB zipped, 2.5 s, about 105 MB of memory;
  checked with the real `unzip -t`. **Left:** run one real large export on Netlify. Netlify documents 20 MB for a
  streamed response but its pages disagree about the time limit for one (10 s or 60 s), so the 150,000 cap stays until
  that has been seen to work.

### E4. Privacy and DPDP basics — **drafted 22 Oct**: processors, rights and a grievance contact on `/privacy` (set `PRIVACY_EMAIL`), `docs/legal/dpa-draft.md`, `docs/runbooks/incident.md`. The page now says the database is in India (Mumbai) and some processors work outside India. **Left: lawyer review (owner), including whether that is enough under DPDP.**
- `/privacy`: list every processor (Supabase, Netlify, Resend, Google Gemini, Sentry when on, Google sign-in) and what
  each receives; a grievance contact (name, email, response time); what the committee is responsible for when it
  imports residents' details. Draft a short data-processing agreement for societies (`docs/legal/dpa-draft.md`) and a
  breach runbook (`docs/runbooks/incident.md`). **[Lawyer review before the first pilot — owner.]**

### E5. Join-day help — *protects the 60% join metric*. Size S.
- **Drafted:** the help-desk script, block-champion brief and join-card text (`docs/runbooks/join-day.md`; Google
  sign-in first, since every Android phone already has a Google account).
- **Built 22 Oct:** printable join cards, four to an A4 sheet, with the society's QR, steps in English and Telugu and an
  optional help number typed on the page (`/committee/poster/cards`, linked from the poster).
- **Left:** the cards' Telugu reviewed, and a check of the join flow on a low-end Android phone set to Telugu.

### E7. Money adjustment with a second person — **built 22 Oct** (migration 0037, staging first; Committee → Payments → "Correct a flat's balance"). Was: *before the first due date*.
- **Why:** the treasurer guide, the incident runbook and §8.6 promise that a wrong balance is corrected "with a new,
  dated entry with a reason". The ledger allows `ref_type = 'adjustment'`, but nothing writes one: there is no
  function, screen or script. A disputed opening balance on day one would have no clean fix.
- **What was built:** `money_adjustments` (insert under RLS by `billing.manage`) and `decide_adjustment(p_id,
  p_approve, p_note)` by **another** member, which posts a balanced ledger group (`ref_type 'adjustment'`, against
  `opening_equity`; a credit lowers arrears first, the rest becomes advance). Maker-checker in the table (`check
  (decided_by <> recorded_by)`), audit-logged, reason 3–200 characters. The flat's residents get an inbox notice with
  the reason (English and draft Telugu); the export carries `balance-corrections.csv`.
- **Hardened after review (migration 0039):** two corrections on one flat approved at the same moment could both read the
  old balance (the flat and its open invoices are now locked first); a `NULL` approve flag no longer approves; failed
  approvals and confirmations on Committee → Payments now say so (already decided, no permission, bad amount) instead of
  looking like success, and a mistyped override amount is no longer silently ignored.
- **Left:** a line on the resident's own statement listing past corrections (today they see the notice and the new
  balance); apply 0037 to production before deploying.
- **Done when:** PGlite tests prove the same person can't approve, a resident can't call it, another society can't
  see it, the ledger group balances and `money_invariants()` stays at zero problems; a journey covers record → approve.

### E8. Society deletion function — **built 22 Oct** (migration 0038; `npm run db:erase-society`). Was: *before any society's trial can end (day 30)*.
- **Why:** the pilot agreement and the DPA promise deletion within 30 days; `docs/runbooks/society-deletion.md` says
  not to delete by hand (27 foreign keys refuse, the ledger refuses deletes).
- **What:** a service-role-only function that, in one transaction, removes a society and everything under it in the
  right order (lifting the ledger guard for that society only), lists the storage objects to delete, and writes a
  platform audit row (society id, who, when, row counts; no personal data).
- **Built:** `platform_erase_society(id, exact name, dry_run)` finds every table with `society_id` itself, deletes in
  passes, lets the ledger and opening-balance guards through only for that society during the call, and records the
  erasure without personal data. `scripts/delete-society.mjs` then removes stored files and orphaned logins. A PGlite
  test erases the whole demo society and leaves two others unchanged row for row.
- **Hardened after review:** migration 0039 makes the bypass setting useless to signed-in users and removes the leftover
  audit rows; the script always dry-runs first and saves the file and login list to disk before erasing, survives network
  errors, has `--resume`, and never removes a platform admin's login.
- **Left:** rehearse on staging (seed a throwaway society, dry run, erase); apply 0036 to 0039 to production.

### E9. Opening fund for the monthly report — **built 22 Oct** (migration 0040; Committee → "Record the money in your bank account"). Was: *before the first month-end of the first pilot*. Size S–M. Needed a migration and an owner decision.
- **Built:** `opening_funds` (one row per society), `record_opening_fund` and `sign_off_opening_fund` (a second member signs off; locked afterwards), `monthly_report` and `transparency_summary` return `fund_basis` (`bank` or `since_joining`). Without a signed-off fund the tiles read "Collected minus spent / Since joining Aangan" and show no bank balance, so it is opt-in: nothing about the bank balance is shown unless the committee records it. A committee-only hint on the report links to the screen; the demo society records ₹25,00,000. English and draft Telugu wording; PGlite tests in `packages/db/tests/opening-fund.test.ts`; spec in `docs/specs/database.md`.
- **Decided by default (owner can change):** the fund is shown only after a second member signs off, never otherwise, which covers the "some committees won't want their bank balance on a forwarded report" concern.
- **Left:** apply 0040 to staging, then production, before the code that reads `fund_basis` deploys (the code also works without it); a correction after sign-off has no screen (ask Aangan). The original problem statement follows.
- **Found 22 Oct** by rendering the report picture from the demo society: the tile "Society fund" showed ₹8,750 with
  "-₹1,24,000 at the start of the month". The fund is all payments minus all approved expenses **since Aangan began**
  (`monthly_report`, `docs/specs/database.md`); there is no concept of the money a society already had in its bank when
  it joined. A real society's first report would show a fund that is too low, or negative if the first month's spending
  exceeds its collections, beside a "Checked: every figure matches the ledger" line. For the report that is meant to be
  forwarded to the whole WhatsApp group, that is a credibility risk.
- **Proposal:** record "money in the society's bank account on the go-live date" during setup, entered by one member and
  signed off by a second (like opening balances), and make fund = that + payments − approved expenses. Until it is
  recorded, show the tile as "Collected minus spent since joining" and drop the start-of-month line (the honest label).
- **Owner decision:** does the committee want its bank balance on a report that residents forward? Some will not; the
  fund tile could be a setting, off by default.
- **Done when:** a PGlite test shows the fund with and without an opening fund, the picture and page agree, English and
  Telugu wording exist (draft), the spec and the setup runbook are updated, and the demo society records an opening fund.

### E6. Fix-forward
- Keep half of each week free for what E0 and the first week turn up. One batched deploy a week; severity-1 (money
  wrong, can't log in, someone sees another's data) deploys the same day.

---

## 7. Go-live verification matrix (live site, after Y10)

| # | As | Do | Pass when |
|---|---|---|---|
| V1 | Anyone | `/`, `/login` on a phone over 4G | < 3 s; no console errors |
| V2 | New resident | Email-code login | Code within a minute |
| V3 | New resident | Google login (non-test account) | Signs in |
| V4 | New resident | Scan the poster QR → choose flat → request | Request in Committee → Members; QR points at the domain |
| V5 | President | Approve | Resident lands on Today with their flat |
| V6 | Resident | Complaint with a photo | Category suggested (or keywords if AI off); committee sees it |
| V7 | Resident | "Speak instead" in Telugu (if AI on) | Transcript and English title |
| V8 | President | Assign; send the job link on WhatsApp | Staff opens `/j/…` with no login; "On my way" reaches the resident |
| V9 | Resident | Pay ₹1 by UPI; add the UTR or a screenshot | Waits for the treasurer |
| V10 | Treasurer | Confirm against the bank app | Receipt; inbox item in the resident's language |
| V11 | Treasurer, then a second committee member | Record a cash payment; the second person approves | Receipt; the recorder can't approve their own |
| V12 | Resident | Switch to Telugu | Every resident screen in Telugu |
| V13 | Resident | Account → notifications on → Send a test | Arrives on Android |
| V14 | President | Poll and amenity booking, once each | Vote counted; booking shows |
| V15 | Treasurer + second member | Record and approve an expense | Appears on Transparency |
| V16 | President | Reports → this month → share picture | English and Telugu; "Checked" |
| V17 | Platform admin | `/admin/review/<society>` | Counts match the above |
| V18 | Anyone | Next morning: notify, money check, backup workflows | All green |

---

## 8. Pilot operations playbook

### 8.1 Data request (send at S+0)
Flats sheet (the template from Committee → Flats), opening balances per flat **as of a stated date**, the society's
business UPI ID (never personal), committee emails, the maintenance rule and due day, the baseline (last 3 months of
bills raised and paid by the due date, complaints and fix times), **who approves cash payments**, and one
Telugu-speaking resident willing to read the app.

### 8.2 Setup day (S+3, ~1 h with the treasurer)
`docs/runbooks/first-signup.md`. Non-negotiables: balances checked flat by flat and **signed off by someone other than
the importer** (the database refuses otherwise); the baseline recorded; ₹1 from GPay, PhonePe and Paytm; the
cash-payment approver has an account; the treasurer gets the one-page guide (confirm, record cash, adjust).

### 8.3 QR-join days (S+4 … S+6)
- Posters in every lift lobby (printed after Y4); one WhatsApp post from the president; **one resident champion per
  block** who helps neighbours join.
- A **lobby help desk** one evening (committee member + the join card, E5).
- **Support channel:** the founder's WhatsApp number on the join card; answer within the hour on join days.
- Approvals twice a day; watch joined flats on `/admin/review`.

### 8.4 First due date
Founder present for the first confirmations. Watch: UTR typos, payments to a personal UPI ID (the payee warning), cash
payments (recorded and approved the same day).

### 8.5 Weekly rhythm
Monday: pilot review page → three numbers to the president. Wednesday: batched deploy if needed. Friday: every question
asked this week → FAQ and next week's fixes; the weekly sales review (§2).

### 8.6 Incidents
| Incident | First 15 minutes | Then |
|---|---|---|
| Site down | Check Netlify and Supabase status; tell the committee group | Fix or roll back the last deploy; note in `docs/runbooks/incident.md` |
| Money check red | Stop confirmations (tell the treasurer) | Find the row; correct it with a balance correction (E7, second person approves), re-run the check |
| Wrong data shown to someone | Severity-1: take the page down | Find the cause, notify the society, follow the breach runbook (E4) |
| Login codes not arriving | Switch residents to Google sign-in | Check Resend and the Supabase email limit |

---

## 9. Decision gates (aligned with the PRD's success metrics)

| When | Measure (pilot review page unless noted) | Keep going | Act now |
|---|---|---|---|
| **Day 7** (internal) | Flats joined | ≥ 40% | < 40% → call the president; second lobby desk |
| **Day 14** | Flats joined | ≥ 50% | < 35% → rethink onboarding before anything else |
| Day 14 | Treasurer confirmed payments without the founder's help | ≥ 10 | 0 → sit with the treasurer; is a second person available? |
| Day 14 | Complaints raised and assigned through Aangan | Some each week | None → the committee isn't routing; ask why |
| Day 14 | **Ask for the commitment** (Founding-10) | Verbal yes | Hesitation → note the objection |
| **Day 30** (PRD) | Flats joined | **60%** | — |
| Day 30 (PRD) | Dues paid by the due date vs the baseline | **+20 points** | — |
| Day 30 (PRD) | Median days to fix vs the baseline | **Halved** | — |
| Day 30 (PRD) | Fixed complaints with an after photo | **80%** | — |
| Across 3 pilots (PRD) | Trial → paid | **40%+** | Fewer than 2 of the first 5 convert → stop adding features; interview the ones that didn't |

**Day 30 decision for one pilot:** convert and replicate (start pilots 2 and 3, draft the case study); extend 30 days
with named fixes; or stop and write down why. The PRD's trial→paid metric is judged across three pilots, not one.

---

## 10. After the first society: the build queue (each with a trigger)

| # | Item | Size | Trigger | Done when |
|---|---|---|---|---|
| B1 | Tally export and receivables ageing (CSV already exists) | M | The treasurer asks, or month-end takes > 10 min | Tally imports the export; ageing shows 0–30/31–60/60+ |
| B2 | WhatsApp channel (reminders, complaint updates, join link) | L | Meta verification done (N4) and committees keep asking | Inside a per-plan allowance; push and email stay equal channels |
| B3 | Unread list for important notices (read counts already exist) | S | Read rate of important notices < 50% | Committee sees which flats haven't read it |
| B4 | Committee screens in Telugu | M | A Telugu-first committee signs (then it jumps to the top) | Committee pages pass the same guard test as resident pages |
| B5 | Billing-run wizard and reminder ladder | M | Month-end still slow after B1 | A month's billing in < 10 minutes |

**Parked until their trigger (not on anyone's list):** Ask Aangan over uploaded documents with citations (L; residents
ask what notices don't answer), Mumbai hosting with a before/after measurement (pages slow on 4G), load test for a
400-flat society (before one signs), nightly AI evaluations (before any model change), Android app (residents ask for
"an app" after push works), Hindi and Urdu (a Hindi- or Urdu-first society signs).

---

## 11. Risks, owners and triggers

| Risk | Owner | Trigger | Response |
|---|---|---|---|
| No committee signs | Founder | 10+ calls, no yes | Change offer or segment (§3.6) |
| Aangan becomes "a second app" beside a working incumbent | Founder | Discovery shows an active MyGate/NoBrokerHood | Prefer societies without one; position as the money side only |
| The treasurer won't change habits, or there's no second person | Founder | No confirmations by day 14 | Sit with them; simplify to UPI + receipts first; pick pilots with two active members |
| Committee signs, then goes quiet | Founder | No reply for 3 days in the first two weeks | A fixed weekly call; name a resident champion |
| Wrong opening balances | Treasurer + founder | A resident disputes their first statement | Adjustment (E7), apology in the group, re-check every flat |
| Login emails throttled on join day | Founder | Codes delayed > 2 min | Y3 done beforehand; switch to Google sign-in for the day |
| Deploy credits run out | Founder | < 2 deploys left | N3; freeze to severity-1 fixes |
| AI misreads | Engineering | A wrong prefill reported | Treasurer still checks the bank; add to the eval set; `AI_ENABLED=false` if repeated |
| Telugu reads badly | Reviewer | Any resident comment | Fix in the catalog; reviewer re-checks the group |
| Money check red | Engineering | Workflow red + email | §8.6 |
| Data protection complaint | Founder | Any request or complaint | Grievance contact (E4) answers within the stated time |
| Founder bandwidth | Founder | Setup/support > 2 h a day | Pause new pilots; part-time onboarding help at ~5 paying societies |

---

## 12. Definition of "pilot-ready" (all true before posters go up)

- [ ] A committee has said yes, and §8.1's data is in hand (including who approves cash payments).
- [ ] N1–N3 and Y1–Y10 done; the go-live matrix V1–V18 passed on the live site.
- [ ] E0 complete (all 13 journeys green twice on staging; money rehearsal passed).
- [ ] E7 balance correction rehearsed on staging (record → approve → balance and money check right).
- [ ] E3 export and E4 privacy page live; the privacy text reviewed by a lawyer **[owner]**.
- [ ] E5 join card printed; support number on it.
- [ ] AI: E1 passed, **or** `AI_ENABLED=false` for residents.
- [ ] Telugu reviewed for the core groups, **or** the committee told it's a draft and who to tell.
- [ ] Production has every migration the deployed code needs (today 0039); backup + restore test green that morning.

---

## 13. What changed

### v5.1 (22 Oct, ECC reviews of the new code)
- Three independent reviews (database, security, silent failures) of 0036–0038, the export, balance corrections and the
  erase script found no blocker and no authorization bypass, and these real issues, all fixed: unstable export paging,
  a concurrency hole in balance corrections, a bypass setting any role could set, an erase script that could lose its
  file list, approvals that failed silently, a mistyped amount silently ignored. Migration 0039; tests prove each fix fails
  without it. The first live AI runs: every feature correct, real-photo accuracy 17/24 with no false alarms, and the key
  is on Google's free tier (billing is the owner's next step).

### v4 → v5 (fresh-eyes review against the code)
- Promises checked against what exists. The "logged adjustment" had no tool (now **E7**, built the same day), and deletion had no safe
  path (now **E8**, also built, and `docs/runbooks/society-deletion.md`, with backups ageing out within a further 30 days).
- The export's members file now carries names and emails. The privacy page no longer says all data stays in India
  (the database does; some processors don't). The DPA ties "no AI training" to AI being off until the paid tier.
- The drafts now use the app's real menu names (Collections, Monthly reports, Invite residents, "Not received"), the
  join cards as built, and the pricing tiers as in the product plan (₹799 up to 50 flats, ₹15/flat from 51).
  "Founding" means the first 10 *paying* societies, and baseline numbers stay private unless the committee agrees to
  the case study.
- Plan facts corrected: 0036 is staging-only, 13 journeys, one change-course threshold (10+ calls), §3.3 rows
  updated, Y3 tested from several networks (codes are capped per network).

### v2 → v3 → v4 (v3: product lens and the sales drafts; v4: dates and prices checked)
- A buyer/user map with each person's first win; the treasurer's first ₹1 receipt on setup day as time-to-value (§3.0).
- Discovery answers become the recorded baseline and the case study's "before" (§3.5a); the offer allows paying from
  the next quarter after committee approval (§3.5).
- Five drafts written and linked: pilot agreement, one-page proposal, WhatsApp messages, treasurer guide, join-day
  runbook (§3.4).
- A two-week calendar with real dates (§2a) and a verified monthly cost of going live (§4.2a); the exact Supabase
  setting for the email limit (Y3).

### v1 → v2

- **Sales became the critical path (council, unanimous).** A sales lane (§3), a 75/15/10 time split (§2), a weekly
  sales review, and an explicit answer to "why switch from free?" (lead with money, not the helpdesk).
- **Setup became three waves** (now / on a yes / setup-day morning) **ending in one deploy**, because build-time
  variables and the domain change would otherwise cost extra deploys (reviewer).
- **Join day protected:** Resend paid plan and Supabase's email rate limit (the setup script doesn't raise it), posters
  printed only after the domain change, a lobby help desk, a block champion, a support number (reviewer, council).
- **Gates aligned with the PRD:** day 30 uses the PRD's own metrics; day 7 and day 14 are internal and pro-rated;
  "committee uses Today" replaced by "treasurer confirmed ≥10 payments unaided"; the commitment ask moved to day 14
  (council, reviewer).
- **Three gaps turned into engineering items:** whole-society export (E3), privacy/DPDP basics (E4), join-day help (E5).
- **Verification made complete:** five uncovered flows get journeys (E0.3) and matrix rows; V10 fixed (UPI
  confirmation has no second-person rule; cash payments do).
- **AI gated:** off for residents until the live check passes (owner list A11).
- **Build queue trimmed:** read counts and CSV export already exist; WhatsApp moved up with Meta verification started
  now; six items parked behind named triggers.
