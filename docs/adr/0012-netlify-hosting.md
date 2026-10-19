# 0012: Netlify instead of Vercel

**Status:** Accepted, 2026-10-20 (supersedes the host choice in [ADR 0010](0010-hosting-until-first-society.md))

## Context
- The founder prefers Netlify to Vercel.
- Vercel's free Hobby plan is for non-commercial use, which is why ADR 0010 only allowed it while building.
- Netlify supports Next.js 16 through its OpenNext-based runtime, which installs automatically, and is a launch partner of Next.js's adapter API ([Netlify changelog](https://www.netlify.com/changelog/next-js-16-deploy-on-netlify/), [Next.js across platforms](https://www.nextjs.org/blog/nextjs-across-platforms)).

## Decision
- Staging and the first society run on **Netlify**, deployed from GitHub with the root `netlify.toml`.
- The code stays host-neutral: Dockerfile and `output: "standalone"` remain for Cloud Run; all addresses come from `APP_URL`, with Netlify's `URL` and `DEPLOY_PRIME_URL` as fallbacks.
- Serverless time limit: Netlify functions default to about 10 s, so AI photo reading has one 8 s budget across both models (`budgetMs` in `classifyComplaintPhoto`); if it runs out, the form keeps its keyword suggestion.

## To verify before the first paying society
Not confirmed when this was written; check on [netlify.com/pricing](https://www.netlify.com/pricing/):
- the free plan's rules for commercial use;
- what happens when the free allowance is used up (paused site versus charges);
- the function time limit for server actions, and image-optimisation limits for `next/image`.
If the terms don't suit a paying society, the fallbacks in ADR 0010 apply (Cloud Run, Vercel Pro).

## Consequences
- Hosting stays ₹0 while building. `netlify.toml` is new; nothing else in the app is Netlify-specific.
- The Netlify build is untested until the first deploy; expect to adjust `netlify.toml` (monorepo base and build command) once.
