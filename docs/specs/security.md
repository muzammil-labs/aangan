# Security spec

Part of the [Aangan plan](../product-plan.md). Login and permissions are in [auth.md](auth.md); money flows in [payments.md](payments.md).

## Summary

- **One database, many societies.** Every tenant table carries `society_id`, and Postgres Row-Level Security (RLS) is on for every table. CI proves a user of society A can't read or write society B. Tenant isolation is the most important control in this product.
- **Aangan never holds residents' money** ([ADR 0004](../adr/0004-payments-direct-upi-then-razorpay-route.md)). That keeps the highest-impact fraud and regulatory risk out of scope.
- **Least data.**
  - Collect only what a society needs.
  - Strip location data from photos.
  - Mask phone numbers from guards and other residents.
  - Store nothing on children beyond a first name.
- **Everything sensitive is recorded** in an append-only audit log the committee can read.
- **India-specific duties:**
  - The DPDP Act 2023 and Rules: Aangan processes data on the society's behalf.
  - CERT-In's **6-hour incident-reporting rule** and **180-day log retention** **[VERIFY current directions]**.
- **Target standard:** OWASP ASVS level 2 for the web app and APIs (checklist in section 3).

## 1. What data we hold

| Data | Sensitivity | Stored in | Who can see it | Kept for |
|---|---|---|---|---|
| Resident name, flat, relation (owner/tenant/family) | Personal | Postgres | Same-society members (directory, if the resident allows), committee | Membership + 90 days |
| Phone number | Personal, high abuse value | Postgres (encrypted column) | The resident and committee; **masked** for guards and other residents | Membership + 90 days |
| Email | Personal | Postgres | The resident, committee | Membership + 90 days |
| Complaint photos and text | Personal (photos of homes) | R2 (private bucket), Postgres | Raiser, assignee, committee/FM | 2 years, then deleted |
| Dues, invoices, receipts, ledger | Financial records | Postgres | The flat's members, treasurer, committee, auditor | **8 years** for accounting/GST records **[VERIFY with CA]** |
| UTR numbers and bank-statement uploads | Financial | R2 (private), Postgres | Treasurer, committee | 8 years |
| Society KYC (PAN, bank details, registration) | Sensitive business | Separate private R2 bucket; Postgres (masked) | Treasurer, president, platform admin | Contract + 8 years |
| Gate logs and visitor photos (gate module, later) | Personal | Postgres, R2 | Guards (own gate, today only), committee | 1 year |
| Audit log | Security | Postgres (append-only) | Committee (own society), platform admin | 3 years |
| Application and security logs | Security | Cloud Logging (India region) | Platform admin | At least 180 days (CERT-In) |
| AI usage records | Operational | Postgres (no photos) | Platform admin | 1 year |

**Children:** family members under 18 are stored by first name only (no phone, email or photo). Processing children's data under DPDP needs verifiable parental consent **[VERIFY]**.

## 2. Threat model

| Area | Threat | Impact | Controls |
|---|---|---|---|
| Multi-tenancy | A bug or crafted request reads another society's data | Severe: trust-ending breach | RLS on every table through a `SECURITY DEFINER` membership check; no service-role key in request paths; per-table isolation tests in CI; UUID identifiers |
| Login | OTP pumping, account takeover, SIM swap | High | WhatsApp reverse OTP (no SMS to pump); per-number and per-IP limits; Turnstile; 2FA for money roles; re-authentication for sensitive actions ([auth.md](auth.md)) |
| Joining | A stranger joins a society and browses the directory | High | Join requests need committee approval unless the phone matches the imported flat list; pending members see nothing |
| Payments | Fake UTR or edited screenshot; the same payment confirmed twice; treasurer fraud | High | UTR unique per society; screenshots never auto-confirm (reading one only fills the form, and the payee check is code against the society's saved UPI ID, so a model fooled by text in the picture can at worst hide a warning from the resident, never confirm anything: the treasurer still checks the bank); bank-statement matching; maker-checker on offline entries, waivers and refunds; invoices and receipts can't be edited |
| Bank-detail change | Attacker changes the society's UPI ID so dues go elsewhere | Severe | Needs president + treasurer approval, a 24-hour cooling-off period and a notice to every committee member |
| Uploads | Malware, oversized files, location leaks | Medium | Pre-signed direct upload to R2; type, magic-byte and size checks; images re-encoded server-side (removes EXIF); PDFs only for documents; private buckets with short-lived signed URLs |
| XSS and injection | Script in a complaint or notice; SQL injection | High | React escaping; notices are plain text plus limited, sanitised markdown; strict CSP; parameterised queries only (Supabase client / Drizzle) |
| CSRF | Forged state change from another site | Medium | `SameSite=Lax` httpOnly session cookies; Server Actions' built-in origin check; custom-header requirement on JSON APIs |
| AI | Prompt injection through text in a photo; model returns junk | Low–medium | Output validated with zod; the model only *suggests* category and priority, never triggers actions, never sees other residents' data |
| Platform admin | Admin account compromise | Severe | Passkey or hardware-key 2FA; separate admin route group; "act as" support access is read-only by default, needs a reason and is audited |
| Supply chain | Malicious or vulnerable npm package | Medium | Lockfile and `npm ci`; Dependabot; `npm audit` in CI fails on critical; install scripts reviewed (npm `allowScripts`) |
| Cloud | Leaked secret; public bucket; over-privileged service account | High | Secrets only in Secret Manager; gitleaks in CI; buckets private by default; least-privilege service account per environment |
| Availability and cost | DDoS; runaway bills | Medium | Cloudflare in front; Cloud Run max-instance cap; per-society AI and WhatsApp quotas with alerts |

## 3. Controls checklist (ASVS level 2)

**Access control and tenancy**
- [ ] RLS is enabled on 100% of tables, and a CI check fails if any table lacks it.
- [ ] Permission checks go through one SQL function, `has_permission(society_id, 'perm.key')`. RLS policies and server code both use it.
- [ ] Every table has isolation tests: select, insert, update and delete across societies must all fail.
- [ ] Server code uses the service-role key only in webhooks and background jobs, each scoped to an explicit `society_id`.

**Input, output and files**
- [ ] zod schemas validate every Server Action, route handler, webhook payload and AI output.
- [ ] Uploads follow the pipeline in the threat model, with an allowlist of file types and size caps (10 MB image, 20 MB PDF).
- [ ] Error responses are generic and show a request ID; details go only to server logs.

**Transport and headers**
- [ ] HTTPS only, with HSTS (preload once the domain is stable).
- [ ] Content Security Policy:
  - `default-src 'self'`, nonce-based scripts, no `unsafe-eval`
  - `frame-ancestors 'none'`
- [ ] Other headers:
  - `X-Content-Type-Options: nosniff`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy` that allows camera and geolocation only on pages that need them
- [ ] CORS stays closed: the app is same-origin, and webhooks are server-to-server.

**Secrets and configuration**
- [ ] Secrets live in Google Secret Manager per environment. Staging and production never share keys.
- [ ] `.env*` files are ignored, and gitleaks runs in CI on every push.
- [ ] Secrets are rotated after any suspected leak and yearly.
- [ ] Payment and WhatsApp webhook signatures are verified on every call.

**Abuse and rate limits** (Upstash Redis, sliding window)

| Endpoint | Limit |
|---|---|
| Login start | 5 per 15 min per phone; 20 per 15 min per IP |
| OTP / code verify | 5 attempts per code, then the code is burned |
| AI (photos, Ask Aangan, notice drafts) | Per person per day: 15 questions, 10 complaint photos, 40 bill photos, 15 drafts, 40 complaint suggestions, 20 payment screenshots, 10 voice complaints; 500 per society (`take_ai_quota`, migrations 0016, 0020, 0025, 0027). A failed check refuses the AI call. |
| Complaint create | 20 per user per day |
| UTR submit / payment-link request | 10 per user per hour |
| Everything else | 300 per user per minute |

**Logging, audit and monitoring**
- [ ] `audit_log` is append-only (no UPDATE or DELETE grants) and records:
  - role changes and approvals
  - invoice, payment, refund and waiver actions
  - bank-detail changes and data exports
  - "act as" support sessions and settings changes
- [ ] Logs are structured, with request ID, user ID and society ID. Phone numbers, codes, tokens and document numbers are never logged.
- [ ] Logs are kept for at least 180 days in an India region **[VERIFY]**.
- [ ] Alert rules are listed in [operations.md](operations.md).

**Data protection**
- [ ] Data is encrypted in transit (TLS) and at rest (by the provider).
- [ ] Phone and KYC numbers are additionally encrypted at column level (Supabase Vault/pgsodium) and shown masked.
- [ ] Society-level and individual data export and deletion are built and tested. (Individual export and deletion: done, migration 0013 and /account. Society-level export: done, Committee → "Download everything", audit-logged by migration 0036, members file with names and emails. Society-level deletion: by the founder only, `docs/runbooks/society-deletion.md`, through `platform_erase_society` (migration 0038, service role, exact name required, dry run first) and `npm run db:erase-society`.)
- [ ] Scheduled jobs enforce the retention periods in section 1.

**Staff job links (migration 0019, `/j/<token>`)**
- [x] Staff act on one complaint without an account. The token is 32 random bytes; only its sha256 is stored (`job_links.token_hash`, never readable by signed-in users).
- [x] `job_view()` / `job_act()` run with the service role only; the route hashes the token first and the database derives the society and complaint from the link, never from the request.
- [x] A link dies on reassignment, closure, staff deactivation, a new link, or after 7 days. It is capped at 30 actions and 6 photos.
- [x] The holder sees the complaint's title, description, flat and photos, never the resident's name, email or phone. They can't comment, close, rate or reassign.
- [x] Opening the link (GET) changes nothing (WhatsApp's link preview fetches it); every action is a POST. `/j` sends `Referrer-Policy: no-referrer`, `Cache-Control: no-store` and `X-Robots-Tag: noindex`.
- [ ] Per-IP rate limit on `/j` (with the Upstash rate limits).

**Dependencies and build**
- [ ] Dependabot runs weekly. `npm audit --omit=dev` fails CI on critical findings, and install scripts are allowlisted.
- [ ] The Docker image runs as a non-root user (done) on a pinned Node LTS base.

## 4. DPDP Act compliance **[VERIFY with a lawyer]**

| Topic | How Aangan handles it |
|---|---|
| Roles | The **society** decides why and how residents' data is used (Data Fiduciary). **Aangan** processes it on the society's instructions (Data Processor), under a **Data Processing Agreement** signed at onboarding. For its own customers (committee contacts, billing), Aangan is the fiduciary. |
| Notice and consent | At signup, each resident sees a short notice (English and Telugu first, then Hindi and Urdu) listing what is collected and why. Optional uses (directory listing, product updates) get separate consents, versioned in the `consents` table. |
| Residents' rights | In the app, a resident can see, download and correct their data, withdraw consent, and delete their account after leaving the society. Financial records are kept as the law requires. Requests go to the society, and Aangan fulfils them within 7 days. |
| Timeline | DPDP Rules notified **13 Nov 2025**. Board provisions apply now; consent-manager rules from 13 Nov 2026; the main obligations (notice, consent, security safeguards, breach intimation, rights, retention, children) from **13 May 2027**. They cover processors too. Aangan complies from launch. |
| Terms and notice acceptance | Each acceptance stored with the document version and time (`terms_acceptances`); re-asked on a new version |
| Children | First name only (section 1). |
| Breaches | Notify affected societies and residents and the Data Protection Board within the prescribed timelines, and CERT-In within 6 hours for reportable incidents. |
| Where data lives | Primary data stays in India (Supabase Mumbai, Cloud Run Mumbai, logs in an India region). The R2 location hint is Asia-Pacific; review it if localisation rules tighten. |
| Grievance officer | Named on the website and in the app, with an email address and a 30-day response commitment. |

## 5. Incident response

| Severity | Example | First response |
|---|---|---|
| SEV1 | Data visible across societies; dues redirected; full outage | Within 30 minutes, any hour |
| SEV2 | One feature down (payments, login); suspected account takeover | Within 2 hours |
| SEV3 | Minor bug with a workaround | Next working day |

Steps:
1. **Contain:** turn the feature off with its feature flag, revoke keys, or block the account.
2. **Assess:** use the audit log to establish what data, which societies, and since when.
3. **Report:**
   - CERT-In within 6 hours if the incident is reportable.
   - Affected societies the same day.
   - The Data Protection Board as required.
4. **Fix and verify.**
5. **Write up within 5 days:** cause, timeline, and what changes.

The step-by-step runbook is in [operations.md](operations.md).

## 6. Backups and disaster recovery

| Target | v1 | After 20 paying societies |
|---|---|---|
| Max data loss (RPO) | 24 hours: our nightly encrypted `pg_dump` to R2 (the Supabase free tier has no backups; Supabase daily backups are added once on Pro) | 5 minutes (Supabase point-in-time recovery add-on) |
| Max downtime (RTO) | 4 hours | 1 hour |
| Restore drill | Monthly, into a scratch project, checking row counts | Monthly |
| Backup encryption | Encrypted (age) before upload to R2 | Same |

## 7. Security testing and release gates

| When | What runs |
|---|---|
| Every PR | Lint, typecheck, unit and RLS isolation tests, gitleaks, `npm audit` (critical fails the build) |
| Every production release | The end-to-end suite on staging, including permission tests for each role |
| Before the first society goes live | OWASP ZAP baseline scan against staging, plus a manual pass of this checklist |
| At about 20 societies or first funding | An external penetration test |
| Yearly | Access review (who has admin, which keys exist), key rotation, this document updated |

## 8. What ships when

| v1 (first society) | Later |
|---|---|
| RLS + isolation tests, rate limits, Turnstile, security headers and CSP, upload pipeline, audit log, encrypted and masked phone numbers, DPDP notice/consent/export/delete, nightly backups with a restore drill, incident runbook | Point-in-time recovery, external penetration test, passkeys for everyone, periodic access reviews, a responsible-disclosure page |

## 9. Assurance and certifications

Competitors (for example ADDA) advertise DPDP compliance and ISO 27001. Aangan's path:

| When | Step |
|---|---|
| Launch | This spec's v1 controls; public security and privacy page |
| Month 6 | **DPDP readiness review** by an external privacy consultant; fix findings |
| ~20 societies / first funding | External penetration test (VAPT report, which large societies and builders ask for) |
| When large customers ask | ISO 27001 certification |

### Web push (migration 0028)
- The server POSTs to each device's push address, so only the browsers' own push services are accepted (Google, Mozilla, Apple, Microsoft), checked in the server action and again by a database check. No request can be aimed at another host.
- A person can save and remove only their own devices (`save_push_subscription`, row-level security); a device moves to whoever signs in on it next. At most 10 devices a person.
- Notifications open only paths on our own site. The service worker caches nothing.
- The private VAPID key lives only in the site's environment, never in the repo.

### Rate limits (migration 0032)
- A fixed-window counter per (bucket, hashed key), service role only (`take_rate_limit`). Limits: email codes 5 per address and 15 per network in 10 minutes; code attempts 8 per address and 30 per network in 10 minutes; a staff job link 40 actions per link and 120 per network in 10 minutes; a resident 15 complaints an hour. AI features keep their own daily allowances (`take_ai_quota`).
- The limiter fails open: if the check can't run, the request goes ahead and the failure is logged, because locking everyone out of login is worse than skipping a limit briefly. Keys are hashed, so no address, email or token is stored in clear.

### Error monitoring and money checks
- Error reports (`lib/error-report.ts`) carry only the error type, a scrubbed message (emails, phone-like and long numbers, and query strings blanked), the route, the error digest and a kind. No request bodies, headers, cookies, user ids or IP addresses. Off without `SENTRY_DSN`. Browser errors go through our own `/api/report-error` (size-capped and rate limited), so no third-party host is added to the Content-Security-Policy.
- The nightly money check (`/api/jobs/money-check`) is behind `JOBS_SECRET` like the other job routes; its failure email carries counts and problem kinds only.
- The pilot review (`/admin/review/<society>`) is for platform admins only and shows counts, never names or per-person activity.

