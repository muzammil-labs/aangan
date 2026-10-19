# 0010: Hosting before the first society: Vercel Hobby for development; production host chosen at the first sign-up

**Status:** Accepted, 2026-10-19 (adjusts [ADR 0003](0003-cloud-run-hosting.md)). The free host is now Netlify, not Vercel: see [ADR 0012](0012-netlify-hosting.md).

## Context
- Google Cloud asks for a **₹1,000 prepayment** to open a billing account in India (UPI/net banking). Google's billing docs say prepay credit is non-refundable and expires after a year. The founder doesn't want to spend that now.
- There are **no clients yet**, so nothing commercial is being served.
- Vercel's free **Hobby** plan needs no card and runs Next.js natively, but its fair-use rules forbid *commercial* use, which includes serving a real paying (or trial) society.

## Decision
- **While building (no real societies):** deploy to **Vercel Hobby** from GitHub.
  - Every push gets a preview URL, and `main` is the staging site (`<project>.vercel.app`).
  - Only the founder and test users touch it.
- **Before the first real society starts its trial,** move production to a host that allows commercial use. Options:

  | Option | Cost | Notes |
  |---|---|---|
  | Google Cloud Run (the root `Dockerfile` is ready) | ₹1,000 prepayment, then free tier | The original plan in ADR 0003; best Mumbai latency |
  | Vercel Pro | ~$20/month | Zero migration work |
  | Another free host that allows commercial use **[VERIFY terms]** | ₹0 | Re-check free-tier rules at the time |

- **The code stays host-neutral:**
  - Next.js `output: "standalone"` and the Dockerfile.
  - No Vercel-only APIs.
  - All URLs come from `APP_URL` (`@aangan/config`).
  - Moving hosts is a deploy-target change, not a code change.
- Google sign-in still works without a billing account: OAuth clients don't need billing.

## Consequences
- ₹0 spent while building.
- One deliberate decision point at the first sign-up, recorded in a follow-up ADR.
- Preview deployments make phone testing easy during the one-week build.
