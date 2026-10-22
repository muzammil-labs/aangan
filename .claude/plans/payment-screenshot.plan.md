# Plan: a UPI screenshot fills in the UTR and checks the payee (milestone 6)

*Written 21 Oct 2026 from `.claude/prds/aangan-pilot-readiness.prd.md` (milestone 6), step 6 of [orchestration.md](orchestration.md), the `aangan-ai-feature` skill and `docs/specs/security.md` §3 ("screenshots never auto-confirm"). Built straight after, at the founder's request to continue the plan.*

## Outcome
A resident who has paid by UPI taps "Read it from my screenshot", picks the screenshot from their gallery, and the UTR, amount and date appear in the form for them to check. If the screenshot shows the money went to a different UPI ID than the society's, they are told before they send it. Fewer typos in the UTR, fewer wrong-account payments reaching the treasurer, and a faster confirmation.

## Rules (what this is and isn't)
- **AI suggests; people decide.** The form is filled, never submitted. The treasurer still checks every payment against the bank statement and confirms it, a second person's job as before (ADR 0004, security spec §3). A screenshot is not proof of payment and the screen says so.
- **The payee check is code, not the model.** The model only reads what the screenshot says (payee UPI ID and name). Whether that matches the society is decided by `payeeCheck` in `@aangan/core` against the society's saved UPI ID. A UPI ID that differs is a hard warning; a name that differs is only "couldn't confirm" (banks show registered names that rarely equal the society's display name).
- **It works without AI.** The form is the same typing form it is today; the button only appears when AI is on (`aiPhotoEnabled()`), and any failure says "Couldn't read that. Type it in below."
- **Privacy.** The screenshot may show the payer's name, phone and bank. It is re-encoded on the server (metadata dropped), sent to Gemini only, not stored, and the model is told to return only the payee, reference number, amount, date and status. The privacy page says so.
- **Fair use.** A new `payment_screenshot` allowance, 20 reads a person a day (`take_ai_quota`, migration 0025), within the existing per-society cap.

## What the model reads
`isPayment`, `utr` (the 12-digit UPI reference, not a "Google transaction ID" or a "T…" PhonePe ID), `amount` (rupees), `date` (YYYY-MM-DD, day first), `payeeVpa`, `payeeName`, `status` (success, failed, pending), `confidence`. The parser accepts only a valid 12-digit UTR, an amount between ₹1 and ₹5,00,000, a date not in the future and not older than 90 days, a UPI ID shaped like one, and a known status. Anything else becomes "not read", never a guess.

## The warnings a resident can see
| Situation | Message |
|---|---|
| Payee UPI ID differs from the society's | "This payment went to {id}, not to {society}'s UPI ID. If you paid the wrong account, don't send it; tell your committee." (hard, red) |
| Payee not shown, or only a name that doesn't match | "We couldn't confirm who was paid. Check the payee in your UPI app." (soft) |
| Screenshot says failed or pending | "This screenshot says the payment {failed / is pending}. Send it only once the money has left your account." |
| Amount differs from what's due | Information only: the amount field is filled with what was paid, the treasurer allocates it. |
| Not a payment screenshot | "That doesn't look like a UPI payment screenshot." |

## Design
- `packages/ai/src/payment.ts`: `paymentPrompt()`, `parsePaymentReading(raw, today)`, `readPaymentScreenshot({ jpegBase64, today })`, built on `readPhotoHedged`, mirroring `bill.ts`.
- `packages/core/src/payments/payee.ts`: `payeeCheck(read, society)` → `match | mismatch | unclear`, pure and unit-tested.
- Migration 0025: `payment_screenshot` in the `ai_usage.kind` check and `take_ai_quota` (limit 20), copied forward from 0020.
- `readPaymentScreenshot` server action in `dues/actions.ts`: member of the society → validate file → `MOCK_AI` canned answer → quota → re-encode → model → `payeeCheck` → typed result.
- `UtrForm`: a button, the result panel (`aria-live`), the filled fields, the warnings. English and Telugu strings.
- Eval: the cases in `packages/ai/evals/payment-screenshot.json` are model replies (good, partial, malformed, injection) run through the parser; the live check with real screenshots needs sample images from the founder (see below).

## Out of scope
Auto-confirming a payment; storing the screenshot; matching the screenshot to the bank statement (bank matching already does that for the treasurer); reading screenshots of cash or cheque; the treasurer seeing "screenshot checked" (a client-supplied flag is not evidence, so it would only mislead).

## Needs the founder
About 20 real, anonymised UPI success screenshots (GPay, PhonePe, Paytm, BHIM, bank apps) to run the live reading check against the board review's pass mark before this goes to real residents. Until then the parser and payee logic are tested with realistic replies, not images.

## Acceptance
- Parser tests: accepts a good reply; rejects a bad UTR, impossible amount, future or stale date, junk UPI ID; handles text in the screenshot that tries to instruct the model.
- `payeeCheck` tests: exact ID match ignoring case and spaces; a different ID is a mismatch; a name alone never produces a mismatch.
- PGlite test: the new kind has its allowance of 20.
- The form works unchanged with AI off; `npx turbo run lint typecheck test build` green; privacy page, security spec and payments spec updated; the PRD links this plan.
