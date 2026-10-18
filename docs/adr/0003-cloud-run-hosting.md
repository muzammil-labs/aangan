# 0003: Google Cloud Run (asia-south1) for hosting

**Status:** Accepted, 2026-10-19

## Context
The app needs commercial-use hosting close to Hyderabad, low idle cost, and long-lived streaming responses (the AI helpdesk streams over SSE). Vercel's Hobby plan forbids commercial use; the MVP already ran on Cloud Run.

## Decision
- Build a container from the root `Dockerfile` (Next.js `output: "standalone"`) and run it on **Cloud Run in asia-south1 (Mumbai)**.
- Two services: `aangan-web-staging` (deployed from every merge to `main`) and `aangan-web` (production, promoted manually from a build that passed staging).
- Cloudflare in front for DNS, CDN, WAF and DDoS protection.
- Secrets in Google Secret Manager, mounted as environment variables.

## Consequences
- Scales to zero, so staging costs close to nothing; the free tier covers early production traffic.
- Google for Startups credits apply to hosting and to Gemini on Vertex AI.
- Cold starts add latency on the first request after idle; set a minimum of one instance on production once societies are live.

## Update (2026-10-19)
Cloud Run needs a ₹1,000 prepayment to open a billing account in India. Until the first real society signs up, development runs on Vercel Hobby, and the production host is chosen at that point ([ADR 0010](0010-hosting-until-first-society.md)). The Dockerfile stays ready for Cloud Run.
