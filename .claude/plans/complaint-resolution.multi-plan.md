# Implementation Plan: Complaints that get fixed (PRD milestone 2)

*Written 21 Oct 2026 with `/ecc:multi-plan`. Source: [PRD milestone 2](../prds/aangan-pilot-readiness.prd.md). Planning only; no code is written until the founder approves, and milestone 1 ships first.*

> **How this was made, honestly.** `/ecc:multi-plan` is meant to send the requirement to two outside models: Codex for the backend and Gemini/Antigravity for the frontend. Neither could run here: the `ccg-workflow` runtime, `codeagent-wrapper`, the role prompts, the `codex`/`antigravity`/`gemini` command-line tools and their credentials are all missing (checked 21 Oct). Installing them would also send this repository to OpenAI and Google, which is the owner's call. So the two analyses below come from **two independent Claude analysts** with the same split of roles. Each got the requirement and the code facts, with no opinions attached. That keeps the two-lens structure and the cross-check, but it is **not a cross-model review**. Re-run with real backends once the runtime is set up if you want that.
>
> Saved under `.claude/plans/` rather than the command's default `.claude/plan/`, so the project has one plans folder.

### Task Type
- [ ] Frontend
- [ ] Backend
- [x] Fullstack (database + signed links + three screens + AI triage)

### Technical Solution

**Consensus (both analysts):**
- A no-login job page at `/j/[token]`, outside `(app)`, with one primary action per step: "On my way" (ETA chips) → "Done — take a photo".
- Random 256-bit tokens; only `sha256(token)` is stored, in a new `job_links` table. Every action is a POST, because WhatsApp's link-preview bot fetches the URL with GET.
- A link dies on reassignment, on closure, when the staff member is deactivated, or after 7 days.
- The resident gets a six-step tracker (Reported → Seen → Assigned → On the way → Fixed → You confirm) with before/after photos, and confirms with a rating or reopens.
- The committee gets an AI suggestion card (severity, safety flag, suggested person, first reply). Accepting or editing it calls the existing `update_ticket` / `comment_ticket`, and the decision is recorded for the ≥70% metric. AI never acts alone.
- The committee shares the job with "Send on WhatsApp" (a `wa.me` link with prefilled text) when the staff member's phone is saved, and "Copy link" otherwise.

**Where they disagreed, and the call:**

| Question | Backend view | Frontend view | Decision |
|---|---|---|---|
| "Done" without a photo | Refuse unless there's an after photo | Allow it behind a second step with a reason chip | **Photo or reason.** The database requires an after photo *or* a `no_photo_reason` (couldn't take one / fix not visible); the committee sees it flagged, and it counts against the 80% metric. This keeps the metric honest without stranding staff. |
| Calling from the staff page | Staff never see the resident's name or phone | "Call resident" `tel:` link | **Call the committee, not the resident.** Residents' numbers stay private (DPDP); the resident tracker's "Call" (to staff) shows only if the committee turns it on. |
| Staff page language | — | `staff.preferred_lang` with te/hi/ur/en | **en and te now**: a column that accepts `hi`/`ur` later. Hindi and Urdu are out of PRD scope until Telugu is signed off. |
| AI translation of the complaint title for staff | — | Store a translated title | **Deferred.** It sends resident text to a model for every job. The staff page shows the category pictogram and label from the catalog in the staff member's language, with the title as written. Revisit once Gemini billing is on. |
| Flaky uploads | Idempotent "Done" | IndexedDB upload queue with retry | **An idempotency key and client retry now**; the IndexedDB queue only if the pilot shows lost photos. |
| Read-aloud (VoiceButton) | — | SpeechSynthesis on each step | **Deferred.** Telugu text-to-speech support on budget Android is uneven; pictograms and words come first. |
| Auto-close an unconfirmed fix | Open question for the owner | Close after 72 h, after a warning | **Owner decision (below).** It changes the fix-time and rating metrics. |
| Rate limiting | Per-link caps (20 actions, 6 uploads) and a per-IP throttle | — | **Per-link caps in the database now.** A per-IP throttle waits for Upstash (board-review §12.5). |

### Implementation Steps
1. **Migration 0019** (0018 is milestone 1's).
   - Tables: `job_links` (with RLS; `token_hash` is never granted to `authenticated`) and `ticket_ai_suggestions`.
   - `tickets.eta_at` and `tickets.first_resolved_at`. The second is needed because `update_ticket` nulls `resolved_at` on reopen.
   - `staff.preferred_lang`; `ticket_events.actor_staff_id` / `job_link_id` with `check (actor_id is null or actor_staff_id is null)`; the same columns on `ticket_media`.
   - New event kinds: `on_my_way`, `link_issued`, `link_revoked`, `ai_suggested`.
   - Deliverable: the migration, plus the two new tables in `rls.test.ts`.
2. **Link RPCs.**
   - `issue_job_link(p_ticket, p_hash)`: needs `tickets.manage`; revokes the previous link and inserts the new one.
   - `job_view(p_hash)` and `job_act(p_hash, p_action, p_eta_min, p_note, p_photo_path, p_idem)`.
   - The `job_*` RPCs can be executed by `service_role` only.
   - A forward `create or replace` of `update_ticket` / `close_ticket` / staff deactivation that revokes links.
   - Deliverable: `packages/db/tests/job-links.test.ts`.
3. **`/j/[token]` route.**
   - A server page using the admin client; one-job card; `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, `noindex`.
   - POST handlers that resize and strip location data with the existing photo helper.
   - States: new, on the way, uploading, done, moved to someone else, closed, invalid.
   - No app shell and a small JS budget (target < 50 KB).
   - Deliverable: the page, the handlers, and a journey.
4. **Committee share.** Add phone and language to the staff form. On the complaint page: "Send on WhatsApp" / "Copy link" / "Revoke link". Deliverable: an updated `committee/staff` and complaint detail.
5. **Resident tracker.** `ProgressTracker` (an `<ol>` with `aria-current="step"`, vertical at 360 px), the "who · when · what next" line, a before/after pair, and the "Is it fixed?" ActionCard (rate, or reopen with a reason chip). Deliverable: components in `@aangan/ui` and catalog strings in en and te.
6. **AI triage.**
   - Prompt + strict parser + hedged runner in `@aangan/ai`. The parser drops any staff id that isn't in the society's active list.
   - A keyword safety overlay can raise the flag but never lower it.
   - Runs after `createTicket` under a new allowance kind, `complaint_triage`, with keyword rules as the no-AI path.
   - An evaluation set (≥ 50 complaints with expected severity and safety) and a privacy-notice line.
   - Deliverable: per the `aangan-ai-feature` skill.
7. **Quality bar and tests.** `aangan-quality-bar` on all three surfaces; visual snapshots (staff page in te; tracker at each step; AI card accepted and edited; reduced motion; 200% text). Deliverable: the checklist ticked.

### Key Files
| File | Operation | Description |
|---|---|---|
| `packages/db/migrations/0019_job_links_triage.sql` | Create | Steps 1–2 |
| `packages/db/tests/job-links.test.ts`, `rls.test.ts` | Create / Modify | Link security, revocation, caps, cross-society refusal, `first_resolved_at` survives a reopen |
| `apps/web/app/j/[token]/page.tsx` (+ route handlers) | Create | The staff job page |
| `apps/web/app/(app)/complaints/[id]/page.tsx`, `actions.ts` | Modify | Tracker, AI card, share and revoke |
| `apps/web/app/(app)/complaints/new/actions.ts:13` | Modify | Queue triage after `createTicket` |
| `apps/web/app/(app)/committee/staff/page.tsx` | Modify | Phone and language |
| `apps/web/proxy.ts`, `apps/web/lib/security-headers.ts` | Modify | `/j` stays public; per-route header overrides |
| `packages/ai/src/triage.ts`, `packages/ai/evals/triage/` | Create | Prompt, parser, evaluation set |
| `packages/ui/src/components/progress-tracker.tsx`, `action-card.tsx` | Create | Design-system pieces from board-review §6.3 |
| `apps/web/messages/en.ts`, `te.ts` | Modify | Every new string |
| `docs/specs/security.md`, `platform.md`, `ui-ux.md` | Modify | Specs change with the behaviour |

### Risks and Mitigation
| Risk | Mitigation |
|---|---|
| A forwarded link lets the wrong person act on one job | The damage is one job; revoke and reissue; the user-agent/IP hash is logged on events; the resident's confirmation is the backstop. Later: last 4 digits of the staff phone on first open |
| WhatsApp's preview bot triggers actions | GET has no side effects; every action is a POST |
| The token leaks through the referrer or caches | `no-referrer`, `no-store`, `noindex` on `/j` |
| Photos lost on 2G/3G | Device-side resize to ~1600 px; idempotent POST with retry; "Done" recorded first, then "photo sending…" |
| AI suggests an unsafe low severity | The safety overlay only raises severity; a committee member decides; the evaluation set holds every safety hazard as must-flag |
| Fix-time metric distorted by reopens | `first_resolved_at` plus the reopen count, reported separately |

### Open questions for the owner
- Auto-close an unconfirmed fix after 72 h (with a warning), or leave it open until the resident answers?
- May residents call the assigned staff member directly, or always go through the committee?

### SESSION_ID (for /ccg:execute use)
- CODEX_SESSION: none (the external runtime isn't installed)
- ANTIGRAVITY_SESSION: none
- Execute with `/ecc:prp-implement` or the `tdd-workflow` skill after approval; `/ccg:execute` needs the same missing runtime.
