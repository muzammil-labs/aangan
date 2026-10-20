---
name: aangan-journey-test
description: How to write a signed-in end-to-end journey test for Aangan against the seeded demo society (Playwright). Use when adding or changing a user flow, or when a bug slipped through because a signed-in page wasn't tested.
---

# Journey tests

Journeys live in `apps/web/e2e/journeys/*.e2e.ts` and run with `npm run test:journeys -w @aangan/web` against a dev server pointed at a database that has the demo society (`node scripts/seed-demo.mjs`).

## How sign-in works
`apps/web/e2e/journeys/auth.ts` exports `signIn(page, role)`. It calls `scripts/dev-login-link.mjs` for `you+<role>@…` (role: `president`, `treasurer`, `resident`), which refuses to run against a production `APP_URL`. Never type real passwords or production credentials in a test.

## Writing one
- One file per journey; name it after what a person does (`resident-pays-dues.e2e.ts`).
- Assert what a person sees: seeded data appears (a notice title, an amount, a status), not just that the page loads. The Notices page once showed "No notices yet" for weeks because nothing asserted seeded notices appear.
- Prefer `getByRole` / `getByText`; avoid CSS selectors that also match meta tags (`[name="description"]` matched the meta tag once).
- Journeys that change data must restore it or use data no other journey depends on; read-only journeys are preferred.
- Skip cleanly (`test.skip`) when the demo society isn't seeded, so CI without secrets stays green.
