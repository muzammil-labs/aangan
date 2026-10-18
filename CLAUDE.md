# CivicPulse

AI-powered civic issue reporting for Indian cities: a photo goes through a 4-step Gemini chain (classify → duplicate check → grounded severity → routed municipal report) streamed to the UI as SSE.

@civicpulse/AGENTS.md

## Layout

The Next.js app lives in `civicpulse/` — run every npm command from there. The repo root only holds deploy config (`vercel.json`, `netlify.toml`, both pointing at `civicpulse/`), the devcontainer, and this file.

- `civicpulse/app/api/analyze/route.ts` — the agent chain; streams `classify`, `duplicate_check`, `severity_streaming`, `severity_assessment`, `final_report` events. Every Gemini call has fallback models and must never break the stream.
- `civicpulse/lib/analyze-helpers.ts` — pure logic used by the route (distance/duplicates, model-JSON parsing, department routing, urgency/assessment parsing). Put new non-Gemini logic here so it stays testable.
- `civicpulse/lib/report-context.tsx` — client state; confirmed reports and comments persist in `localStorage` (no backend DB, no auth).
- `civicpulse/components/` — UI; `components/ui/` is shadcn.
- `civicpulse/tests/` — Vitest unit tests.

## Commands (from `civicpulse/`)

- `npm run dev` — dev server
- `npm test` — Vitest
- `npm run lint` / `npm run typecheck`
- `npm run build` — production build

CI (`.github/workflows/ci.yml`) runs lint, typecheck, test and build on every push and PR.

## Environment

- `GEMINI_API_KEY` — required for real analysis.
- `MOCK_AI=true` — `/api/analyze` returns a canned 4-step stream without calling Gemini; use it for UI work and in CI.

`.env*` files are gitignored; never commit keys.

## Conventions

- TypeScript strict, Tailwind v4, Next.js 16 — read `civicpulse/node_modules/next/dist/docs/` before using Next APIs (see AGENTS.md).
- Keep the SSE event names and payload shapes stable; `components/upload-section.tsx` parses them.
- Add or update tests in `civicpulse/tests/` when changing helper logic.
