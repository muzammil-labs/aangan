# Aangan

**Your society, run transparently.** Complaints fixed, dues collected and money accounted for, for gated communities and apartments, in English, తెలుగు, हिंदी and اردو. Launching in Hyderabad.

- **AI helpdesk:** photo → category, priority, assignee and deadline; staff close with photo proof.
- **Dues:** UPI pay links straight to the society's account, instant receipts, defaulter list.
- **Transparency:** residents see what was collected and spent.
- **Notices and polls** with read receipts.
- **Civic Mode** (`/civic`): the original [CivicPulse](docs/civicpulse.md) for reporting road and street issues to the city.

Plan, pricing and roadmap: [docs/product-plan.md](docs/product-plan.md) · Decisions: [docs/adr](docs/adr/README.md)

## Develop

Requires Node 22+.

```bash
npm install
cp .env.example apps/web/.env.local   # then fill in GEMINI_API_KEY, or set MOCK_AI=true
npm run dev                           # http://localhost:3000
```

| Command | What it does |
|---|---|
| `npm run dev` | Next.js dev server for `apps/web` |
| `npm test` | Unit tests (Vitest) in every workspace |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |
| `npm run build` | Production build |
| `npm run check` | Everything CI runs |

## Layout

```
apps/web          Next.js 16 app: Aangan (/) and Civic Mode (/civic)
packages/ai       @aangan/ai: Gemini client, model fallback, output parsing
packages/ui       @aangan/ui: design system (Courtyard teal tokens, shadcn primitives)
docs/             product plan, ADRs
```

## Deploy

The root `Dockerfile` builds a standalone Next.js server for Google Cloud Run (asia-south1). See [ADR 0003](docs/adr/0003-cloud-run-hosting.md).
