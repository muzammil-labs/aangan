# Plan: Telugu, signed off (milestone 7)

*Written 21 Oct 2026 from `.claude/prds/aangan-pilot-readiness.prd.md` (milestone 7), step 7 of [orchestration.md](orchestration.md) and `docs/board-review.md` §6.1 (principle 4) and §8.2 (voice). Built straight after, at the founder's request to continue.*

## Outcome
Lakshmi garu (67, Telugu first) opens Aangan and everything she needs is in Telugu she can read: the home screen, her dues, her complaints, notices, polls, the emergency numbers, the monthly report. A Telugu voice note becomes a correct complaint. A native reviewer has read every string and signed it off.

## What is blocked and what isn't
The sign-off itself needs a **named native Telugu reviewer** (ideally from the pilot society; the PRD lists this as an owner task). Nothing below fakes that. Everything that does not need the reviewer is built now, so that when they are found their work is one spreadsheet, not a rebuild:
1. **Drafts for every resident string**, in a consistent vocabulary (a glossary the reviewer can overrule).
2. **Guard rails**, so the claim "no resident string is outside the catalogs" is a failing test, not a promise.
3. **A reviewer toolkit**: export every string with its English and draft Telugu to a spreadsheet; import the reviewer's version back; track which strings are reviewed, by whom and when.
4. **Voice complaints**, built like the screenshot reader: the AI suggests, the resident checks.

The word "reviewed" is never used for a string the reviewer has not been through. Until then the catalog is a draft, and the app already says so in `te.ts`.

## Scope: "resident screens"
Home, dues and receipts, complaints (list, new, detail), notices, polls, documents, amenities, transparency, inbox, account, emergency, monthly reports, sign-in, joining, welcome, and the error and not-found pages, including the messages their server actions return and the labels in `lib/`. Not in scope: committee and admin screens (English; the committee is not the Telugu-first audience), the landing page (sales copy, written by a native writer, not translated), and the legal pages (lawyer-reviewed, then translated).

## Rules
- Every user-facing string is `t("group.key")` from `apps/web/messages/en.ts`; `te.ts` has the same key. A new key without Telugu fails a test.
- Placeholders must match between languages (already tested); numerals, ₹, dates and UPI/UTR stay as they are. Dates and months use the person's locale.
- Telugu is written in the respectful register ("-ండి" verbs, "మీరు"), short sentences, everyday words, the way a neighbour would say it (brand guide §4). Society, flat, committee, treasurer, UPI and similar loanwords stay in their common Telugu-script forms (see the glossary).
- Messages the database writes (inbox titles, reminders) are English until they carry a key and values instead of finished text (slice 3).

## Slices
1. **Guard rails and reviewer toolkit** (`tests/resident-i18n.test.ts`, `tests/i18n.test.ts`, `docs/glossary-te.md`, `scripts/i18n-review.mjs`, `messages/te.reviewed.json`): a test that scans the resident screens for hard-coded English with a shrinking list of files still to convert; a test that every English key has a Telugu one; export and import of the catalogs as CSV; a status command.
2. **Move the screens**, worst first: complaints, notices, polls, amenities, documents, inbox, account, sign-in/join/welcome, errors, then the server-action messages and `lib/` labels. Each converted file leaves the "still to convert" list; the test fails if a clean file stays on it.
3. **Translatable database text**: an inbox item can carry a message key and values (`i18n jsonb`); screens and the email digest render it in the person's language and fall back to the stored English. First the dues reminders (every resident gets them), then payment confirmed and rejected, complaint updates and polls.
4. **Telugu voice complaint**: a microphone button on the new-complaint form records up to 60 seconds; the server sends the audio to Gemini with a prompt that returns a transcript, an English title and description, and a category; the resident edits and sends. Same rules as every AI feature (fallback, allowance, parser, eval set, privacy line). Its live check needs real Telugu recordings from the pilot society.

## Out of scope
Hindi and Urdu (after Telugu), right-to-left work, a large-text setting, translating committee screens, automatic translation of residents' own text (complaint descriptions, notices stay in the language they were written in).

## Needs the founder
*The reviewer's checklist is `docs/runbooks/telugu-review.md`.*

1. **Name the reviewer** (and agree how they work: the CSV from slice 1, or screenshots of the live screens).
2. **About 10 short Telugu voice notes** of the kind a resident would leave ("the lift is stuck", "water is leaking in the second floor passage"), from the pilot society if possible, for the voice check.

## Acceptance
- Slice 1: both tests green; the export opens in a spreadsheet; import round-trips; status shows how many strings are draft and how many reviewed.
- Slice 2: the "still to convert" list is empty; no resident screen has a hard-coded sentence.
- Slice 3: a dues reminder reads in Telugu in the inbox and the email for a Telugu-language account, and in English for everyone else.
- Slice 4: parser and eval tests green; works unchanged with AI off; allowance enforced; privacy page updated.
- `npx turbo run lint typecheck test build` green; the PRD links this plan and says plainly what is draft and what is reviewed.

## Status (21 Oct 2026)

- Slice 1 (guard test, scanner), slice 2 (conversion of every resident screen, draft Telugu), reviewer toolkit and slice 3 (translatable dues reminders, migration 0026) are built and committed.
- Slice 4 built: `packages/ai/src/voice.ts` (prompt, parser, `readVoiceComplaint`; `readPhotoHedged` now takes an `audio` input), quota kind `complaint_voice` (10 a day, migration 0027), `classifyVoice` server action (members only, 1.5 MB cap, recording never stored, `MOCK_AI` canned note), microphone button in the complaint form (45 s limit, hidden where the browser can't record or AI is off, typing always works), 21-case parser eval set, privacy line and security spec.
- Not done, and not doable offline: the live check with about 10 real Telugu voice notes, and the native reviewer's sign-off (0 of 1027 strings reviewed). Both are on the owner list in `docs/improvement-ideas.md` §A.
