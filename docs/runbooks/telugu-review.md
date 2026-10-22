# Telugu review: what to check

*For the native Telugu reviewer (and for the founder, to brief them). Plain words on purpose. Read `docs/glossary-te.md`
first: it is the list of terms the drafts follow, and changing a term there is the most useful thing a reviewer can do.
Every Telugu string in Aangan is a **draft** until this review is done. `npm run i18n:status` says how many are
(today: 1,098 strings, 0 reviewed).*

## Who and how long
- **Best:** two people. One who lives in Hyderabad and reads Telugu comfortably (the reviewer), and one older resident
  (60+) who is the real audience. The first fixes wording; the second reads a few screens aloud and says what she
  doesn't understand.
- **Time:** about 6 to 8 hours for all 1,098 strings. Do them in this order, and stop after the first five groups if
  time is short, because those are what a resident sees on day one: `nav`, `today`, `dues`, `pay`, `receipt`, then
  `complaints`, `inboxMsg` (notifications), `push`.
- **How:** the founder runs `npm run i18n:export` and sends you `telugu-review.csv`. Open it in a spreadsheet. Fix the
  **telugu** column where it is wrong or awkward. In the **review** column write `ok` on rows that were already right.
  Send the file back; the founder runs `npm run i18n:import -- telugu-review.csv --reviewer "Your name"`. You can
  also review from screenshots of the live screens if that is easier.

## What to check, in order of importance
1. **Meaning is exactly the English, especially for money and safety.** Dues, arrears, advance, overdue, confirm,
   receipt, "Not received", the emergency numbers. A wrong word here costs somebody money or confuses a payment.
2. **Respectful, plain, neighbourly.** "మీరు", verbs ending "-ండి", short sentences, everyday words. Not bookish
   ("చేయుము"), not slang, not stiff passive forms where a spoken one exists. If you would not say it to an older
   neighbour, change it.
3. **The same word for the same idea everywhere** (one term per idea). If a glossary term is wrong, change the glossary
   row and tell the founder; do not fix it string by string.
4. **Hyderabad usage.** Loanwords people really say stay in Telugu script (సొసైటీ, ఫ్లాట్, కమిటీ, ట్రెజరర్, ఫోటో).
   Names and standards stay in Latin: Aangan, UPI, UTR, WhatsApp, QR, PDF. Say if a word reads as coastal-Andhra but
   Telangana speakers would say it differently, or the other way round.
5. **Sentences that contain a value read naturally.** Look at `{amount}`, `{date}`, `{name}`, `{flat}`, `{number}` in
   place: "10 Oct నుండి గడువు దాటింది", "Ramesh వస్తున్నారు". Check case endings and plurals with names, numbers,
   amounts and dates in them. You may move a placeholder to where Telugu word order wants it, but never retype it:
   `{amount}` must stay exactly `{amount}` (a test fails otherwise).
6. **Tone for hard messages.** A payment "not found", an overdue reminder, a complaint closed without a fix: polite,
   factual, never accusing. Emergency screens: calm and clear, no exclamation marks anywhere.
7. **Fits a small phone.** Buttons and tabs should be short. Flag any button label that is long enough to wrap on a
   360-pixel screen (roughly more than 25 characters).
8. **Spelling and script.** Correct conjuncts and vowel signs, no stray spaces, and the zero-width joiner kept where it
   is needed (for example ఇన్‌బాక్స్). No English left over except the allowed words in point 4.
9. **Numbers, ₹ amounts, times and dates stay as the app shows them** (1,23,456; ₹2,750; 6:30 pm). Do not convert to
   Telugu numerals.

## Not your job (ask the founder)
Changing what a screen does, adding or removing sentences, the English wording, the landing page (sales copy, written
separately) and the legal pages (a lawyer reviews those, then they are translated).

## Also check: Telugu the AI writes
Two features write Telugu at run time, outside the spreadsheet. Ask the founder for about **ten samples of each** (the
founder can generate them in the app) and mark anything wrong:
- **Notice drafts.** The committee's rough notes become an English notice with a Telugu version below. Check that every
  fact is identical (dates, times, amounts, places), nothing was added, and the Telugu sounds like a notice a
  neighbour would write. *One thing already noticed on the first live run:* a water-supply notice said
  "నీటి సరఫరా నిలిపివేయబడుతుంది" (a passive, bookish form). Say whether plainer wording would be better; if so the
  founder will tighten the prompt in `packages/ai/src/notice.ts`.
- **Voice complaints.** A resident speaks in Telugu; the app writes an English title and description and picks a
  category. Check with real recordings (the founder is collecting about ten) that the meaning and the category are
  right, including Hyderabad Telugu with Urdu and Hindi words mixed in.
  A committee member who cannot read Telugu cannot check the Telugu notice before posting, so these samples matter.

## Collecting the voice notes (founder, about 30 minutes)

For the live voice check (about ten notes):
1. Ask 4–5 people, ideally pilot-society residents, to each record 2–3 short notes (5–20 seconds) on their phone, the way they would report a problem: "the lift is stuck", "water is leaking in the second-floor passage", "the garbage has not been collected for two days", "a street light is out".
2. Tell them it is for testing the app, and that you will delete the recordings afterwards. Get their OK; do not use anyone's voice without it.
3. Mix the voices: a man, a woman, an older person, someone who mixes in Urdu or Hindi words.
4. Write, for each, the category you would expect (plumbing, lift, housekeeping, electrical…) and a one-line meaning in English. This is the answer key.
5. Keep the files out of the repository (no recording is ever committed). Hand them to the session that runs the live check; it records only scores and the kinds of failure in `.claude/plans/telugu-signoff.plan.md`.

Pass mark (docs/board-review.md §8.2): the category is right for the large majority and the meaning is faithful. A resident always checks and edits before sending, so a wrong guess is a nuisance, not an error that reaches the committee.

## Done means
- `npm run i18n:status` shows the first five groups at 100% reviewed, then the rest.
- The glossary rows you changed are saved, and the founder has committed them.
- A short note from you: anything you would still change, and anything you were unsure about. The app says "draft"
  for any string not yet reviewed, and nothing is called reviewed before you have been through it.
