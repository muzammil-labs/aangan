# Architecture decision records

One file per decision that is expensive to reverse. Each records the context, the decision and its consequences. Add a new record (next number) instead of rewriting an accepted one; mark the old one "Superseded by NNNN".

| # | Decision | Status |
|---|---|---|
| [0001](0001-monorepo-npm-workspaces-turborepo.md) | Monorepo with npm workspaces and Turborepo | Accepted |
| [0002](0002-supabase-postgres-mumbai.md) | Supabase (Postgres, Mumbai) for database, auth and storage | Accepted |
| [0003](0003-cloud-run-hosting.md) | Google Cloud Run (asia-south1) for hosting | Accepted |
| [0004](0004-payments-direct-upi-then-razorpay-route.md) | Dues go straight to the society: direct UPI first, Razorpay Route later | Accepted |
| [0005](0005-single-call-ai-helpdesk.md) | One structured Gemini call per ticket; duplicates and routing in SQL | Accepted |
| [0006](0006-authentication.md) | WhatsApp reverse OTP login; 2FA for money roles | Accepted |
| [0007](0007-payment-gateway.md) | Razorpay primary, Cashfree backup, behind a gateway adapter | Accepted |
| [0008](0008-free-tier-first.md) | Free tiers first, upgrades paid by revenue; ₹0 trials enforced in code | Accepted |
| [0009](0009-launch-channels-and-store-rules.md) | Launch through the installable web app; store listings follow and meet Play/Apple rules | Accepted |
| [0010](0010-hosting-until-first-society.md) | Free host while building; production host chosen at the first society (adjusts 0003) | Accepted; host superseded by 0012 |
| [0012](0012-netlify-hosting.md) | Netlify instead of Vercel for staging and the first society | Accepted |
| [0011](0011-civicpulse-separate-project.md) | CivicPulse is a separate project; Aangan keeps its own AI photo classifier | Accepted |
