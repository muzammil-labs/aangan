# Setup: everything external, in one sitting

Everything Aangan needs from outside this repo, in the order to do it. About 60–90 minutes, all free, no card. Steps 1–5 make the app fully work on your laptop; 6–9 put it online. Keys go in `apps/web/.env.local` (never in chat, never committed).

| # | Step | You do | I (the scripts) do | Unlocks |
|---|---|---|---|---|
| 1 | **Supabase** | [supabase.com](https://supabase.com) → sign in with GitHub → **New project**, name `aangan-staging`, region **Mumbai**. Then [Account → Access tokens](https://supabase.com/dashboard/account/tokens) → Generate → paste into `SUPABASE_ACCESS_TOKEN=` | `npm run setup:supabase` finds the project, writes the URL and keys, applies every migration, sets the login email template, site URL and redirect list | Login, database, storage |
| 2 | **Gemini key** | [aistudio.google.com/apikey](https://aistudio.google.com/apikey) → Create API key → paste into `GEMINI_API_KEY=` | Complaint photos are read by AI (**enable billing before launch**: the free tier allows only ~20 reads a day per model; a read costs a fraction of a rupee; `AI_ENABLED=false` turns it off) | AI photo reading |
| 3 | **Google sign-in** | Google Cloud Console → new project → APIs & Services → OAuth consent screen (External) → Credentials → OAuth client ID (Web). Authorised redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`. Paste `GOOGLE_CLIENT_ID=` and `GOOGLE_CLIENT_SECRET=`. **No billing account needed** | Run `npm run setup:supabase` again: it switches Google on | "Continue with Google" |
| 4 | **Demo society** | Optional: put your own UPI ID in `DEMO_UPI_ID=` for the ₹1 test | `npm run db:seed-demo` creates Lakeview Residency (120 flats) and three logins that all reach your inbox ([demo-society.md](demo-society.md)) | Sales walkthrough |
| 5 | **Try it** | `npm run dev`, open http://localhost:3000, log in as each demo role | I check the signed-in screens with you (forms, AI reading, payments) and write the end-to-end tests for join, complaint and pay | Confidence |
| 6 | **Netlify** | [app.netlify.com/signup](https://app.netlify.com/signup) → Sign up with GitHub → Add new site → Import an existing project → GitHub → `muzammil-labs/aangan` (the root `netlify.toml` sets the build; leave the other fields as filled in) → add the env vars below → Deploy. Before the first paying society, read the free-plan terms at [netlify.com/pricing](https://www.netlify.com/pricing/) ([ADR 0012](../adr/0012-netlify-hosting.md)) | — | A live URL (`<name>.netlify.app`) |
| 7 | **Backups** | GitHub → repo → Settings → Secrets → Actions: `BACKUP_DATABASE_URL`, `BACKUP_PASSPHRASE` ([backup-restore.md](backup-restore.md)) | Nightly encrypted backup + restore test | Never losing data |
| 8 | **Sales contact** | Add `SALES_WHATSAPP` (digits with 91) or `SALES_EMAIL` in Netlify | Landing-page "Start your free trial" opens WhatsApp or email | Leads |
| 9 | **Domain + email** | Later, before the first real society: [domain-setup.md](domain-setup.md) (domain, Resend, `APP_URL`, `EMAIL_FROM`) | `npm run domain:check` verifies it | Login emails to residents (Supabase's built-in sender allows only 2 an hour) |

**Env vars for Netlify (step 6)** (Site configuration → Environment variables): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `PLATFORM_ADMIN_EMAILS`, `GEMINI_API_KEY`, `AI_ENABLED`, and later `APP_URL`, `EMAIL_FROM`, `RESEND_API_KEY`, `SALES_WHATSAPP` / `SALES_EMAIL`. Copy the values from `apps/web/.env.local`. Never add `SUPABASE_ACCESS_TOKEN`, `DATABASE_URL` or `MOCK_AI` to Netlify. Add `APP_URL` as soon as the site's address is known (Netlify only exposes its own address to some build steps).

**After step 6**, add the Netlify address to Supabase's redirect list: set `APP_URL` in `apps/web/.env.local` to it and run `npm run setup:supabase` once more (`*.netlify.app` and `*.vercel.app` are already allowed, so this only matters for a custom domain).

## Status (2026-10-20)

| Item | State |
|---|---|
| Supabase | Project `farbvpdqhpblnrypieiz`, **Mumbai (ap-south-1)**; migrations 0001–0005 applied; Google sign-in on; stock login-link email (custom 6-digit-code email needs Resend, step 9) |
| Gemini | Key set, `AI_ENABLED=true`. `gemini-flash-latest` first, `gemini-flash-lite-latest` as a hedge (starts on error or after 3.5 s). **Free tier is capped at 20 requests/day/model: turn on billing (Google AI Studio → Billing) before real residents use it** |
| Demo society | Lakeview Residency seeded (`npm run db:seed-demo`) |
| Netlify | Live at https://aangan-society.netlify.app (project `aangan-society` on the second Netlify account, team `maistro`, deploys from `main`; the first account's site `aangan-app` ran out of free credits on 2026-10-20 and is frozen); production public, Deploy Previews private; "Powered by Netlify" badge off |
| Netlify env | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (public, listed in `SECRETS_SCAN_OMIT_KEYS` in `netlify.toml`), `SUPABASE_SERVICE_ROLE_KEY`, `PLATFORM_ADMIN_EMAILS`, `GEMINI_API_KEY`, `AI_ENABLED`, `APP_URL` |
| Backups | Secrets `BACKUP_DATABASE_URL` (Mumbai session pooler, port 5432) and `BACKUP_PASSPHRASE` set; first run 2026-10-20 succeeded in 1m35s including the restore test; runs nightly at 02:00 IST |
| Not done yet | `SALES_WHATSAPP`/`SALES_EMAIL` (step 8), domain + Resend (step 9), real UPI ID, Google consent screen out of Testing mode |

**Gotchas learned**
- Netlify skips builds that change no files, so after changing an env var use **Deploys → Trigger deploy**, not an empty commit.
- A new Netlify project is private until Project configuration → General → Project visibility is changed.
- Netlify's secret scanner fails the build on `NEXT_PUBLIC_*` values found in the output; keep them listed in `SECRETS_SCAN_OMIT_KEYS` and never list a real secret there.
