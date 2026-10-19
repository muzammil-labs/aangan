# ADR 0011: CivicPulse is a separate project

- **Status:** Accepted
- **Date:** 2026-10-19
- **Supersedes:** the "Civic Mode at /civic" parts of ADR 0001, ADR 0005 and product-plan.md §0

## Context

Aangan started from the CivicPulse MVP (AI road-issue reporting) and kept it inside the same app as "Civic Mode" at `/civic`. In practice that mixed two products: a separate brand, palette and fonts, its own AI chain, map libraries and third-party hosts in Aangan's security policy, and links from Aangan's landing page into CivicPulse. The founder confirmed that CivicPulse is a different project.

## Decision

- Remove Civic Mode from this repository: its pages, `/api/civic/analyze`, components, client state, tests, map libraries and CivicPulse styles. It lives on in its own project; the code is in this repo's history before this change.
- Keep `@aangan/ai`. Aangan gets its own photo classifier (`classifyComplaintPhoto`): one vision call that maps a complaint photo to Aangan's 12 complaint categories, a title and a description, which the resident confirms. Duplicate checks, municipal severity and department routing were city concepts and are not carried over.
- Expected fix dates stay rule-based: each category's target hours (`ticket_categories.sla_hours`) set the due time; `dueStatus` words it ("Due today, 6:00 pm", "Overdue by 3 hours").

## Consequences

- The CSP no longer allows unpkg, map tiles or the geocoder; geolocation is disabled in Permissions-Policy.
- Five map/animation packages are gone, so builds are smaller.
- Product-plan item 18 (Civic Mode) is out of Aangan's roadmap; if the two products ever integrate, it will be through an API, not shared code.
