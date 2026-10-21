# Plan: Pilot go-live

**Source PRD**: [.claude/prds/aangan-pilot-readiness.prd.md](../prds/aangan-pilot-readiness.prd.md)
**Selected Milestone**: 1 — Pilot go-live
**Complexity**: Medium (small code, one migration; most of the work is owner setup that can't be skipped)
**Written**: 21 Oct 2026 with `/ecc:plan`, after `/ecc:plan-prd` and `/ecc:council`. Status: **waiting for the founder's confirmation**; no code is written until then.

## Summary
Milestone 1 is met when a signed committee's society goes live in a day, with balances everyone trusts and a baseline to measure against. Most of what stands between today and that day is owner setup (deploys, billing, sign-in, email), not code. The code is three gaps in the setup flow:
1. Opening balances are signed off against a total, never shown flat by flat.
2. The person who imports them can also sign them off.
3. There's nowhere to record where the society started from.

Monday 26 Oct is for signing a committee. The pilot starts when one says yes and every box below is ticked.

## Council verdict
*`/ecc:council`, 21 Oct 2026. Question: with a pilot wanted Monday 26 Oct, no society signed, the live site frozen until ~19 Nov and owner setup outstanding, what goes before the pilot, what goes during it, and in what order?*

| Voice | Position |
|---|---|
| Architect | Only milestone 1 before the pilot. Then reach outside the app → complaints fixed → Today; the report before month-end; the screenshot reader last. |
| Skeptic | Monday is a wish: the blocker is a signed committee, not code. Sign one this week, record its baseline, and start when they say yes (early November). Order: 4 → 3 (email reminders) → 7 → 2 → 6 → 5. |
| Pragmatist | Sell on Monday, don't launch. Clear every blocker in one afternoon. Netlify Pro now; Mumbai hosting in pilot week 2, not launch week. Order: 2 → 6 → 4 → 7 → 3 → 5. |
| Critic | No pilot until there is a signed committee, production running 1.1, and a way to ship fixes. The committee must sign off every flat's balance. QR-join day will break sign-in unless email and Google are fixed. Order: 4 → 2 → 3 → 6 → 7. |

- **Consensus:**
  - Monday 26 Oct is for signing a committee, not launching.
  - Before go-live: Netlify Pro (not a hosting move); 0017 applied to production, then 1.1 deployed; Supabase off the free plan; Gemini billing on, or AI off; sign-in that survives QR-join day; the UPI ID set; keys rotated.
  - Telugu waits on a reviewer, so recruit one now.
- **What every outside voice raised independently:** there is no baseline. Without the society's last 3 months of collections and fix times, "+20 points" and "half the fix time" can't be shown.
- **Where I changed my view:**
  - Two voices put complaints (4) ahead of reach (3), because two of the four success metrics are about complaints. I accepted that and moved 4 first.
  - The Critic's per-flat balance sign-off became a code task (Task 1 below).
- **Strongest dissent:**
  - The Skeptic says not to fix the order of 2–7 now and to let the pilot's friction set it.
  - Accepted in part: the order below is provisional and is re-checked at pilot day 14 (PRD milestone 8).
  - The Pragmatist's "no milestone-2 code until a committee signs" is rejected. Building staff links helps every future pilot and doesn't slow the sale, which is the founder's job, not Claude's.
- **Premise check:** the Skeptic reframed the question from "what to build before Monday" to "what has to be true for any pilot". The milestone 1 outcome now includes the baseline and the signed-off balances.
- **Order adopted:** 1 go-live → 2 complaints fixed → 3 reach outside the app (email first) → 4 Today → 5 monthly report (before the pilot's first month-end) → 6 screenshot reader → 7 Telugu sign-off (on a reviewer) → 8 pilot review.

## Patterns to Mirror
| Category | Source | Pattern |
|---|---|---|
| Naming (RPC) | `packages/db/migrations/0002_society_setup.sql:279` | `public.verb_noun(p_society uuid)` security-definer RPC, `set search_path = ''`, `app.has_permission(p_society, 'billing.manage')` guard, `raise exception 'not_allowed' using errcode = '42501'` |
| Maker-checker | `packages/db/migrations/0007_expenses_transparency.sql:22`, `0008_offline_payments.sql:22` | A table `check (decided_by is null or decided_by <> recorded_by)`, so the database refuses one person doing both |
| Locking after sign-off | `packages/db/migrations/0002_society_setup.sql:54` | `app.guard_opening_balance()` trigger raises on update or delete once `signed_off_at` is set |
| Errors shown to people | `apps/web/app/(app)/polls/actions.ts:45` | A `Record<string, string>` from database error codes to plain sentences; actions return `{ message }` |
| Silent failure to fix | `apps/web/app/(app)/committee/actions.ts:24` | `signOffBalances()` ignores the RPC's `error`, so a refusal looks like success. The new action must return a message |
| Committee page data | `apps/web/app/(app)/committee/flats/page.tsx:13` | `requireCommittee()` → RLS client query scoped by `society.id` → sort with `flatLabel` |
| Setup guide | `apps/web/app/(app)/committee/page.tsx:82` | `SetupStep` entries `{ key, title, body, href, done }` computed from counts |
| Database tests | `packages/db/tests/society-setup.test.ts:131` | PGlite, `rpc(ids.treasA, …)`, refusals proven with `rejects.toThrow(/not_allowed/)` |
| Tenant isolation | `packages/db/tests/rls.test.ts:9` | Every new table with `society_id` goes in `TENANT_TABLES`, or the coverage test fails |
| Journeys | `apps/web/e2e/journeys/auth.ts` | `needsDemoSociety()`, `signIn(page, "president")`, `trackErrors(page)`; skipped in CI until there's a test database |
| Logging | — | No application logging layer exists; failures reach people as messages and committee actions reach the audit log through `app.audit_row()` triggers. Don't add one here |

## Files to Change
| File | Action | Why |
|---|---|---|
| `packages/db/migrations/0018_pilot_readiness.sql` | CREATE | Maker-checker on opening-balance sign-off; a `society_baselines` table with RLS; a `record_baseline` RPC |
| `packages/db/seed/demo-society.sql` | UPDATE | The treasurer signs off, not the president who imported (the new rule would otherwise break the seed) |
| `packages/db/tests/society-setup.test.ts` | UPDATE | The importer can't sign off their own balances; another committee member can |
| `packages/db/tests/baselines.test.ts` | CREATE | Only `billing.manage` records a baseline; residents can't read it; values are range-checked |
| `packages/db/tests/rls.test.ts` | UPDATE | Add `society_baselines` to `TENANT_TABLES` |
| `apps/web/app/(app)/committee/flats/page.tsx` | UPDATE | Each flat's opening balance (due / advance / none) and the net total, visible before sign-off |
| `apps/web/app/(app)/committee/flats/balances/route.ts` | CREATE | "Download for checking": block, flat, owner, opening balance, as-of, so the treasurer can tick it against their register |
| `apps/web/app/(app)/committee/actions.ts` | UPDATE | `signOffBalances` returns a plain message on refusal (`same_person`, `not_allowed`); add `recordBaseline` |
| `apps/web/app/(app)/committee/page.tsx` | UPDATE | Sign-off banner links to the per-flat list; two new setup steps: "Check every flat's opening balance" and "Record where you're starting from" |
| `apps/web/app/(app)/committee/baseline/page.tsx` (+ form) | CREATE | Committee-only form: last 3 months' invoices raised, paid on time, complaints, median days to fix, and where the numbers came from |
| `apps/web/messages/en.ts`, `te.ts` | UPDATE | New strings in the catalogs (Telugu as a draft, marked for review) |
| `apps/web/e2e/journeys/committee-setup.e2e.ts` | CREATE | The president sees per-flat balances and the baseline form; the importer's own sign-off is refused with a clear message |
| `docs/runbooks/first-signup.md` | UPDATE | The go-live order below: deploy unblocked → 0017 to production → deploy → sign-in → baseline → per-flat sign-off by a second person → ₹1 tests |
| `docs/specs/database.md`, `docs/specs/payments.md` | UPDATE | Specs change with the behaviour (CLAUDE.md rule) |
| `docs/board-review.md` §13 | UPDATE | Point the build order at the PRD and this plan, so there is one source of truth |

## Tasks

### Owner track (you; each 2–30 minutes; in this order)
| # | Task | Done when |
|---|---|---|
| O1 | Upgrade Netlify to Pro (Usage & billing → Upgrade). From $20 a month for 3,000 credits per Netlify's April 2026 changelog — **[VERIFY]** on the billing page | A deploy can be triggered |
| O2 | Apply 0017 to **production**: "Apply database migrations" workflow, target production, dry run, then apply. Staging already has it (run 9, 20 Oct) | The workflow log says `production: applied 1 migration(s): 0017_dues_statement.sql` |
| O3 | Trigger the deploy of `main` (1.1 goes live) | The live Dues page shows "To pay" with arrears lines |
| O4 | Supabase → upgrade the project off the free plan | No pause notice; point-in-time backups listed |
| O5 | Gemini billing on (AI Studio → Billing), **or** set `AI_ENABLED=false` on Netlify until it is | No resident data on the free tier |
| O6 | Google sign-in: publish the OAuth consent screen. Domain + Resend per `docs/runbooks/domain-setup.md` | A non-test Google account signs in; 20 email codes in an hour all arrive |
| O7 | Rotate the keys pasted in chat; set `SALES_WHATSAPP` / `SALES_EMAIL` | improvement-ideas A6 and A7 closed |
| O8 | Discovery calls → one committee signs. Ask at signing for: flats sheet, opening balances, UPI ID, the last 3 months of collections and complaints, and a Telugu-speaking resident willing to review | A start date agreed |

### Build track (Claude, after you confirm; one PR, one production deploy)

#### Task 1: Per-flat opening-balance review
- **Action**: Show each flat's imported opening balance on Committee → Flats, with the net total, plus a CSV "download for checking". The sign-off banner links there and says how many flats are due, in advance or at zero.
- **Mirror**: `committee/flats/page.tsx:13` (query and sort), the CSV export at `committee/dues/export/route.ts`, `formatRupees`, money in integer paise.
- **Validate**: `npm run typecheck && npm run lint`; the journey sees seeded balances flat by flat.

#### Task 2: A second person signs off (maker-checker)
- **Action**: In 0018, change `sign_off_opening_balances` to refuse with `same_person` when the caller imported any outstanding balance (all-or-nothing, as today's sign-off is). Back it with `check (signed_off_by is null or signed_off_by is distinct from imported_by) not valid` on `opening_balances`. `signOffBalances` returns a plain message instead of failing silently. Fix the demo seed (`packages/db/seed/demo-society.sql:105`), where the importing president also signs off.
- **Detail**: the step-by-step build plan is [.claude/PRPs/plans/pilot-setup-trust.plan.md](../PRPs/plans/pilot-setup-trust.plan.md).
- **Mirror**: the `0007:22` check; the `0002:279` RPC shape; the `polls/actions.ts:45` error map.
- **Validate**: `npm test -w @aangan/db`: the importer is refused, the treasurer succeeds, and rows stay locked afterwards (the existing test still passes).
- **Note**: a society with one committee member can't sign off. That's deliberate (improvement-ideas D) and the runbook says so.

#### Task 3: Record the baseline
- **Action**: `society_baselines` (society, period start/end, invoices raised, paid by due date, complaints raised, median days to fix, source note, recorded_by), readable and writable only with `billing.manage`, plus the `record_baseline` RPC with range checks. A committee page with a short form, and a setup step that is done when a baseline exists.
- **Mirror**: the `0016_ai_usage.sql:26` security-definer style; `SetupStep` at `committee/page.tsx:82`; `rls.test.ts:9`.
- **Validate**: `npm test -w @aangan/db`, including the RLS coverage test with the new table.

#### Task 4: Runbook, specs and the single source of truth
- **Action**: Rewrite the "before the trial" and "setting up" sections of `first-signup.md` in the order above. Update `database.md` and `payments.md`. In board-review §13, add a pointer: "from 21 Oct, the order lives in the PRD".
- **Mirror**: the runbook's checkbox style; plain English; brand voice.
- **Validate**: links resolve (`grep` for the new paths).

#### Task 5: Quality bar and journeys
- **Action**: Run the `aangan-quality-bar` checklist on the three screens (360 and 1440 px, empty/error states, catalog strings, 44 px targets). Add `committee-setup.e2e.ts` per `aangan-journey-test`.
- **Validate**: `npm run test:journeys -w @aangan/web` locally against staging (skips in CI without a test database).

## Validation
```bash
npx turbo run lint typecheck test build      # what CI runs; read the summary, don't grep it
npm run test:journeys -w @aangan/web          # signed-in journeys, local only
```
Release order for this PR:
1. Apply 0018 to staging (migrate workflow).
2. Run the journeys against staging.
3. Apply 0018 to production.
4. Merge.
5. One production deploy, which carries 1.1 and this PR together.

## Risks
| Risk | Likelihood | Mitigation |
|---|---|---|
| 0018's new check fails on production rows where the importer already signed off their own balances | Low (no real society yet; demo data only) | Add the check `not valid`, then validate it after a query shows no such rows; the dry run lists pending migrations first |
| The deploy goes out before 0017 is on production, and Dues breaks live | Medium | O2 before O3; the runbook says so in bold |
| Owner setup slips past the signing date | High | Every O-task takes minutes; the pilot date is the later of "committee signs" and "O1–O7 done" |
| A baseline from WhatsApp history is rough | High | Store the source note with the numbers; compare like with like at day 30 |
| Telugu draft strings ship unreviewed | Medium | They're marked draft in `te.ts`; milestone 7 is where they get signed off |

## Acceptance
- [ ] O1–O7 done; O8 has a signed committee and a start date
- [ ] Tasks 1–5 complete; 0018 live on staging and production before the code
- [ ] `npx turbo run lint typecheck test build` green; journeys green locally
- [ ] On the live site: a non-test account signs in; the statement adds up; ₹1 from GPay, PhonePe and Paytm confirmed with a receipt
- [ ] Patterns mirrored, not reinvented

---
**WAITING FOR CONFIRMATION**: proceed with this plan? (yes / no / modify)
