# Plan-Orchestrate Result

*Written 21 Oct 2026 with `/ecc:plan-orchestrate`. Generative only: nothing here has been run. Paste one line at a time, in order, when the step before it is done. Commands carry the `ecc:` prefix this install uses.*

**Plan**: `.claude/prds/aangan-pilot-readiness.prd.md` (Delivery Milestones table)
**Steps**: 8
**Scope**: all
**Emitted**: 7 · **Blocked**: 1

## Steps overview

| # | Title | Tags | Command | Status |
|---|---|---|---|---|
| 1 | Pilot go-live (build track) | db, impl, test | `/ecc:orch-add-feature` | emitted — owner track O1–O8 in [pilot-go-live.plan.md](pilot-go-live.plan.md) comes first and is manual |
| 2 | Complaint resolution loop | db, impl, security, test | `/ecc:orch-add-feature` | emitted |
| 3 | Reach outside the app | plan | `/ecc:plan` | emitted |
| 4 | Today, for residents and the committee | plan | `/ecc:plan` | emitted |
| 5 | The monthly "Aangan Clear" report | plan | `/ecc:plan` | emitted |
| 6 | Payments confirm themselves | plan | `/ecc:plan` | emitted |
| 7 | Telugu, signed off | plan | `/ecc:plan` | emitted |
| 8 | Pilot review | review | `/code-review` | BLOCKED — cannot carry plan scope |

---

## Step 1 — Pilot go-live (build track)

**Intent**: Ship the code half of milestone 1: a second person signs off opening balances, every flat's balance can be checked, the baseline is recorded, and the demo seed signs off correctly. Owner setup (deploys, billing, sign-in, email, the signed committee) is manual and comes first.
**Tags**: db, impl, test
**Command rationale**: The migration makes this `db`. The "creates a concrete deliverable" override for `impl` + `test` applies, so the tests ride in the acceptance criteria instead of routing to `/test-coverage`. The detailed plan is the PRP, so the command gets a path, not a re-plan.

```bash
/ecc:orch-add-feature "[Plan: .claude/prds/aangan-pilot-readiness.prd.md#step-1] Implement the code half of pilot go-live per .claude/PRPs/plans/pilot-setup-trust.plan.md: migration 0018 (opening balances signed off by someone other than the importer; society_baselines table and record_baseline RPC), per-flat balance list with CSV, starting-point form, two setup steps, demo seed signs off as the treasurer; Acceptance: npm test -w @aangan/db green incl. RLS coverage and demo seed; importer's sign-off refused with a plain message; npx turbo run lint typecheck test build green"
```

## Step 2 — Complaint resolution loop

**Intent**: Staff act on a job from a WhatsApp link with no login ("On my way", "Done" with a photo); the resident confirms; AI suggests severity, owner and first reply for the committee to accept or edit.
**Tags**: db, impl, security, test
**Command rationale**: The `impl` + `security` override keeps this as feature work rather than a scan. The signed-link security requirements are carried in the task description so the command's own review weighs them.

```bash
/ecc:orch-add-feature "[Plan: .claude/prds/aangan-pilot-readiness.prd.md#step-2] Implement the complaint resolution loop per .claude/plans/complaint-resolution.multi-plan.md: migration 0019 job_links (hashed 256-bit tokens, service_role-only RPCs, revoked on reassign or close), no-login /j/[token] staff page (On my way + ETA, Done with an after photo or a reason), resident tracker and confirm, AI triage the committee accepts or edits; Security: GET has no side effects, no-store on /j, resident phone never shown; Acceptance: job-link DB tests incl. cross-society refusal pass; assign-to-rating journey passes"
```

## Step 3 — Reach outside the app

**Intent**: Dues reminders and complaint updates reach residents by email, then web push, through one outbox with grouping, digests and quiet hours.
**Tags**: plan
**Command rationale**: No implementation plan exists yet, so `/plan` produces one for approval before any code.

```bash
/ecc:plan "[Plan: .claude/prds/aangan-pilot-readiness.prd.md#step-3] Plan reach outside the app for pilot residents: dues reminders and complaint updates by email first (Resend once the domain exists), then web push; one notification outbox with grouping, a daily digest, quiet hours 10 pm to 7 am except emergencies, per-type preferences; the badge counts only unread items that need action; Acceptance: plan saved in .claude/plans/ and linked from the PRD; no paid channel can run during a trial; mirrors app.notify_profile from migration 0005"
```

## Step 4 — Today, for residents and the committee

**Intent**: Replace Home's card stack with a "what needs me now" feed, and give the committee one queue to clear the week.
**Tags**: plan
**Command rationale**: Needs a plan; the screen designs are already sketched in board-review §6.2.

```bash
/ecc:plan "[Plan: .claude/prds/aangan-pilot-readiness.prd.md#step-4] Plan the Today screens: a resident Today feed replacing Home's card stack (amount to pay with its overdue state, open votes, my complaints' progress, the society this month) and a committee Today queue (payments to confirm, approvals, overdue complaints, join requests), each from one RPC per screen; Acceptance: plan saved in .claude/plans/ and linked from the PRD; follows the board-review section 6.2 sketches; p75 server time under 300 ms for each screen's data"
```

## Step 5 — The monthly "Aangan Clear" report

**Intent**: A one-page monthly report whose numbers equal the ledger, shareable to the WhatsApp group; the referral loop.
**Tags**: plan
**Command rationale**: Needs a plan; it has a fixed deadline (the pilot's first month-end).

```bash
/ecc:plan "[Plan: .claude/prds/aangan-pilot-readiness.prd.md#step-5] Plan the monthly Aangan Clear report: one page per month (collected, spent by category, outstanding, complaints closed on time) as a PDF and a shareable image in English and Telugu, with every number computed in code from the ledger, never by the model; Acceptance: plan saved in .claude/plans/ and linked from the PRD; report totals provably equal ledger totals; the first report is ready before the pilot's first month-end"
```

## Step 6 — Payments confirm themselves

**Intent**: A UPI screenshot fills in the UTR and warns when the payee isn't the society.
**Tags**: plan
**Command rationale**: Needs a plan; it's an AI feature, so the `aangan-ai-feature` rules are carried in.

```bash
/ecc:plan "[Plan: .claude/prds/aangan-pilot-readiness.prd.md#step-6] Plan the UPI payment screenshot reader: a resident's screenshot prefills UTR, amount, date and payee UPI ID, and warns when the payee is not the society's UPI ID; follows the aangan-ai-feature skill (no-AI path, allowance kind, evaluation set, privacy-notice line); Acceptance: plan saved in .claude/plans/ and linked from the PRD; evaluation target at least 98% exact UTR on 50 screenshots; runs only on Gemini's paid tier"
```

## Step 7 — Telugu, signed off

**Intent**: Every resident screen in reviewed Telugu, and Telugu voice complaints. Blocked on a reviewer.
**Tags**: plan
**Command rationale**: Needs a plan, and a named reviewer before any build.

```bash
/ecc:plan "[Plan: .claude/prds/aangan-pilot-readiness.prd.md#step-7] Plan Telugu sign-off: every resident screen moved to the message catalogs with reviewed Telugu (drafts first, then a native reviewer from the pilot society), plus Telugu voice complaints that become correct English complaints; Acceptance: plan saved in .claude/plans/ and linked from the PRD; no user-facing string outside the catalogs on resident screens; the reviewer is named before any build starts"
```

## Step 8 — Pilot review (blocked)

**Intent**: At day 30, each pilot's numbers decide what comes next; re-check the order of steps 2–7 at pilot day 14.
**Tags**: review
**Command rationale**: "Review" routes to `/code-review`, which takes only a PR number or URL and can't carry this step. This is the founder's business review, not a code review.

```text
BLOCKED — /code-review cannot carry plan scope; run manually if wanted: /code-review
```

---

## Batch execution

Paste in order. Steps 3–7 only write plans, so they can run any time. Steps 1 and 2 write code: run each after its plan is approved, and step 1 only after owner track O1–O3 (deploys unblocked, 0017 on production).

```bash
/ecc:orch-add-feature "[Plan: .claude/prds/aangan-pilot-readiness.prd.md#step-1] Implement the code half of pilot go-live per .claude/PRPs/plans/pilot-setup-trust.plan.md: migration 0018 (opening balances signed off by someone other than the importer; society_baselines table and record_baseline RPC), per-flat balance list with CSV, starting-point form, two setup steps, demo seed signs off as the treasurer; Acceptance: npm test -w @aangan/db green incl. RLS coverage and demo seed; importer's sign-off refused with a plain message; npx turbo run lint typecheck test build green"
/ecc:orch-add-feature "[Plan: .claude/prds/aangan-pilot-readiness.prd.md#step-2] Implement the complaint resolution loop per .claude/plans/complaint-resolution.multi-plan.md: migration 0019 job_links (hashed 256-bit tokens, service_role-only RPCs, revoked on reassign or close), no-login /j/[token] staff page (On my way + ETA, Done with an after photo or a reason), resident tracker and confirm, AI triage the committee accepts or edits; Security: GET has no side effects, no-store on /j, resident phone never shown; Acceptance: job-link DB tests incl. cross-society refusal pass; assign-to-rating journey passes"
/ecc:plan "[Plan: .claude/prds/aangan-pilot-readiness.prd.md#step-3] Plan reach outside the app for pilot residents: dues reminders and complaint updates by email first (Resend once the domain exists), then web push; one notification outbox with grouping, a daily digest, quiet hours 10 pm to 7 am except emergencies, per-type preferences; the badge counts only unread items that need action; Acceptance: plan saved in .claude/plans/ and linked from the PRD; no paid channel can run during a trial; mirrors app.notify_profile from migration 0005"
/ecc:plan "[Plan: .claude/prds/aangan-pilot-readiness.prd.md#step-4] Plan the Today screens: a resident Today feed replacing Home's card stack (amount to pay with its overdue state, open votes, my complaints' progress, the society this month) and a committee Today queue (payments to confirm, approvals, overdue complaints, join requests), each from one RPC per screen; Acceptance: plan saved in .claude/plans/ and linked from the PRD; follows the board-review section 6.2 sketches; p75 server time under 300 ms for each screen's data"
/ecc:plan "[Plan: .claude/prds/aangan-pilot-readiness.prd.md#step-5] Plan the monthly Aangan Clear report: one page per month (collected, spent by category, outstanding, complaints closed on time) as a PDF and a shareable image in English and Telugu, with every number computed in code from the ledger, never by the model; Acceptance: plan saved in .claude/plans/ and linked from the PRD; report totals provably equal ledger totals; the first report is ready before the pilot's first month-end"
/ecc:plan "[Plan: .claude/prds/aangan-pilot-readiness.prd.md#step-6] Plan the UPI payment screenshot reader: a resident's screenshot prefills UTR, amount, date and payee UPI ID, and warns when the payee is not the society's UPI ID; follows the aangan-ai-feature skill (no-AI path, allowance kind, evaluation set, privacy-notice line); Acceptance: plan saved in .claude/plans/ and linked from the PRD; evaluation target at least 98% exact UTR on 50 screenshots; runs only on Gemini's paid tier"
/ecc:plan "[Plan: .claude/prds/aangan-pilot-readiness.prd.md#step-7] Plan Telugu sign-off: every resident screen moved to the message catalogs with reviewed Telugu (drafts first, then a native reviewer from the pilot society), plus Telugu voice complaints that become correct English complaints; Acceptance: plan saved in .claude/plans/ and linked from the PRD; no user-facing string outside the catalogs on resident screens; the reviewer is named before any build starts"
```

## Self-check
- [x] Every command is from the catalogue (namespaced `ecc:` for this install); no `/orchestrate`.
- [x] Every emitted description starts with `[Plan: …#step-n]`, has 1–3 acceptance items, is one line, and is 460–590 characters (measured). There are no `Out of scope:` clauses, because the PRD declares out-of-scope items for the whole PRD, not per step.
- [x] No invented flags; nothing asks for secrets, destructive operations or data export.
- [x] Step 8 is blocked and left out of the batch; the counts match (7 emitted, 1 blocked).
