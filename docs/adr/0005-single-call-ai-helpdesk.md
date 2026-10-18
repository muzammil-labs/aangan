# 0005: One structured Gemini call per ticket; duplicates and routing in SQL

**Status:** Accepted, 2026-10-19

## Context
The CivicPulse MVP ran four sequential Gemini calls per report (classify, duplicate check, grounded severity, routed report). For a society helpdesk that is slow and costly, and duplicate detection and routing don't need a model: the society's own data answers them.

## Decision
- All Gemini access goes through `packages/ai` (`@aangan/ai`): client, model ladder, timeouts, output parsing, and later caching, quotas and usage logging.
- A helpdesk ticket gets **one** structured call (category, priority, description, bounding box) validated with zod. Start on Flash-Lite and escalate to Flash only on low confidence.
- **Duplicate check** is a SQL query (same society, category and area, open, last 72 hours). **Routing** is a lookup in the society's assignment rules.
- If the model fails or the plan's quota is used up, the ticket is still created as "Uncategorised". AI never blocks a complaint.
- Real residents' photos go only to a paid or Vertex key, never to a free tier whose data may be used for training.
- `MOCK_AI` exists for unit tests and CI only, not as a product mode.

## Consequences
- Roughly a quarter of the model cost and latency of the MVP chain.
- Civic Mode keeps its four-step chain for now and moves onto the same gateway when it is reworked.
