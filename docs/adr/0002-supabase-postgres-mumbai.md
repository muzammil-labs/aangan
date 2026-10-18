# 0002: Supabase (Postgres, Mumbai) for database, auth and storage

**Status:** Accepted, 2026-10-19

## Context
The product is multi-tenant (one database, many societies), handles money records and personal data covered by India's DPDP Act, and must ship fast with a solo builder.

## Decision
- **Supabase** in the **Mumbai (ap-south-1)** region: Postgres, Auth, Storage, Realtime, Edge Functions and `pg_cron`.
- Every tenant table carries `society_id`, and **Row-Level Security** is enabled on every table. CI runs isolation tests proving a user of society A cannot read or write society B.
- Schema and migrations are SQL in git (Drizzle for typed queries).
- Separate Supabase projects for staging and production.

## Consequences
- Tenant isolation is enforced by the database, not only by application code.
- Data stays in India.
- The free tier pauses after a week idle and has no point-in-time recovery. Production moves to the Pro plan with the first paying society, and nightly `pg_dump` backups go to R2 regardless.
- Postgres underneath means leaving Supabase later is a database migration, not a rewrite.
