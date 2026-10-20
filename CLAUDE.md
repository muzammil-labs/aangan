# Aangan

Society management for gated communities and apartments, launching in Hyderabad: AI helpdesk, notices and polls, maintenance dues, and money transparency. CivicPulse (the road-issue reporter this repo started from) is a separate project and no longer lives here (ADR 0011).

Product plan, pricing and phases: `docs/product-plan.md`. Architecture decisions: `docs/adr/`.

@apps/web/AGENTS.md

## Layout

npm workspaces + Turborepo. Run installs and scripts from the repo root.

- `apps/web` — the Next.js 16 app (all web interfaces).
  - `app/page.tsx` — Aangan landing page. New Aangan areas go in route groups: `(auth)`, `(resident)`, `(committee)`, `(staff)`, `(guard)`, `(platform)`.
  - `app/(app)/complaints/new/actions.ts` — `classifyPhoto`: AI reads a complaint photo (category, title, description) via `@aangan/ai`; any failure falls back to the free keyword rules.
  - `components/marketing/` — landing-page pieces (hero photo slider, before/after slider, reveal); photos come from Unsplash through `next/image`.
  - Signed-in areas live in `app/(app)`: home, complaints, dues, transparency, notices, polls, documents, inbox, and `committee/` (overview, payments, collections, expenses, billing, members, flats, staff, activity). Shared UI: `components/app/` (`dashboard.tsx` StatCard/SectionCard, `page-header.tsx`, `auth-shell.tsx`, `app-sidebar.tsx`).
  - Anything that moves money or approves spending needs a second person (maker-checker), enforced in the database (`check (decided_by <> recorded_by)`), not just the UI.
  - Applying migrations to the live project: `APP_URL=https://aangan-society.netlify.app node scripts/setup-supabase.mjs` (without `APP_URL` it resets the auth site URL to localhost).
- `packages/ai` (`@aangan/ai`) — Gemini client, model ladder, `withTimeout`, output parsing and `classifyComplaintPhoto`. All model access goes through here.
- `packages/db` (`@aangan/db`) — SQL migrations in `migrations/` (schema, RLS policies, triggers; forward-only, never edit one that has run). Tests run every migration in PGlite (in-process Postgres, no Docker) with a Supabase auth shim; `tests/rls.test.ts` must cover every table with `society_id`.
- `packages/config` (`@aangan/config`) — `appUrl()`/`absoluteUrl()`/`emailFrom()`: the ONLY source of the public address (`APP_URL`). Never hard-code a domain; see `docs/runbooks/domain-setup.md`.
- `packages/ui` (`@aangan/ui`) — design system: shadcn primitives, `cn`, and the "Courtyard teal" tokens in `src/styles/theme.css` (light + dark).
- `docs/` — **board review and master plan (`board-review.md`): the reference for what "good" means and the build order; its quality bar is the `aangan-quality-bar` skill** (project skills in `.claude/skills/`: `aangan-quality-bar`, `aangan-ai-feature`, `aangan-journey-test`), **improvement ideas and the decisions waiting on the owner (`improvement-ideas.md`)**, **one-week build checklist (`one-week-build.md`)**, product plan (`product-plan.md`), brand guide (`brand-guidelines.md`: logo, voice, terminology), specs (`specs/`: security, auth, payments, ui-ux, database, architecture, platform, operations) and ADRs (`adr/`). Update the matching spec in the same change as the behaviour.

## Skills (local and cloud sessions)

`.claude/settings.json` declares two plugin marketplaces, so every session (including Claude Code on the web) installs them from GitHub:
- **ECC** (`ecc@ecc`, github.com/affaan-m/ECC): `ecc:plan`, `ecc:council`, `ecc:product-lens`, `ecc:tdd-workflow`, `ecc:e2e-testing`, `ecc:security-review`, `ecc:accessibility`, `ecc:browser-qa`, `ecc:code-review` and the rest.
- **UI/UX Pro Max** (`ui-ux-pro-max@ui-ux-pro-max-skill`, github.com/nextlevelbuilder/ui-ux-pro-max-skill): `ui-ux-pro-max:ui-ux-pro-max`, `:design-system`, `:ui-styling`, `:brand`, `:design`, `:banner-design`, `:slides`.

The project's own skills live in `.claude/skills/` (`aangan-quality-bar`, `aangan-ai-feature`, `aangan-journey-test`); use them for every feature. If a cloud session can't reach a marketplace, the plugin skills are missing but the project skills still load.

## Commands (from the repo root)

- `npm run dev` — dev server for `apps/web` on :3000
- `npm test` / `npm run lint` / `npm run typecheck` / `npm run build`
- `npm run check` — everything CI runs

CI (`.github/workflows/ci.yml`) runs lint, typecheck, test and build, plus a gitleaks secret scan, on every push and PR.

## Environment

See `.env.example`; local values go in `apps/web/.env.local`.

- `GEMINI_API_KEY` — required for real analysis.
- `MOCK_AI=true` — complaint photo reading returns a canned suggestion without calling Gemini. For tests and CI only; the product has no demo mode.
- `AI_ENABLED=false` — switch AI off (complaints fall back to keyword rules); AI runs whenever `GEMINI_API_KEY` is set otherwise.
- `SALES_WHATSAPP` / `SALES_EMAIL` — where the landing page's "Start your free trial" goes (`salesContact()` in `@aangan/config`).

`.env*` files are gitignored (except `.env.example`); never commit keys.

## Conventions

- TypeScript strict, Tailwind v4, Next.js 16. Read `node_modules/next/dist/docs/` before using Next APIs (see AGENTS.md).
- Use theme tokens (`bg-background`, `text-muted-foreground`, `bg-brand`, `bg-brand-surface`…) rather than raw hex, so light and dark mode both work. Printed pages (receipts, poster) use `palette` from `@aangan/ui`.
- Pure logic gets unit tests next to its package (`packages/*/tests`, `apps/web/tests`).
- Money is integer paise; Aangan never holds residents' money (ADR 0004).
