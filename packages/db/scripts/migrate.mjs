#!/usr/bin/env node
// Applies packages/db/migrations/*.sql to a Supabase (or any Postgres) database, in order, once each.
// Usage: npm run db:migrate            (reads DATABASE_URL from the environment or apps/web/.env.local)
// DATABASE_URL: Supabase → Connect → "Session pooler" URI (port 5432), with your database password filled in.

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const here = dirname(fileURLToPath(import.meta.url));
const migrationsDir = join(here, "..", "migrations");
const envFile = join(here, "..", "..", "..", "apps", "web", ".env.local");

function readEnvFile(path) {
  if (!existsSync(path)) return {};
  const out = {};
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}

const url = process.env.DATABASE_URL || readEnvFile(envFile).DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. Add it to apps/web/.env.local (Supabase → Connect → Session pooler URI).");
  process.exit(1);
}

const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} });
try {
  await sql`create schema if not exists app`;
  await sql`create table if not exists app.schema_migrations (name text primary key, applied_at timestamptz not null default now())`;
  const applied = new Set((await sql`select name from app.schema_migrations`).map((r) => r.name));
  const files = readdirSync(migrationsDir).filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f)).sort();
  let count = 0;
  for (const file of files) {
    if (applied.has(file)) continue;
    process.stdout.write(`Applying ${file} ... `);
    await sql.begin(async (tx) => {
      await tx.unsafe(readFileSync(join(migrationsDir, file), "utf8"));
      await tx`insert into app.schema_migrations (name) values (${file})`;
    });
    console.log("done");
    count++;
  }
  console.log(count ? `Applied ${count} migration(s).` : "Database is up to date.");
} catch (err) {
  console.error("\nMigration failed:", err.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
