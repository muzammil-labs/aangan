# Improvement ideas and decisions waiting on you

Written 2026-10-20 after the build session that added polls, expenses, transparency, offline payments, documents, amenity booking, the activity log and the new shell. Nothing here blocks the product today.

Market and pricing check (22 Oct 2026, from public web pages): [market-check-2026-10.md](market-check-2026-10.md).

## A. Needs you (do these before real residents; none is urgent for a demo)

- **Telugu sign-off (milestone 7):** name one native Telugu reviewer (ideally from the pilot society). They run `npm run i18n:export`, correct the sheet, and you run `npm run i18n:import -- --reviewer "Name"`. Also collect about 10 short Telugu voice notes ("the lift is stuck") for the live voice-complaint check. Until then every Telugu string is a draft.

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
| 8 | ~~Apply migrations 0017–0021~~ **Done 21 Oct**: staging and production, from the "Apply database migrations" workflow (runs 12 and 14), after a backup | Nothing left to do: the code that needs them can deploy. The live code keeps working on the new schema (every change adds or widens). | done |
| 10 | **Email delivery: add a `JOBS_SECRET`** (32+ random characters) to the site's environment, and the same value plus `APP_URL` as GitHub repo secrets | The hourly "Deliver notifications" workflow does nothing until both exist; emails still go out right after actions once `RESEND_API_KEY` is set (A3). Resend's free tier is about 100 emails a day: enough for a pilot because each person gets one grouped email per run, but a paid plan is needed before a 150-flat society's notice day | 5 min |
| 11 | **Send about 20 real UPI payment screenshots** (GPay, PhonePe, Paytm, BHIM, two or three bank apps; success, plus a few failed or pending). Hide the payer's name and phone first. Put them in a private folder, not the repo | The screenshot reader (milestone 6) is tested with realistic replies, not pictures. Before real residents use it, it must be run against real screenshots and meet the board review's pass mark (§8.2). Until then keep AI off, or tell residents it is a helper they check | 30 min |
| 12 | **Web push keys:** run `node scripts/vapid-keys.mjs` and put `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (mailto: your email) in Netlify's environment | Turns on notifications on phones (milestone 3, slice 3); until then the account switch is hidden | 5 min |
| 13 | **Optional monitoring and CI secrets:** `SENTRY_DSN` (site env) for error reports; repo secrets `STAGING_SUPABASE_URL`, `STAGING_SUPABASE_ANON_KEY`, `STAGING_SUPABASE_SERVICE_ROLE_KEY`, `STAGING_PLATFORM_ADMIN_EMAILS` for the nightly journeys (staging project only). The money check uses the existing `APP_URL` and `JOBS_SECRET` | Each switches on something that is already built and does nothing without it | 15 min |
| 9 | **Add `PLATFORM_ADMIN_EMAILS` to the "aangan" cloud environment** | Cloud sessions can't sign in as the demo president/treasurer/resident (journey tests skip) without it. The other staging variables are already there. | 2 min |

## B. Product ideas, in the order I would build them

1. ~~Bank-statement matching~~ **Built** (Committee, Payments). Next step on this theme: remember each bank's column layout, and auto-suggest the match as soon as a resident submits.
2. **Automatic reminders and escalation**: scheduled WhatsApp/email reminders before and after the due date, and an alert to the president when a complaint breaches its deadline. Needs email (A3) first.
3. **Telugu (and Hindi) interface**: the largest adoption lever for older residents and staff in Hyderabad. The text is already centralised enough to translate page by page.
4. ~~Monthly report PDF~~ **Built** ("Aangan Clear": Reports, one page a month, print or save as PDF, picture for WhatsApp in English and Telugu; migration 0024). On the 1st the committee now gets an inbox note (and email and push) that last month's report is ready (migration 0030).
5. **Meetings and AGM tools**: agendas, attendance, quorum and minutes stored under Documents; reuses polls for resolutions.
6. ~~Vendor and AMC register~~ **Built** (Committee, Vendors; running contracts on Transparency; migration 0022). The committee now gets a reminder 30 and 7 days before a contract ends (migration 0030).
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

- **The monthly report's "Society fund" only counts money Aangan has seen** (payments and approved expenses since the society joined). A society's earlier bank balance isn't in it, so the first reports can show a fund that is too low or negative. Plan item E9 (an opening fund, signed off by a second person) fixes it; decide whether committees want the balance on a shared report at all.

- Uploads are capped at 5 MB (the host's request limit); larger files must be compressed.
- Amenity slots are fixed-length per amenity; multi-hour events book several slots, up to 3 upcoming per flat.
- A society with a single committee member cannot approve its own spending: the second approver rule is deliberate and is enforced by the database. The president and treasurer should both have accounts.
- Dark mode is opt-in from the account menu; light is the default.
- **Email, inbox and push text follow the person's language** for dues reminders, complaint updates and replies, payment outcomes, contract and report reminders (migrations 0026, 0029, 0030). Other kinds (new-complaint alerts to the committee, escalations, supporter updates, polls) are still English; see `.claude/plans/remaining-work.plan.md` T5. Notices and replies are people's own words and are never translated.
- **Web push is built (0028) but off until the VAPID keys are set** (`node scripts/vapid-keys.mjs`). iPhone shows web push only once Aangan is added to the Home Screen.
- The shareable receipt picture follows the person's language (English or Telugu), using the bundled fonts in `apps/web/assets/fonts/`.
