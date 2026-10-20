---
name: aangan-quality-bar
description: The checklist every Aangan feature must pass before it is called done (screens, money, language, accessibility, AI, tests, speed). Use before finishing any UI, money, notification or AI change in this repo.
---

# Aangan quality bar

Source: `docs/board-review.md` §12.4. Run through every item for the screens and flows you touched. If an item fails, fix it or say plainly in your summary that it is not done.

## Screens
- [ ] Works at 360 px and 1440 px; no horizontal scroll; one primary action per screen.
- [ ] The first thing on the screen is what needs the person (board review §6.1).
- [ ] Nothing is repeated on the same screen (no card plus a list of the same items).
- [ ] Empty, loading, error and success states exist and use the brand voice (`docs/brand-guidelines.md` §4: no "Oops", no "successfully", no "seamless").
- [ ] Theme tokens only (`bg-card`, `text-muted-foreground`, `bg-brand`…), so light and dark both work.

## Language
- [ ] Every user-facing string comes from the message catalog (`apps/web/messages/`), not inline.
- [ ] Telugu entry exists (a draft is fine, marked for review); Urdu does not break the layout (right-to-left).
- [ ] Terms: society, flat (via `flatLabel`), resident, committee, dues, complaint, notice, UTR.

## Money
- [ ] Every amount shows its working (lines that add up to it) and matches the ledger / `unit_balance`.
- [ ] Late things say "Overdue", with the date.
- [ ] Integer paise in code; `formatRupees` for display. Aangan never holds money.

## Accessibility
- [ ] 4.5:1 contrast, 44 px targets, visible focus, labels on every input and icon-only button.
- [ ] `prefers-reduced-motion` respected; layout survives 200% text.

## AI (if the change calls a model)
- [ ] Follows the `aangan-ai-feature` skill: fallback without AI, `takeAiQuota` kind, parser that rejects junk, eval cases, privacy notice line.

## Tests and docs
- [ ] Logic has unit or PGlite tests; a user flow has a journey test (`aangan-journey-test` skill).
- [ ] `npx turbo run lint typecheck test build` passes (read the result; don't pipe it through grep).
- [ ] The matching spec in `docs/specs/` is updated in the same change.

## Speed
- [ ] The screen's data loads in 1–2 round trips (an RPC for screens with many queries), not a chain of sequential queries.
