# Plan: the monthly "Aangan Clear" report (milestone 5)

*Written 21 Oct 2026 from `.claude/prds/aangan-pilot-readiness.prd.md` (milestone 5), `docs/board-review.md` §6.1, §8.2 and §10.5, and step 5 of [orchestration.md](orchestration.md). Built straight after, at the founder's request to continue the plan.*

## Outcome
Once a month the society gets one page that shows every rupee: collected, spent by category, the fund, what is still owed, and how complaints went. It can be forwarded to the residents' WhatsApp group as a picture, and printed or saved as a PDF for the notice board. It is the referral loop: a neighbouring society sees a report like this and asks for Aangan. The first one is ready before the pilot's first month-end.

## Rules
- **Numbers come from the database, never from a model.** The page is a template over `monthly_report` (migration 0024). No AI writes or rewords anything on it.
- **The numbers are provably the ledger's.** The function also returns three checks computed a different way, and the page shows "Checked against the ledger" only when all three hold:
  1. the month's collected total equals the ledger's bank debits for those same payments;
  2. the money in to date equals the ledger's bank balance;
  3. every ledger entry group balances (debits = credits).
  If a check fails the page says so plainly and the image carries no "checked" line.
- **Who sees it:** every member of the society. It holds the same society-wide totals as Transparency and nothing about any flat or person. It is not public: a report link needs a login, so the image is what gets forwarded.
- **Languages:** English and Telugu (Telugu is a draft until the reviewer signs it off, as everywhere else). The image carries a bundled Noto Sans Telugu (SIL Open Font Licence, 2 weights, about 114 KB) so Telugu renders on any server.
- **PDF:** the page prints to A4 (`@media print`) and "Save as PDF" comes from the browser. No PDF library, no new server dependency.

## What the report says (all for one calendar month, India time)
| Block | Source |
|---|---|
| Collected (payments received) | `payments.received_on` in the month |
| Billed and share collected | the month's maintenance invoices (same as Today and Transparency) |
| Spent, by category | approved `expenses.spent_on` in the month |
| Fund at month end, and at the start | all payments to date minus all approved expenses to date |
| Still owed at month end | ledger `dues_receivable` balance as of the end of the month |
| Complaints | raised in the month; fixed in the month; fixed on time; average rating |
| Running contracts | active vendors with an end date (0022), soonest first |

## Design
- `public.monthly_report(p_society, p_month)` → jsonb, read-only, `security definer`, members only; a future month is refused.
- Web: `/reports` (last six months), `/reports/[month]` (the page, printable), `/reports/[month]/image?lang=en|te` (1080×1350 PNG), a share button (Web Share with the picture on phones, download elsewhere). Linked from Transparency and the committee overview.
- Pure helpers (`@aangan/core`): month parsing and range, the list of months, share-of-total rounding that always adds to 100.

## Out of scope
Hindi and Urdu versions; emailing the report automatically; a public (login-free) link; an AI-written narrative (the board review's idea, deliberately left out: the numbers are the product).

## Acceptance
- PGlite tests: the numbers for a seeded month; each of the three checks passes on honest data and fails when the ledger is tampered with; another society's data never appears; non-members and future months are refused.
- Unit tests for the month helpers and the percentage rounding.
- The image renders in Telugu and English (a real PNG, looked at, not assumed).
- `npx turbo run lint typecheck test build` is green; the matching specs are updated; the PRD links this plan.
