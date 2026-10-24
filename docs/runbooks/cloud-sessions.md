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

## Setting up the staging project (once, on the founder's machine)

1. **Create the project.** In the Supabase dashboard, choose New project. Name it **`aangan-staging`** (the name must contain "staging"), pick region **Mumbai**, and use the free plan.
2. **Create the staging env file** `apps/web/.env.staging` with two lines (it is git-ignored, like every `.env*` file):
   ```
   SUPABASE_ACCESS_TOKEN=<your Supabase personal access token>
   PLATFORM_ADMIN_EMAILS=<your email>
   ```
3. **Build the schema and the demo society** from the repo root:
   ```bash
   AANGAN_ENV_FILE=apps/web/.env.staging node scripts/setup-supabase.mjs
   AANGAN_ENV_FILE=apps/web/.env.staging node scripts/seed-demo.mjs
   ```
   - The setup step writes the staging URL and keys into `.env.staging`.
   - It refuses to touch any project whose name doesn't contain "staging", so production (and `.env.local`) can't be changed by mistake.
   - Run the same setup command again whenever a new migration is added.
4. **Copy these values from `apps/web/.env.staging` into the cloud environment's variables** (Claude Code on the web: the environment's settings → Environment variables):

   | Variable | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | from `.env.staging` |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | from `.env.staging` |
   | `SUPABASE_SERVICE_ROLE_KEY` | from `.env.staging` (staging only, never production's) |
   | `PLATFORM_ADMIN_EMAILS` | your email (demo logins are its `+president` / `+treasurer` / `+resident` aliases) |
   | `MOCK_AI` | `true` |

   **Leave these out of the cloud environment:**
   - `SUPABASE_ACCESS_TOKEN`: it controls every project on your account, including production.
   - Every production key.
   - `GOOGLE_CLIENT_SECRET`, `RESEND_API_KEY` and `DATABASE_URL`.

   Optional:
   - `GEMINI_API_KEY`, as a separate key (free tier) for real AI tests.
   - `TOKENROUTER_API_KEY`.

With these, a cloud session can run the app and `npm run test:journeys -w @aangan/web` against staging.

## How to work so nothing breaks
1. **Work on a branch and open a PR.** Don't push to `main` from a cloud session. Every production deploy costs 15 of the 300 monthly Netlify credits; merge in batches.
2. **CI must be green** before merge: lint, typecheck, test, build, gitleaks.
3. **Migrations:** write them and test them in PGlite in the PR. They must stay compatible with the code already live, and they go live **before** the code that needs them. Two ways to apply them to production:
   - From the founder's machine: `APP_URL=https://aangan-society.netlify.app node scripts/setup-supabase.mjs` (also refreshes auth settings).
   - From GitHub (no laptop needed; a cloud session can do it when the founder says so):
     1. Actions → **Nightly backup** → Run workflow; wait for it to pass.
     2. Actions → **Apply database migrations** → Run workflow, target *production*, *apply* off (lists what is pending).
     3. Run it again with *apply* on.

     Production uses the `BACKUP_DATABASE_URL` secret. The workflow records each file in `app.schema_migrations` exactly like the setup script, and never touches auth settings.
   - Staging: the same workflow with target *staging* (the default). It needs the repo secret `STAGING_DATABASE_URL`: Supabase → aangan-staging → **Connect** → *Session pooler* URI (port 5432) with the database password filled in. Without that secret, use `AANGAN_ENV_FILE=apps/web/.env.staging node scripts/setup-supabase.mjs`. Apply to staging first, run the journey tests, then production.
4. **Never commit `.env*` files** (gitleaks would also block it).
5. Run the `aangan-quality-bar` skill before calling a feature done.

## Browser control (Chrome DevTools MCP)
The ECC plugin ships a Chrome DevTools server that timed out at start-up in cloud sessions (Chrome refuses to run as root
without `--no-sandbox`, and the stock command passes no flags). The repo now defines its own: `/.mcp.json` runs
`scripts/chrome-devtools-mcp.sh`, which uses Playwright's pre-installed Chromium headless and sandbox-off in the cloud and
plain defaults on a laptop; `.claude/settings.json` enables it by name (`enabledMcpjsonServers`). Checked 22 Oct 2026 by
driving the server over stdio: it starts in about 2 seconds and opens a page. It takes effect in a new session. The
plugin's own server (`plugin:ecc:chrome-devtools`) may still show as failed; ignore it. The cloud sandbox cannot reach
every site (for example Netlify and Wikimedia), so use it for the local app and public pages. This is a browser inside the
sandbox, not the person's own Chrome.
