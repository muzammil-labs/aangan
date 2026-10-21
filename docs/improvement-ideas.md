# Improvement ideas and decisions waiting on you

Written 2026-10-20 after the build session that added polls, expenses, transparency, offline payments, documents, amenity booking, the activity log and the new shell. Nothing here blocks the product today.

## A. Needs you (do these before real residents; none is urgent for a demo)

| # | What | Why it matters | How long |
|---|---|---|---|
| 0 | **Netlify deploys are paused until about 19 Nov** (free plan: 300 credits a month, 15 per production deploy, all used) | The live site is frozen on the build of 20 Oct 07:19. New code (amenity booking, security hardening, activity log polish, upload checks) is committed and tested but not live. The database is already updated and works with the old site. Options: wait for the reset; upgrade the Netlify team (Usage & billing, Upgrade); or move hosting. After either, press **Trigger deploy** once. `netlify.toml` now skips docs/tests/migration-only commits to save credits. | 5 min to upgrade |
| 1 | **Turn on billing for the Gemini API key** (Google AI Studio → Billing) | Photo reading now uses two fast models (each answers in about 2 s and scored 14/14 on a test set of society photos), and each free model allows about 20 reads a day, so roughly 40 complaints a day before it falls back to keyword matching. A read costs a fraction of a rupee once billing is on. | 5 min |
| 2 | **Supabase: move off the free plan before launch** | Free projects **pause after about a week of inactivity** (the whole app goes down) and have no point-in-time backup. Nightly backups already run to GitHub, but a paused project is an outage. | 5 min |
| 3 | **Domain + Resend (email sender)** | Supabase's built-in email is limited to a few messages per hour, and the login email is plain. With a domain, 6-digit login codes and branded email become possible. See `docs/runbooks/domain-setup.md`. | 30 min |
| 4 | **Real society UPI ID** | Needed for the ₹1 test payment and for real dues. Add it in Committee, Billing. | 2 min |
| 5 | **Google sign-in: move the consent screen out of "testing"** | Only test users can sign in until you publish it. | 10 min |
| 6 | **Rotate the keys you pasted in chat** (Supabase tokens, Gemini key, Google OAuth secret) | They were shared in a conversation. Generate new ones and update `.env.local` and Netlify. | 15 min |
| 7 | **Sales contact** (`SALES_WHATSAPP`, `SALES_EMAIL`) | The landing page's "Start your free trial" button needs somewhere to go. | 2 min |
| 8 | **Apply migration 0017 (dues statement) to production before the next deploy** (staging done 20 Oct, workflow run 9; the PR is merged, and the live site is frozen on the older build) | The new Dues screen reads `my_dues`, which doesn't exist until the migration runs. Staging: `AANGAN_ENV_FILE=apps/web/.env.staging node scripts/setup-supabase.mjs`. Production: `APP_URL=https://aangan-society.netlify.app node scripts/setup-supabase.mjs`. Live code keeps working after it (same function signatures). | 5 min |
| 10 | **Email delivery: add a `JOBS_SECRET`** (32+ random characters) to the site's environment, and the same value plus `APP_URL` as GitHub repo secrets | The hourly "Deliver notifications" workflow does nothing until both exist; emails still go out right after actions once `RESEND_API_KEY` is set (A3). Resend's free tier is about 100 emails a day: enough for a pilot because each person gets one grouped email per run, but a paid plan is needed before a 150-flat society's notice day | 5 min |
| 9 | **Add `PLATFORM_ADMIN_EMAILS` to the "aangan" cloud environment** | Cloud sessions can't sign in as the demo president/treasurer/resident (journey tests skip) without it. The other staging variables are already there. | 2 min |

## B. Product ideas, in the order I would build them

1. ~~Bank-statement matching~~ **Built** (Committee, Payments). Next step on this theme: remember each bank's column layout, and auto-suggest the match as soon as a resident submits.
2. **Automatic reminders and escalation**: scheduled WhatsApp/email reminders before and after the due date, and an alert to the president when a complaint breaches its deadline. Needs email (A3) first.
3. **Telugu (and Hindi) interface**: the largest adoption lever for older residents and staff in Hyderabad. The text is already centralised enough to translate page by page.
4. **Monthly report PDF** for the committee and notice board: collected, spent, pending, complaints closed. The data already exists on the transparency page.
5. **Meetings and AGM tools**: agendas, attendance, quorum and minutes stored under Documents; reuses polls for resolutions.
6. **Vendor and AMC register**: contracts, renewal dates and reminders (lift, DG, water tank). Ties into expenses.
7. **Resident directory (opt-in)** with emergency contacts and vehicle details. Needs a clear consent screen under the privacy notice.
8. **Android app via Capacitor** with push notifications, after email and WhatsApp alerts exist.
9. **Keep MyGate at the gate**: do not build visitor management now; revisit once there are paying societies who ask for it.

## C. Engineering hardening (I can do these without you)

- **Error monitoring**: Sentry (or similar) is planned in the docs but not wired. Add before pilots so failures in the field are visible.
- **Signed-in browser tests in CI**: current Playwright tests cover signed-out behaviour; the signed-in flows (pay, confirm, book, vote) are verified by hand and by database tests. A seeded test society in CI would catch UI regressions. A real example of why: the Notices page showed "No notices yet" for weeks because its database query was ambiguous (fixed 2026-10-20); only a test that asserts seeded notices appear would have caught it. Until then, `scripts` content sweeps (log in as each role, assert data appears) are the stand-in.
- **Rate limiting** on login, uploads and booking (Upstash or Netlify edge rules).
- **Uptime check and status page** (a free monitor on `/` and `/login`).
- **Money invariants as a nightly job**: assert that ledger debits equal credits per society and that invoice `paid` totals match payment allocations; alert on any difference.
- **Pagination** on long lists (flats with dues, invoices, activity) once a society has years of data.

## D. Known limits to keep in mind

- Uploads are capped at 5 MB (the host's request limit); larger files must be compressed.
- Amenity slots are fixed-length per amenity; multi-hour events book several slots, up to 3 upcoming per flat.
- A society with a single committee member cannot approve its own spending: the second approver rule is deliberate and is enforced by the database. The president and treasurer should both have accounts.
- Dark mode is opt-in from the account menu; light is the default.
- The shareable receipt picture is English only: its image renderer has no Telugu font bundled yet (the receipt page itself is translated). Add Noto Sans Telugu (TTF, under the 500 KB bundle limit as a subset) when the Telugu review is done.
