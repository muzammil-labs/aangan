# 0008: Free tiers first, upgrades paid for by revenue; ₹0 trials enforced in code

**Status:** Accepted, 2026-10-19

## Context
The founder wants the 30-day trial to be free for societies **and** to cost the founder nothing. Earlier estimates put a trial at about ₹150–300, mostly paid WhatsApp messages, plus about ₹2,100/month for Supabase Pro from the first society. Real residents' data still needs backups and limits that don't fail silently.

## Decision
- **Infrastructure stays on free tiers until the first paying society:**
  - Supabase free (2 projects: staging + production)
  - Cloud Run, Cloudflare, R2 (10 GB), Upstash, Resend (3,000/month)
  - Sentry, PostHog, Better Stack
- **Our own nightly encrypted `pg_dump` to R2** replaces the backups the Supabase free tier lacks. Restores are drilled monthly.
- **Paid upgrades are triggered by revenue or by limits:**
  - Supabase Pro with the first paying society, or at 400 MB / 40k monthly users.
  - Every other service at 80% of its free limit.
- **Trials have no paid channels.**
  - WhatsApp messages are sent only inside the free 24-hour window that opens when the user messages us (for example at login). Meta doesn't charge for utility templates delivered inside an open customer-service window **[VERIFY current rule]**.
  - Otherwise trials use push, the in-app inbox and email.
  - AI runs only on Google for Startups credits; without credits, trials use rules-based categorisation.
  - No SMS.
- **Enforced in code:**
  - A single `spend.check()` refuses paid calls for trial societies.
  - Every paid call writes a `cost_event`.
  - A database trigger rejects non-zero costs for trial societies.
  - A nightly job alerts if any trial shows a cost above ₹0.
- Details: [specs/architecture.md §5.2–5.3](../specs/architecture.md), [specs/database.md §10–11](../specs/database.md).

## Consequences
- **Trials cost ₹0 cash.** Fixed business costs (domain, Play Store account, later the Apple account) remain but aren't per-trial.
- **Trial societies see fewer WhatsApp alerts than paying ones.** That's acceptable, and it becomes a visible reason to upgrade.
- **Free-tier limits cap how many trials can run before the first payment:** about 20–25 societies of 100 flats for a year. Alerts give warning, and new trials pause before anything costs money.
- **Vendors can change their free tiers.** Our own backups and the adapter layers keep migrations possible.
