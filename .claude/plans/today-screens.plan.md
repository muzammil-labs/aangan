# Plan: Today, for residents and the committee (milestone 4)

*Written 21 Oct 2026 from `.claude/prds/aangan-pilot-readiness.prd.md` (milestone 4) and `docs/board-review.md` §6.1–6.2. The founder asked to continue the plan; this is `/ecc:plan` step 4 of [orchestration.md](orchestration.md), built straight after.*

## Outcome
The first screen of each role says what needs the person, in that order, and nothing else competes with it.

- **Resident Today** (`/home`): the amount to pay with its working and overdue state; open polls their flat hasn't voted on; their complaints as progress, not labels; the society this month; the "Ask Aangan" box stays.
- **Committee Today** (top of `/committee`): one "Needs a decision" queue (payments to confirm, expenses waiting for a second approver, overdue complaints, join requests), beside "This month" (collected %, overdue flats, fixed on time %, notice read %).

## Design
- **Two RPCs, one per screen** (migration 0023, forward-only, additive):
  - `public.resident_today(p_society)` → jsonb: `polls` (open, not voted by my flats, with share of flats voted), `tickets` (my open complaints with staff name, ETA, whether staff fixed it), `month` (billed, collected, rate, complaints fixed this month, approved spending this month), `notice` (newest notice and whether I've read it).
  - `public.committee_today(p_society)` → jsonb: each queue is returned only if the caller holds its permission (`payments.confirm`/`billing.manage`, `payments.approve`/`billing.manage`, `tickets.manage`, `members.approve`), with a total and the first 4; `month` stats.
  - Both are `security definer` with `search_path = ''` and refuse non-members.
- **Dues stay on `my_dues`** (already one RPC, built in 1.1): Home runs it in parallel with `resident_today`, so the screen costs two parallel round trips instead of ten queries. `statementView` still decides "To pay", so Home and Dues cannot disagree.
- **Maker-checker is visible:** the expense queue only counts expenses recorded by someone else, because the database refuses a self-approval (0007).
- **Tracker:** Home reuses `trackerState` and `ProgressTracker` from milestone 2.
- **Strings** in `messages/en.ts` and `te.ts` (group `today`).

## Out of scope
Voice ("Speak") and camera entry points on Today, the "Confirm all" bulk action for bank-matched payments, and the weekly committee digest. Each is a later slice.

## Acceptance
- Migration 0023 has PGlite tests: a resident sees only their own society and their own complaints; a voted poll drops off Today; each committee queue appears only for its permission; an expense the caller recorded is not in their approval queue; a non-member is refused.
- `rls.test.ts` still passes (no new tenant table).
- `npx turbo run lint typecheck test build` is green.
- Server time for each screen's data stays under 300 ms at 150 flats: checked with `explain` on the demo seed, indexes already exist for every filter used.
- The matching specs (`docs/specs/ui-ux.md`, `database.md`) are updated in the same change.
