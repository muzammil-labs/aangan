# Setup: everything external, in one sitting

Everything Aangan needs from outside this repo, in the order to do it. About 60–90 minutes, all free, no card. Steps 1–5 make the app fully work on your laptop; 6–9 put it online. Keys go in `apps/web/.env.local` (never in chat, never committed).

| # | Step | You do | I (the scripts) do | Unlocks |
|---|---|---|---|---|
| 1 | **Supabase** | [supabase.com](https://supabase.com) → sign in with GitHub → **New project**, name `aangan-staging`, region **Mumbai**. Then [Account → Access tokens](https://supabase.com/dashboard/account/tokens) → Generate → paste into `SUPABASE_ACCESS_TOKEN=` | `npm run setup:supabase` finds the project, writes the URL and keys, applies every migration, sets the login email template, site URL and redirect list | Login, database, storage |
| 2 | **Gemini key** | [aistudio.google.com/apikey](https://aistudio.google.com/apikey) → Create API key → paste into `GEMINI_API_KEY=` | Complaint photos are read by AI (free tier; `AI_ENABLED=false` turns it off) | AI photo reading |
| 3 | **Google sign-in** | Google Cloud Console → new project → APIs & Services → OAuth consent screen (External) → Credentials → OAuth client ID (Web). Authorised redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`. Paste `GOOGLE_CLIENT_ID=` and `GOOGLE_CLIENT_SECRET=`. **No billing account needed** | Run `npm run setup:supabase` again: it switches Google on | "Continue with Google" |
| 4 | **Demo society** | Optional: put your own UPI ID in `DEMO_UPI_ID=` for the ₹1 test | `npm run db:seed-demo` creates Lakeview Residency (120 flats) and three logins that all reach your inbox ([demo-society.md](demo-society.md)) | Sales walkthrough |
| 5 | **Try it** | `npm run dev`, open http://localhost:3000, log in as each demo role | I check the signed-in screens with you (forms, AI reading, payments) and write the end-to-end tests for join, complaint and pay | Confidence |
| 6 | **Vercel** | [vercel.com](https://vercel.com) → sign in with GitHub → Add New → Project → `muzammil-labs/aangan` → Root Directory `apps/web` → paste the env vars below → Deploy | — | A live URL (`*.vercel.app`) |
| 7 | **Backups** | GitHub → repo → Settings → Secrets → Actions: `BACKUP_DATABASE_URL`, `BACKUP_PASSPHRASE` ([backup-restore.md](backup-restore.md)) | Nightly encrypted backup + restore test | Never losing data |
| 8 | **Sales contact** | Add `SALES_WHATSAPP` (digits with 91) or `SALES_EMAIL` in Vercel | Landing-page "Start your free trial" opens WhatsApp or email | Leads |
| 9 | **Domain + email** | Later, before the first real society: [domain-setup.md](domain-setup.md) (domain, Resend, `APP_URL`, `EMAIL_FROM`) | `npm run domain:check` verifies it | Login emails to residents (Supabase's built-in sender allows only 2 an hour) |

**Env vars for Vercel (step 6):** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `PLATFORM_ADMIN_EMAILS`, `GEMINI_API_KEY`, `AI_ENABLED`, and later `APP_URL`, `EMAIL_FROM`, `RESEND_API_KEY`, `SALES_WHATSAPP` / `SALES_EMAIL`. Copy the values from `apps/web/.env.local`. Never add `SUPABASE_ACCESS_TOKEN`, `DATABASE_URL` or `MOCK_AI` to Vercel.

**After step 6**, add the Vercel URL to Supabase's redirect list by running `npm run setup:supabase` once more with `APP_URL` set to it (or leave `APP_URL` empty: `*.vercel.app` is already allowed).
