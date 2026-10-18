# Platform spec: everything else a complete service needs

Part of the [Aangan plan](../product-plan.md). Security, login, payments, design, database, architecture and operations have their own specs; this file is the checklist of the remaining building blocks and the API conventions.

**Legend:** **v1** = before the first society goes live · **v1.x** = within the first 2 months of launch · **Later** = when the need is real.

## 1. Capability checklist

### Product infrastructure

| Capability | What it means for Aangan | Tool / approach | When |
|---|---|---|---|
| Multi-society data | Every record belongs to a society; one person can belong to several | Postgres + RLS ([security.md](security.md)) | v1 |
| Notifications | One `notify()` call fans out to push, WhatsApp, email and the in-app inbox, following each person's preferences and quiet hours (10 pm–7 am, except emergencies). **Trial societies never get paid WhatsApp messages**: only the free 24-hour window, push, inbox and email ([architecture.md §5.3](architecture.md)) | `packages/notify`; FCM, WhatsApp Cloud API, Resend | v1 |
| Email that arrives | Sending domain with SPF, DKIM and DMARC; separate subdomain for transactional email | Resend + Cloudflare DNS | v1 |
| In-app inbox | Every notification is also listed in the app, so nothing depends on push alone | Postgres + Supabase Realtime | v1 |
| File storage | Private buckets, pre-signed uploads, image re-encoding, signed URLs | Cloudflare R2 | v1 |
| Background jobs | Invoice runs, reminders, deadline checks, reconciliation, retention clean-up, backups | Supabase `pg_cron` + Edge Functions; GitHub Actions for backups | v1 |
| Feature flags | Turn modules on per society or plan; switch off a broken feature without a deploy | PostHog feature flags (backed by plan entitlements in Postgres) | v1 |
| Plans and limits | What each plan includes; AI/WhatsApp/storage caps; trial clock | `entitlements` table + checks in server code | v1 |
| Search | Residents by name or flat; complaints by text; invoices by number | Postgres full-text search + trigram indexes | v1 |
| Languages | English + Telugu at launch; Hindi + Urdu (right-to-left) in v1.x | `next-intl`, [ui-ux.md §6](ui-ux.md) | v1 / v1.x |
| Excel import/export | Flat list import (template that copes with MyGate/ADDA exports); export of residents, dues, ledger and complaints to Excel/CSV | SheetJS on the server | v1 |
| PDF generation | Invoices, receipts, poll results, monthly summary | `@react-pdf/renderer` (server) | v1 |
| Audit trail | Who did what, when; visible to the committee | `audit_log` ([security.md](security.md)) | v1 |
| Data export and deletion | Society-level export (JSON + Excel) on request or when leaving; individual export and account deletion | Server job → signed download link | v1 |
| Admin back office | Societies, plans, trials, billing state, support "act as", AI/WhatsApp usage and cost, feature flags | `/platform` route group | v1 |
| Product analytics | Funnels (join → first complaint; invoice → paid); retention; masked session replay | PostHog (EU/US cloud; no personal data in events) | v1 |
| Error tracking | Front-end and server errors with release tags | Sentry | v1 |
| Rate limiting | Per IP, user and society | Upstash Redis ([security.md](security.md)) | v1 |
| Realtime updates | Ticket status, payment confirmed, approvals | Supabase Realtime | v1 |
| Offline support | Cached Home/Dues/Notices; queued complaint submissions | Service worker (Serwist) + IndexedDB | v1.x |

### Apps and channels

| Capability | What it means | Tool / approach | When |
|---|---|---|---|
| Installable web app (PWA) | Add to home screen, offline cache, web push (Android; iPhone only once installed) | Next.js + Serwist | v1 |
| **Android app on the Play Store** | Trust ("is it on Play Store?"), reliable push, camera | **Capacitor** app with native features; Play **organisation** account (D-U-N-S) or a 12-tester, 14-day closed test on a personal account | **v1.x, about days 18–25** (the installable web app is the launch-day vehicle) |
| **iPhone app on the App Store** | Reliable push for iPhone users (common in the IT corridor) | Capacitor iOS build that passes Apple 4.2 (native push, camera, Face ID unlock, offline screen), 4.8 (Sign in with Apple) and 5.1.1(v) (in-app deletion) | **Month 3** |
| WhatsApp channel | Login, notifications, payment links; later a bot for complaints and dues | WhatsApp Cloud API | v1 (bot later) |
| Deep links | A WhatsApp/push message opens the exact ticket or invoice in the app or browser | Universal Links / App Links + web URLs | v1 |
| Marketing website | Landing, pricing, Telugu landing page, "Start free trial", legal pages, help centre | Same Next.js app, `(marketing)` group | v1 |
| Search-engine visibility | Titles, descriptions, sitemap, `robots.txt`, structured data (Organization, SoftwareApplication, FAQ), fast pages | Next.js metadata API (`ecc:seo` checklist) | v1 |
| Help centre | Short articles + 1-minute videos in English and Telugu: joining, paying, raising complaints, treasurer tasks | Markdown pages in the marketing site | v1 |
| Referral programme | A committee member refers another society → 2 months free when it pays | Referral codes in `/platform` | v1.x |
| Status page | Public uptime and incident updates | Better Stack status page | v1 |

### Business and legal (missing pieces found in the deep check)

| Item | Why | When |
|---|---|---|
| **Data Processing Agreement** (society = Data Fiduciary, Aangan = Data Processor) | DPDP compliance; committees will ask | v1 |
| **Society contract / Terms of Service** | Uptime promise (99.5%), **the data belongs to the society and can always be exported**, liability limits, fees, termination | v1 |
| Privacy Policy, Refund Policy, Grievance Officer page | Legal; gateways require them before activation | v1 |
| **Trademark filing** for "Aangan" (classes 9 and 42) | A search alone doesn't protect the name | Month 1 |
| Company email on the domain (Google Workspace or Zoho Mail) | Credibility with committees | Week 1 |
| Google Play developer account (one-time) and Apple developer account ($99/yr) | Needed to publish the apps | Play: week 2 · Apple: month 2 |
| Proposal template for committee meetings | Committees approve spending in meetings | v1 |
| **D-U-N-S number** and organisation developer accounts (Google Play, Apple) | Avoids Play's 12-tester rule; apps listed under the company | Right after incorporation |
| Play **Data safety form** + web account-deletion page (`/account/delete`) | Required by Google Play; mirrors the privacy policy | Before the Play listing |
| Store name "Aangan: Society Manager" + trademark search covering the existing "Aangan — Home Manager" app | Avoid a name dispute | Week 1 |
| Free-tier capacity table and weekly usage check | Keeps the ₹0 trial true ([database.md §12](database.md)) | v1 |
| Cyber-liability insurance | Covers breach costs | After ~20 societies |
| Gate hardware policy (module later) | Who buys the guard tablet and SIM; Aangan can supply a ~₹8–10k Android tablet at cost | With the gate module |
| MyGate/ADDA migration guide | What can be exported from each, and how Aangan imports it | v1 (flats/residents); later (history) |

## 2. How the app talks to its back end

Aangan is one Next.js app talking mostly to itself, so most interactions don't need a REST API.

| Interaction | Use | Why |
|---|---|---|
| Forms and actions inside the app (raise complaint, approve, confirm payment) | **Server Actions** with zod input schemas | Built-in origin checking, typed end to end, no separate API to secure |
| Reads for pages | Server Components querying Supabase with the user's session (RLS applies) | Data never leaves the server unfiltered |
| Live updates | Supabase Realtime subscriptions (RLS applies) | No polling |
| **Webhooks** (Razorpay, Cashfree, WhatsApp) | Route handlers under `/api/webhooks/*` | Signature-verified, idempotent, respond in < 5 s and queue the work |
| Mobile app | The same web app inside Capacitor, so it uses the same Server Actions and cookies | No second API to maintain |
| Future partner API (FM companies, accounting tools) | Versioned REST under `/api/v1/*` | Only when a partner needs it |

**Conventions for anything under `/api`** (from the `ecc:api-design` checklist):
- Plural, kebab-case nouns (`/api/v1/work-orders/:id`); verbs only for actions (`/api/v1/invoices/:id/void`).
- Correct status codes: 201 + `Location` on create, 401 vs 403, 404, 409 conflict, 422 validation, 429 with `Retry-After`.
- One error shape everywhere, including Server Action results:
  ```json
  { "error": { "code": "utr_already_used", "message": "That UTR was already used for B-402.", "details": [{ "field": "utr", "code": "duplicate" }], "requestId": "req_…" } }
  ```
  Messages are user-safe and translatable; the `code` is stable for the client.
- **Idempotency:** every create/payment action takes an `Idempotency-Key` (Server Actions generate one per form submit), stored for 24 h, so a double tap or retry never creates two complaints or two payments.
- **Pagination:** cursor-based for feeds (complaints, notices, audit log); offset with page numbers only for small admin tables.
- **Versioning:** `/api/v1` from the first partner endpoint; additive changes don't bump the version; at most two versions live.
- **Rate-limit headers** on every `/api` response.
- Documented with an OpenAPI file generated from the zod schemas when the first partner API ships.

## 3. Data model

Every table behind these capabilities (entitlements, usage and cost tracking, inbox, idempotency keys, imports and exports, bank-statement matching, referrals, support sessions, and the gate tables for later) is specified in [database.md](database.md).

## 4. Performance budgets

| Measure | Target |
|---|---|
| JS on resident routes | < 200 KB gzipped |
| Largest Contentful Paint (mid-range Android, 4G) | < 2.5 s |
| Interaction to Next Paint | < 200 ms |
| Server Action p95 | < 400 ms (excluding AI) |
| AI complaint analysis | First result streamed < 3 s; done < 8 s |
| Test devices | A ₹10–12k Android phone, an older iPhone, and a 1366×768 laptop |
