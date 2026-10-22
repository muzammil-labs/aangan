#!/usr/bin/env node
// Creates the demo society "Lakeview Residency" (120 flats, sample data) and its three people in the LOCAL stack:
// node scripts/investor-demo/seed.mjs. Needs NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and DATABASE_URL.
// Same SQL as scripts/seed-demo.mjs, but straight to Postgres (no Management API token) and fixed emails.
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key, DATABASE_URL: db } = process.env;
if (!url || !key || !db) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and DATABASE_URL (from `supabase status`).");
  process.exit(1);
}
if (!/127\.0\.0\.1|localhost/.test(url)) {
  console.error("Refusing: this seeds sample data and is for the local stack only.");
  process.exit(1);
}
// The film signs in as fixed people. The signed-in journeys (apps/web/e2e/journeys/auth.ts) instead expect "+" aliases of the
// first PLATFORM_ADMIN_EMAILS entry (you+president@…), which SEED_ALIASES=1 creates.
const aliasBase = (process.env.PLATFORM_ADMIN_EMAILS ?? "").split(",")[0].trim().toLowerCase();
const alias = (role) => `${aliasBase.split("@")[0].split("+")[0]}+${role}@${aliasBase.split("@")[1]}`;
const EMAILS =
  process.env.SEED_ALIASES === "1" && aliasBase.includes("@")
    ? { president: alias("president"), treasurer: alias("treasurer"), resident: alias("resident") }
    : { president: "president@lakeview.test", treasurer: "treasurer@lakeview.test", resident: "ravi@lakeview.test" };
const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

const ids = {};
for (const [role, email] of Object.entries(EMAILS)) {
  const res = await fetch(`${url}/auth/v1/admin/users`, { method: "POST", headers, body: JSON.stringify({ email, email_confirm: true }) });
  const body = await res.json();
  if (!res.ok) throw new Error(`creating ${email} → ${res.status}: ${JSON.stringify(body).slice(0, 300)}`);
  ids[role] = body.id;
}

const seed = readFileSync(join(ROOT, "packages", "db", "seed", "demo-society.sql"), "utf8");
const sql = postgres(db, { max: 1, prepare: false, onnotice: () => {} });
try {
  await sql.unsafe(`${seed}\nselect pg_temp.seed_demo_society('${ids.president}', '${ids.treasurer}', '${ids.resident}', null) as society_id;`);
  console.log("Lakeview Residency is ready.");
} finally {
  await sql.end();
}
