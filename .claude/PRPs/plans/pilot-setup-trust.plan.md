# Plan: Pilot setup you can trust (balances checked by a second person, baseline recorded)

*Written 21 Oct 2026 with `/ecc:prp-plan`. The self-contained build plan for the code half of [pilot-go-live.plan.md](../../plans/pilot-go-live.plan.md) (Tasks 1–3, plus the seed fix found while writing this). Snippets were copied from `main` at `3d8b453`; re-check line numbers if `main` has moved.*

## Summary
Before a real society goes live:
- The committee checks every flat's imported opening balance, one flat at a time.
- A second person signs the balances off, enforced by the database.
- The committee records where it started from (its last 3 months of collections and complaint fix times), so the pilot can be measured.

One migration (0018), three committee screens and one seed fix.

## User Story
As a **society treasurer**, I want to check each flat's opening balance and have someone other than the importer sign it off, so that no resident's first statement shows money they don't owe.
As the **founder**, I want each pilot's starting numbers recorded in the product, so that day-30 results can be compared with day 0.

## Problem → Solution
- **Balances.** Today the overview shows one banner, "N flats, net ₹X due", and a single *Sign off* button that the importer can press; any error is swallowed. Next: Committee → Flats lists every flat's balance and offers a CSV for checking, and the database refuses a sign-off by the person who imported the balances, with a plain message.
- **Baseline.** Today it isn't recorded anywhere. Next: a committee form stores the baseline, and a setup step shows until it exists.

## Metadata
- **Complexity**: Medium
- **Source PRD**: `.claude/prds/aangan-pilot-readiness.prd.md`
- **PRD Phase**: Milestone 1, Pilot go-live (build track)
- **Estimated Files**: 14

---

## UX Design

### Before
```
Committee overview
┌ Opening balances need sign-off ─────────────────────┐
│ 37 flats, net ₹1,08,000 due. Check them against     │
│ your records; after sign-off they're locked. [Sign off]
└─────────────────────────────────────────────────────┘
Committee → Flats: a grid of flat numbers and areas only.
```

### After
```
Committee overview
┌ Opening balances need sign-off ─────────────────────┐
│ 37 flats: 31 owe ₹1,14,500 · 6 in advance ₹6,500.   │
│ [Check flat by flat →]                              │
│ Imported by Asha. Someone else on the committee     │
│ signs off.                              [Sign off]  │
└─────────────────────────────────────────────────────┘
Get your society ready: … ✓ Add your flats · ○ Check every flat's
opening balance · ○ Record where you're starting from · …

Committee → Flats → Opening balances
Flat   Owner        Opening balance   As of
A-101  Ravi K.      ₹3,000 due        30 Sep
A-102  —            ₹500 in advance   30 Sep
…                                   Net ₹1,08,000 due
[Download for checking (CSV)]

Committee → Starting point (new)
Last 3 months: bills raised [ ] · paid by the due date [ ]
Complaints raised [ ] · median days to fix [ ]
Where these numbers came from [                    ]   [Save]
```

### Interaction Changes
| Touchpoint | Before | After | Notes |
|---|---|---|---|
| Sign off (importer) | Succeeds silently | "You imported these balances, so someone else on the committee signs them off." | Enforced in SQL, not only the UI |
| Sign off (other committee member with `billing.manage`) | Succeeds silently | Succeeds; banner disappears | Unchanged RPC signature |
| Flats page | Number + area | + opening balance per flat, net total, CSV | Only with `billing.manage` |
| Setup checklist | 6 steps | 8 steps (balances checked; starting point) | Hides itself when all are done, as today |
| Starting point | — | New committee page | `billing.manage` only; residents never see it |

---

## Mandatory Reading

| Priority | File | Lines | Why |
|---|---|---|---|
| P0 | `packages/db/migrations/0002_society_setup.sql` | 35–64, 98–111, 216–295, 346–355 | The table, lock trigger, policies, `import_units` (sets `imported_by`), `sign_off_opening_balances`, the revoke/grant block |
| P0 | `packages/db/seed/demo-society.sql` | 98–107 | **The president imports *and* signs off.** That breaks under the new rule; fix in Task 2 |
| P0 | `packages/db/tests/society-setup.test.ts` | 1–21, 108–145 | Test harness shape, the `rows` fixture, the existing sign-off test |
| P1 | `packages/db/migrations/0016_ai_usage.sql` | 1–60 | Newest migration style: header comment, table, RLS, security-definer RPC, revoke/grant |
| P1 | `apps/web/app/(app)/committee/page.tsx` | 30–90, 256–270 | Parallel data load, `steps`, the sign-off banner |
| P1 | `apps/web/app/(app)/committee/actions.ts` | 1–29 | `requireCommittee`, `can(...)`, `signOffBalances` (silent failure) |
| P1 | `apps/web/app/(app)/polls/actions.ts` + `polls/vote-form.tsx` | 1–29, 45–68; all | `{ ok?, message? }` state, error-code map, `useActionState` form |
| P2 | `apps/web/app/(app)/committee/dues/export/route.ts` | all | CSV route: permission check, `toCsv`, headers |
| P2 | `apps/web/app/(app)/committee/flats/page.tsx` | all | Where the per-flat list goes |
| P2 | `packages/db/tests/rls.test.ts` | 7–14, 66–75 | `TENANT_TABLES` + the cross-society leak loop |
| P2 | `apps/web/lib/i18n.ts`, `lib/i18n-server.ts`, `messages/en.ts:50` | — | `getT()`; catalog shape; Telugu file header says "draft" |

## External Documentation
No outside research needed: the feature uses established internal patterns. One Postgres fact relied on: `alter table … add constraint … check (…) not valid` skips existing rows and checks every later insert/update (PostgreSQL ≥ 9.2; PGlite runs PG 17).

---

## Patterns to Mirror

### NAMING_CONVENTION
```sql
-- SOURCE: packages/db/migrations/0002_society_setup.sql:279-293
create function public.sign_off_opening_balances(p_society uuid)
returns int
language plpgsql security definer set search_path = ''
as $$
declare n int;
begin
  if not app.has_permission(p_society, 'billing.manage') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.opening_balances
     set signed_off_by = (select auth.uid()), signed_off_at = now()
   where society_id = p_society and signed_off_at is null;
  get diagnostics n = row_count;
  return n;
end
$$;
```

### MAKER_CHECKER (table-level)
```sql
-- SOURCE: packages/db/migrations/0007_expenses_transparency.sql:22
  check (decided_by is null or decided_by <> recorded_by)
```

### ERROR_HANDLING (server action → plain sentence)
```ts
// SOURCE: apps/web/app/(app)/polls/actions.ts:45-67
const VOTE_ERRORS: Record<string, string> = {
  already_voted: "Your flat has already voted.",
  ...
};
  if (error) {
    const key = Object.keys(VOTE_ERRORS).find((k) => error.message.includes(k));
    return { message: key ? VOTE_ERRORS[key] : "Couldn't record your vote. Try again." };
  }
  revalidatePath("/polls");
  return { ok: true };
```

### FORM_PATTERN
```tsx
// SOURCE: apps/web/app/(app)/polls/vote-form.tsx:1-10, 22
"use client";
import { useActionState } from "react";
import { Alert, Button } from "@aangan/ui";
import { castVote, type PollState } from "./actions";
  const [state, action, pending] = useActionState<PollState, FormData>(castVote, {});
  ...
      {state.message && <Alert variant="error">{state.message}</Alert>}
```

### CSV_ROUTE
```ts
// SOURCE: apps/web/app/(app)/committee/dues/export/route.ts:1-27
import { toCsv } from "@aangan/core";
import { requireCommittee } from "@/lib/committee";
export const dynamic = "force-dynamic";
export async function GET() {
  const { supabase, society, can } = await requireCommittee();
  if (!can("billing.manage") && !can("payments.confirm")) return new Response("Not allowed", { status: 403 });
  ...
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="dues-${day}.csv"`, "Cache-Control": "no-store" } });
}
```

### SETUP_STEP
```ts
// SOURCE: apps/web/app/(app)/committee/page.tsx:81-88
  const steps = [
    { key: "flats", title: "Add your flats", body: "Upload the flat list …", href: "/committee/flats", done: unitCount > 0 },
    ...
  ];
```

### LOGGING_PATTERN
No application logger exists. Committee changes reach the activity log through `app.audit_row()` triggers (`0002_society_setup.sql:52` puts one on `opening_balances`). Add the same trigger to the new table; add no `console.log`.

### TEST_STRUCTURE
```ts
// SOURCE: packages/db/tests/society-setup.test.ts:1-21, 131-135
let db: PGlite;
beforeEach(async () => { db = await createTestDb(); await seed(db); });
const rpc = <T = unknown>(user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query<T>(sql, params)).rows);
  await expect(rpc(ids.resA, "select public.sign_off_opening_balances($1)", [ids.societyA])).rejects.toThrow(/not_allowed/);
```
Fixture people (`packages/db/tests/fixtures.ts:14-16`): `presA` (president, has `billing.manage`), `treasA` (treasurer, `billing.manage`), `resA` (resident).

---

## Files to Change

| File | Action | Justification |
|---|---|---|
| `packages/db/migrations/0018_pilot_readiness.sql` | CREATE | Second-person sign-off; `society_baselines`; `record_baseline()` |
| `packages/db/seed/demo-society.sql` | UPDATE | Sign off as the treasurer, not the importing president |
| `packages/db/tests/society-setup.test.ts` | UPDATE | Importer refused (`same_person`); treasurer succeeds; mixed importers |
| `packages/db/tests/baselines.test.ts` | CREATE | Permissions, ranges, isolation |
| `packages/db/tests/rls.test.ts` | UPDATE | `society_baselines` in `TENANT_TABLES` |
| `apps/web/app/(app)/committee/actions.ts` | UPDATE | `signOffBalances` returns a message; new `recordBaseline` |
| `apps/web/app/(app)/committee/sign-off-form.tsx` | CREATE | `useActionState` form so the refusal is shown |
| `apps/web/app/(app)/committee/page.tsx` | UPDATE | Banner wording, link, importer name, two setup steps |
| `apps/web/app/(app)/committee/flats/page.tsx` | UPDATE | Per-flat balance list for `billing.manage` |
| `apps/web/app/(app)/committee/flats/balances/route.ts` | CREATE | CSV for checking |
| `apps/web/app/(app)/committee/baseline/page.tsx` + `baseline-form.tsx` | CREATE | Starting-point form |
| `apps/web/messages/en.ts`, `te.ts` | UPDATE | New strings under `committee.setup.*` (Telugu draft) |
| `apps/web/e2e/journeys/committee-setup.e2e.ts` | CREATE | Journey |
| `docs/specs/database.md`, `docs/specs/payments.md`, `docs/runbooks/first-signup.md` | UPDATE | Behaviour + go-live order |

## NOT Building
- A per-flat edit screen for balances: re-import the sheet, as today.
- Partial sign-off (some flats now, some later): all outstanding rows are signed off together, as today.
- Computing the baseline automatically from imported history: it's typed in, with a source note.
- A pilot scorecard comparing day 30 with the baseline: that's PRD milestone 8.
- Moving the rest of the committee screens to the catalogs: only the new strings.

---

## Step-by-Step Tasks

### Task 1: Migration 0018: second-person sign-off
- **ACTION**: Create `packages/db/migrations/0018_pilot_readiness.sql` with a header comment in the style of `0016:1-3`.
- **IMPLEMENT**:
  ```sql
  alter table public.opening_balances
    add constraint opening_balances_second_person
    check (signed_off_by is null or signed_off_by is distinct from imported_by) not valid;

  create or replace function public.sign_off_opening_balances(p_society uuid)
  returns int language plpgsql security definer set search_path = '' as $$
  declare v_uid uuid := (select auth.uid()); n int;
  begin
    if not app.has_permission(p_society, 'billing.manage') then
      raise exception 'not_allowed' using errcode = '42501';
    end if;
    -- Maker-checker: whoever imported a balance can't be the one who signs it off.
    if exists (select 1 from public.opening_balances
                where society_id = p_society and signed_off_at is null and imported_by = v_uid) then
      raise exception 'same_person' using errcode = 'P0001';
    end if;
    update public.opening_balances set signed_off_by = v_uid, signed_off_at = now()
     where society_id = p_society and signed_off_at is null;
    get diagnostics n = row_count;
    return n;
  end $$;
  ```
  Keep the signature `(uuid) returns int`: the live code calls it unchanged (CLAUDE.md: migrations stay compatible with live code). `create or replace` keeps existing grants; restate the revoke/grant block from `0002:346-355` for this one function anyway, so the migration reads on its own.
- **MIRROR**: NAMING_CONVENTION, MAKER_CHECKER.
- **GOTCHA**:
  - `post_opening_balance()` (0004:181, replaced in 0017:197) posts the ledger on that update. Don't touch it.
  - `import_units` overwrites `imported_by` with the latest importer on re-import (0002:268), so whoever imported last is the one blocked. That's the intended behaviour.
  - `imported_by` can be null for old rows; `is distinct from` lets a null importer through.
- **VALIDATE**: `npm test -w @aangan/db -- society-setup`.

### Task 2: Fix the demo seed
- **ACTION**: In `packages/db/seed/demo-society.sql:105-106`, sign off as the treasurer.
- **IMPLEMENT**: Change `perform pg_temp.act_as(p_president); perform public.sign_off_opening_balances(v_soc);` to `act_as(p_treasurer)`. The next line already switches to the treasurer, so check the order still reads right. Update the comment at line 98 ("signed off by the treasurer").
- **GOTCHA**: The seed is not a migration, so it can be edited. `demo-seed.test.ts` runs it, so it fails until this is done.
- **VALIDATE**: `npm test -w @aangan/db -- demo-seed`.

### Task 3: Migration 0018: the baseline
- **ACTION**: Same migration file: table, RLS, audit trigger, RPC.
- **IMPLEMENT**:
  ```sql
  -- Where a society started from, typed in by the committee at onboarding, so pilot results can be compared.
  create table public.society_baselines (
    id uuid primary key default gen_random_uuid(),
    society_id uuid not null unique references public.societies (id) on delete cascade,
    period_start date not null,
    period_end date not null check (period_end > period_start and period_end - period_start <= 186),
    invoices_raised int not null check (invoices_raised between 0 and 100000),
    paid_by_due_date int not null check (paid_by_due_date between 0 and 100000),
    complaints_raised int check (complaints_raised between 0 and 100000),
    median_days_to_fix numeric(5,1) check (median_days_to_fix between 0 and 365),
    source text not null check (char_length(source) between 3 and 300),
    recorded_by uuid references public.profiles (id),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    check (paid_by_due_date <= invoices_raised)
  );
  create index society_baselines_recorded_by_idx on public.society_baselines (recorded_by);
  create trigger society_baselines_updated_at before update on public.society_baselines for each row execute function app.set_updated_at();
  create trigger society_baselines_audit after insert or update or delete on public.society_baselines for each row execute function app.audit_row();
  alter table public.society_baselines enable row level security;
  create policy society_baselines_select on public.society_baselines for select to authenticated
    using (app.has_permission(society_id, 'billing.manage'));
  grant select on public.society_baselines to authenticated;
  grant all on public.society_baselines to service_role;

  create function public.record_baseline(p_society uuid, p_start date, p_end date, p_invoices int, p_paid int,
                                         p_complaints int, p_median_days numeric, p_source text)
  returns void language plpgsql security definer set search_path = '' as $$
  begin
    if not app.has_permission(p_society, 'billing.manage') then
      raise exception 'not_allowed' using errcode = '42501';
    end if;
    insert into public.society_baselines (society_id, period_start, period_end, invoices_raised, paid_by_due_date,
                                          complaints_raised, median_days_to_fix, source, recorded_by)
    values (p_society, p_start, p_end, p_invoices, p_paid, p_complaints, p_median_days, trim(p_source), (select auth.uid()))
    on conflict (society_id) do update set period_start = excluded.period_start, period_end = excluded.period_end,
      invoices_raised = excluded.invoices_raised, paid_by_due_date = excluded.paid_by_due_date,
      complaints_raised = excluded.complaints_raised, median_days_to_fix = excluded.median_days_to_fix,
      source = excluded.source, recorded_by = excluded.recorded_by;
  end $$;
  revoke execute on function public.record_baseline(uuid, date, date, int, int, int, numeric, text) from public, anon;
  grant execute on function public.record_baseline(uuid, date, date, int, int, int, numeric, text) to authenticated, service_role;
  ```
- **MIRROR**: `0016_ai_usage.sql` (writes only through the RPC; no insert policy); the audit trigger as in `0002:52`.
- **GOTCHA**:
  - Add `society_baselines` to `TENANT_TABLES` (`rls.test.ts:9`), or the coverage test fails.
  - The constraint violations come back as `23514` with the constraint name, so map `check` failures to one message in the action.
- **VALIDATE**: `npm test -w @aangan/db` (all, because of the RLS coverage test).

### Task 4: Database tests
- **ACTION**: Update `society-setup.test.ts` (the "flat import and opening balances" block) and create `baselines.test.ts`.
- **IMPLEMENT**:
  - **Sign-off:**
    - `presA` imports, then `presA`'s sign-off rejects `/same_person/`.
    - `treasA` signs off and gets `2`; a re-import reports `balances_locked: 2`.
    - Mixed: `presA` imports row 1 and `treasA` imports row 2, so both are refused until a third person (add a `secretary`-style fixture via `pending_role_grants`, or assert both refusals and stop there).
    - The existing test at :131 already uses `treasA`, so it should still pass unchanged. Confirm.
  - **Baselines:**
    - `resA` gets `not_allowed`; `presB` gets `not_allowed` for society A.
    - `treasA` records a baseline and reads it back; a second call updates it in place (one row).
    - `paid > invoices` is rejected; a period over 186 days is rejected.
    - `resA` selects 0 rows.
- **MIRROR**: TEST_STRUCTURE.
- **VALIDATE**: `npm test -w @aangan/db`.

### Task 5: Server actions
- **ACTION**: In `apps/web/app/(app)/committee/actions.ts`, change `signOffBalances` to `(_prev: SetupState, formData: FormData): Promise<SetupState>` and add `recordBaseline`.
- **IMPLEMENT**:
  ```ts
  export type SetupState = { ok?: boolean; message?: string };
  const SETUP_ERRORS: Record<string, string> = {
    same_person: "You imported these balances, so someone else on the committee signs them off.",
    not_allowed: "Only the treasurer or president can do this.",
    check: "Those numbers don't add up. Paid on time can't be more than bills raised, and the period is at most 6 months.",
  };
  ```
  `recordBaseline` validates in TypeScript first (whole numbers, dates, source of 3–300 characters), in the same style as `createPoll` (`polls/actions.ts:14-28`). Then it calls `supabase.rpc("record_baseline", {...})`, maps errors, and runs `revalidatePath("/committee")` plus `revalidatePath("/committee/baseline")`.
- **MIRROR**: ERROR_HANDLING.
- **IMPORTS**: `requireCommittee` from `@/lib/committee` (already imported).
- **GOTCHA**: The overview page imports `signOffBalances` and uses it as `<form action={signOffBalances}>`. That stops type-checking once the signature changes, so replace it with the new `SignOffForm` (Task 6).
- **VALIDATE**: `npm run typecheck`.

### Task 6: Overview banner and setup steps
- **ACTION**: Create `committee/sign-off-form.tsx` (a client form with `useActionState`, showing `Alert` on a message). In `committee/page.tsx`:
  - Select `amount_paise, signed_off_at, imported_by` in the balances query, and add a `society_baselines` count (only with `billing.manage`).
  - Rewrite the banner text: flats that owe and their total, flats in advance and their total, a "Check flat by flat" link to `/committee/flats#balances`, and the importer's name. The importer's name comes from one `profiles` lookup by id.
  - Add two steps after `flats`:
    - `{ key: "balances", title: "Check every flat's opening balance", href: "/committee/flats#balances", done: unitCount > 0 && unsigned.length === 0 }`
    - `{ key: "baseline", title: "Record where you're starting from", href: "/committee/baseline", done: baselineCount > 0 }`
- **MIRROR**: FORM_PATTERN, SETUP_STEP; amounts with `formatRupees` from `@aangan/core`.
- **GOTCHA**: Keep the banner's marigold tokens (`border-marigold/40 bg-marigold-soft text-marigold-strong`); no raw hex.
- **VALIDATE**: `npm run typecheck && npm run lint`.

### Task 7: Per-flat list and CSV
- **ACTION**: On `committee/flats/page.tsx`, when `can("billing.manage")`, add a `<section id="balances">` table: Flat, Owner (first `unit_contacts.name`), Opening balance ("₹3,000 due" / "₹500 in advance" / "—"), As of, and Signed off (✓ and the date). End with a net-total row and a "Download for checking" link. Create `committee/flats/balances/route.ts` returning a CSV with the columns Flat, Owner, Opening balance (INR, positive = due), As of, Signed off.
- **MIRROR**: CSV_ROUTE (permission is `billing.manage` only); sort with `flatLabel` as `flats/page.tsx:19-21` does.
- **GOTCHA**:
  - `amount_paise` is a `bigint`, which can arrive as a string, so wrap it in `Number()` as `committee/page.tsx:74` does.
  - Format negative amounts as "in advance", never as "-₹500".
- **VALIDATE**: the journey (Task 9) plus a manual check at 360 px: the table scrolls inside its card, and the page itself doesn't scroll sideways.

### Task 8: Starting-point page
- **ACTION**: Create `committee/baseline/page.tsx` (server; `requireCommittee`; redirect or show "Only the treasurer or president…" without `billing.manage`; prefill from the existing row) and `baseline-form.tsx` (client; labelled inputs, `inputMode="numeric"`, 44 px targets, one primary *Save*). Add it to `CommitteeTabs` only if the tabs have room at 360 px; otherwise reach it from the setup step only.
- **MIRROR**: FORM_PATTERN; strings through `getT()` from `@/lib/i18n-server` under `committee.setup.*`; add English to `messages/en.ts` and a Telugu draft to `te.ts`.
- **VALIDATE**: `npm run typecheck`; check the quality bar at 360 and 1440 px.

### Task 9: Journey
- **ACTION**: Create `apps/web/e2e/journeys/committee-setup.e2e.ts`:
  - `needsDemoSociety()`; `signIn(page, "president")`.
  - Go to `/committee/flats`; expect the `#balances` table to show "due" rows from the seed.
  - Go to `/committee/baseline`; fill it in and save; expect the setup step to be ticked on `/committee`.
  - `trackErrors(page)` should be empty.
- **MIRROR**: `apps/web/e2e/journeys/committee-overview.e2e.ts`; `aangan-journey-test` skill.
- **GOTCHA**: The demo seed has already signed off its balances (after Task 2, by the treasurer), so the *refusal* path is covered by the database test, not the journey.
- **VALIDATE**: `npm run test:journeys -w @aangan/web` (local; it skips in CI without a test database).

### Task 10: Docs
- **ACTION**:
  - `docs/specs/database.md` (opening_balances: the second-person rule; the new table).
  - `docs/specs/payments.md` §2 step 3 ("someone other than the importer signs off").
  - `docs/runbooks/first-signup.md` (the go-live order from the /plan, and the baseline request at signing).
- **VALIDATE**: links resolve.

---

## Testing Strategy

### Unit Tests

| Test | Input | Expected Output | Edge Case? |
|---|---|---|---|
| Importer can't sign off | presA imports, presA signs | `same_person` | No |
| Other manager signs off | presA imports, treasA signs | 2 rows signed; ledger posted | No |
| Resident can't sign off | resA signs | `not_allowed` | Yes |
| Re-import after sign-off | presA re-imports | `balances_locked: 2` | Yes |
| Baseline recorded once, updated in place | treasA × 2 | one row, latest values | Yes |
| Paid > raised | 10 raised, 11 paid | rejected (check) | Yes |
| Resident reads baseline | resA select | 0 rows | Yes |
| Other society | presB → society A | `not_allowed`; isolation loop passes | Yes |

### Edge Cases Checklist
- [x] Empty input (no balances imported: the step counts as done once flats exist and nothing is unsigned)
- [x] Maximum size input (5,000-row import limit unchanged; period ≤ 186 days)
- [x] Invalid types (TypeScript validation + SQL checks)
- [x] Concurrent access (sign-off is a single `update`; the second call signs 0 rows)
- [ ] Network failure (n/a: a server action resubmits)
- [x] Permission denied (resident, other society, importer)

---

## Validation Commands

### Static Analysis
```bash
npm run typecheck && npm run lint
```
EXPECT: no errors.

### Unit + database tests
```bash
npm test -w @aangan/db
```
EXPECT: everything passes, including `rls.test.ts` coverage and `demo-seed.test.ts`.

### Full suite (what CI runs)
```bash
npx turbo run lint typecheck test build
```
EXPECT: green. Read the turbo summary, and don't pipe it through `grep` (CLAUDE.md).

### Database validation
"Apply database migrations" workflow → **staging**, dry run (expect `Pending: 0018_pilot_readiness.sql`), then apply. After the journeys pass, do the same for **production**, before merging.

### Browser validation
```bash
npm run dev   # then sign in as the demo president, treasurer and resident
npm run test:journeys -w @aangan/web
```

### Manual validation
- [ ] As the president who imported: *Sign off* shows the "someone else" message, and nothing is locked.
- [ ] As the treasurer: *Sign off* works, the banner disappears, and the step is ticked.
- [ ] The CSV opens in Excel with ₹ amounts as numbers.
- [ ] Starting-point form: bad numbers give a plain message; saving ticks the step.
- [ ] 360 px: no sideways page scroll; every target is ≥ 44 px.

---

## Acceptance Criteria
- [ ] All tasks completed
- [ ] All validation commands pass
- [ ] Tests written and passing
- [ ] No type errors
- [ ] No lint errors
- [ ] Matches the UX design

## Completion Checklist
- [ ] Code follows the discovered patterns
- [ ] Error handling matches the codebase style (no silent failures left in the touched actions)
- [ ] Logging: audit trigger only
- [ ] Tests follow the test patterns
- [ ] No hard-coded values (no domain, no raw hex)
- [ ] Specs and runbook updated in the same change
- [ ] No scope added beyond NOT Building
- [ ] Self-contained: no questions needed during implementation

## Risks
| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Production has a self-signed-off row, so a plain `check` would fail | Low | Medium | `not valid`; validate later with `alter table … validate constraint` after a query shows no such row |
| 0018 goes live before the code | Medium | Low | The old UI's sign-off silently does nothing for the importer: no wrong data, just a confused click. Release order keeps the window minutes long |
| A one-person committee can't sign off | Low | Medium | Deliberate (improvement-ideas D); the runbook says the president and treasurer both need accounts |
| The Telugu draft for the new strings is unreviewed | Medium | Low | Committee screens, marked draft; milestone 7 signs off |

## Notes
- The council of 21 Oct asked for "a signed-off balance for every flat". The database already locks balances after sign-off (0002:54); what was missing was *seeing* every flat and *a second person*. Both are added here.
- `lib/photos.ts` and `lib/compress-photo.ts` exist for milestone 2's staff photos. They're not needed here.
- Confidence for single-pass implementation: **8/10**. The unknowns are the exact markup of the flats page at 360 px and whether `CommitteeTabs` has room for one more tab.
