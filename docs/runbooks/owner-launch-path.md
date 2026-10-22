# Owner launch path: what only you can do, in order

*Written 22 Oct 2026. Everything a model could do for launch is done or listed in `.claude/plans/remaining-work.plan.md`. This is
what is left for the owner, shortest path first. Details for each item are in `docs/improvement-ideas.md` §A.*

## 1. Ship what is built (15 minutes)
1. Netlify: redeploy the site once (one deploy costs 15 of 300 monthly credits; automatic production deploys are off).
2. Check `/login`, then a complaint with a photo, as a smoke test.

## 2. Before any real resident uses photo AI (10 minutes)
**Turn on billing for the Gemini key's Google Cloud project** (AI Studio → API keys → the key's project → set up billing).
Why: on the free tier Google may use requests to improve its models, and photos are answered in 6 to 20 seconds, so some
miss the app's 8 second limit. Then run Actions → "AI live check" → what = `check`, and again with `ai-speed`, and tell
the model the numbers; it will update the plan and set `AI_BUDGET_MS` if the host allows longer.
Until billing is on, use the free key only for the sample society (made-up data).

## 3. Secrets and keys (20 minutes, all optional until the feature is needed)
| Item | How |
|---|---|
| `JOBS_SECRET` (email and push delivery) | Make 32+ random characters (`openssl rand -hex 24`), add to Netlify env and as a GitHub repo secret of the same name, plus `APP_URL` as a repo secret. |
| Web push | `node scripts/vapid-keys.mjs` on your laptop, put the three values in Netlify env. |
| `PRIVACY_EMAIL` | The address residents write to about their data (shown on /privacy). Netlify env, then redeploy. |
| `SENTRY_DSN` | Optional. A Sentry project's DSN into Netlify env. Without it nothing is reported anywhere. |
| Domain and email | `docs/runbooks/domain-setup.md`; verify the domain in Resend. Until then the Netlify address is used. |

## 4. People (send, then wait)
- **Telugu reviewer:** forward `docs/runbooks/telugu-review.md`; run `npm run i18n:export`, send the sheet, import with
  `npm run i18n:import -- --reviewer "Name"`.
- **Lawyer:** send `/privacy`, `/terms` and `docs/legal/dpa-draft.md` and ask: retention for receipts, ledger and audit
  records; the free-tier AI wording; whether the pilot agreement's 30-day deletion promise is enough. This repo gives no
  legal advice.

## 5. Decide
- **Free trial length:** 30 days is the safer default for a committee-run product, because a full billing cycle and a
  monthly report should happen inside the trial; two weeks rarely shows both.
- **Opening fund on the monthly report** (next-steps E9): show the society's bank balance on a report residents forward, yes or no.

## 6. First society
Flats list (Excel), the society's real UPI ID, the committee's names, and about ten real Telugu voice notes and twenty UPI
screenshots from them for the accuracy checks (with their permission).

## 7. Housekeeping
Delete the stray remote branches `claude/t5-hardening` and `main-oswu8q` (both fully merged into `main`) in GitHub →
Branches. `claude/serene-knuth-lkvkb3` has one commit that is not in `main`: look before deleting.
