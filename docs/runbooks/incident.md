# Incidents: what to do in the first hour

*For the founder (and anyone helping) when something goes wrong with a live society. Calm, in order, written down.
Linked from the next-steps plan §8.6. Severity 1 means money is wrong, people can't log in, or someone can see data
that isn't theirs: drop everything else.*

## Always, first
1. **Write the time and what you saw** in a note (this file's log at the bottom, or a private doc).
2. **Tell the committee** in one plain sentence if residents are affected: what's wrong, that you're on it, when
   you'll update them. Never guess a cause in public.
3. **Don't delete or "fix" data by hand.** Money is corrected only with logged adjustments; everything else through
   the app or a reviewed migration.

## Site down or very slow
- Check the host (Netlify status, the deploy log) and the database (Supabase status, the project's health page).
- If the last deploy caused it: publish the previous deploy in Netlify (Deploys → the last good one → Publish deploy;
  it reuses that build, so it shouldn't need a new one **[VERIFY whether it uses credits on your plan]**).
- If the database is paused or down: Supabase dashboard → restore/resume; if it's the free plan pausing, upgrade
  (next-steps plan Y1).
- Update the committee when it's back, and note how long it was down.

## Login codes not arriving
- Tell residents to use **Sign in with Google** for now.
- Check Resend (sending paused? daily cap reached on the free plan?) and Supabase → Authentication → Rate Limits.
- Once fixed, send one test code to yourself before saying so.

## Money check failed (the "Money check" workflow is red, or its email arrived)
1. Ask the treasurer to **pause confirmations** (not payments: residents can keep paying; confirming waits).
2. As the service role, run `select * from public.money_invariants();` to see which society and rows.
3. Find the cause (a bug, a manual change, an import). Correct it with a balance correction (Committee → Payments →
   Correct a flat's balance, approved by a second member), never by editing a row; the ledger refuses edits anyway.
4. Re-run the "Money check" workflow; when it's green, tell the treasurer to carry on.
5. If a resident saw a wrong amount, the committee tells them what happened and that it's corrected.

## Someone saw data that isn't theirs (severity 1)
1. **Stop it:** take the page or feature down (publish the last good deploy; for AI features, `AI_ENABLED=false`).
2. Work out **what** was seen, **by whom**, and **for how long** (the audit log, Supabase logs).
3. Tell the affected society's committee the same day, in writing.
4. Under India's DPDP Act a personal-data breach must be reported to the Data Protection Board and to the people
   affected. **Get legal advice the same day** on the exact form and timing **[VERIFY with the lawyer: DPDP Rules]**.
5. Fix the cause, add a test that would have caught it (the row-level security tests in `packages/db/tests/rls.test.ts`
   are the usual place), and write down what changed.

## A key leaked (pasted in chat, committed, shown on screen)
- Rotate it at the provider straight away; update the site and repo secrets; redeploy if it's a build-time value.
- For the Supabase service-role key: rotate, then check the audit log and database logs for use since the leak.

## Afterwards (within a week)
- A short note: what happened, impact, cause, fix, what stops it happening again. Add a test or a check if one would
  have caught it. Tell the committee the outcome.

## Log
| When (IST) | What | Impact | Fixed when | Follow-up |
|---|---|---|---|---|
| | | | | |
