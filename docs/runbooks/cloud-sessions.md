# Working in a cloud session (Claude Code on the web)

A cloud session starts from a fresh clone of the GitHub repo. It gets everything committed: code, `docs/`, CLAUDE.md, the project skills in `.claude/skills/`, and the ECC and UI/UX Pro Max plugins declared in `.claude/settings.json`. It does **not** get anything that lives only on the founder's laptop:
- `apps/web/.env.local` (secrets)
- the local Claude memory notes (their rules are copied into CLAUDE.md's "Working rules")
- Playwright browsers
- the local dev server

## What works with no secrets at all
- `npm ci`, then `npx turbo run lint typecheck test build`: everything CI runs. Database tests use PGlite (in-process Postgres), and AI tests use fixtures.
- `npm run e2e -w @aangan/web` (signed-out smoke tests, `MOCK_AI=true`), after `npx playwright install --with-deps chromium`.
- All UI, docs, migrations (written and tested in PGlite), skills and plans.

This covers most of the plan in `docs/board-review.md`. Start every cloud session this way.

## What needs secrets (add them in the cloud environment's settings, never in chat or the repo)

| Work | Variables | Risk |
|---|---|---|
| Run the app against a real database, journey tests, demo seed | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `PLATFORM_ADMIN_EMAILS` | The service-role key bypasses row-level security. Prefer a **separate staging Supabase project** over the production one. |
| Apply migrations (`scripts/setup-supabase.mjs`) | `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF` + `APP_URL` | Changes the live database and auth settings. Keep production migrations on the founder's machine, or run them only when the founder says so. |
| Real AI (photo reading, Ask Aangan, notice drafts) | `GEMINI_API_KEY` | Free tier: about 20 requests a day per model. |
| Kimi translation drafts | `TOKENROUTER_API_KEY` | Dev-only; non-personal text only. |

Rotate the keys that were pasted in chat before putting any of them into a cloud environment (docs/improvement-ideas.md, A6).

## How to work so nothing breaks
1. **Work on a branch and open a PR.** Don't push to `main` from a cloud session. Every production deploy costs 15 of the 300 monthly Netlify credits; merge in batches.
2. **CI must be green** before merge: lint, typecheck, test, build, gitleaks.
3. **Migrations:** write them and test them in PGlite in the PR. The founder applies them to production with `APP_URL=https://aangan-society.netlify.app node scripts/setup-supabase.mjs` **before** merging code that needs them. They must stay compatible with the code already live.
4. **Never commit `.env*` files** (gitleaks would also block it).
5. Run the `aangan-quality-bar` skill before calling a feature done.
