#!/usr/bin/env node
// Creates the demo society "Lakeview Residency" (120 flats) for sales walkthroughs: `npm run db:seed-demo`.
// Runbook: docs/runbooks/demo-society.md. Needs `npm run setup:supabase` to have run first.
//
// The three demo logins are "+" aliases of your admin email (you+president@gmail.com, …), so every
// login code lands in your own inbox. Set DEMO_UPI_ID in apps/web/.env.local to your own UPI ID if you
// want to do the ₹1 payment test; without it the demo society has no UPI ID (a made-up one could
// belong to a stranger).

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ENV_FILE, ROOT, readEnv } from "./lib/env-file.mjs";

const env = { ...readEnv(), ...process.env };
const need = ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_ACCESS_TOKEN", "SUPABASE_PROJECT_REF", "PLATFORM_ADMIN_EMAILS"];
const missing = need.filter((k) => !env[k]);
if (missing.length) {
  console.error(`Missing in ${ENV_FILE}: ${missing.join(", ")}. Run \`npm run setup:supabase\` first.`);
  process.exit(1);
}

const adminEmail = env.PLATFORM_ADMIN_EMAILS.split(",")[0].trim().toLowerCase();
const [local, domain] = adminEmail.split("@");
const alias = (role) => `${local.split("+")[0]}+${role}@${domain}`;
const upi = (env.DEMO_UPI_ID ?? "").trim();
if (upi && !/^[a-zA-Z0-9._-]{2,64}@[a-zA-Z]{2,64}$/.test(upi)) {
  console.error(`DEMO_UPI_ID "${upi}" doesn't look like a UPI ID (name@bank).`);
  process.exit(1);
}

const authHeaders = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, "Content-Type": "application/json" };

async function json(res, what) {
  const text = await res.text();
  if (!res.ok) throw new Error(`${what} → ${res.status}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

/** Returns the auth user id for an email, creating the user (already confirmed) if needed. */
async function ensureUser(email) {
  const created = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/admin/users`, {
    method: "POST",
    headers: authHeaders,
    body: JSON.stringify({ email, email_confirm: true }),
  });
  if (created.ok) return (await created.json()).id;
  for (let page = 1; page <= 20; page++) {
    const list = await json(await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/admin/users?page=${page}&per_page=200`, { headers: authHeaders }), "list users");
    const found = (list.users ?? []).find((u) => u.email?.toLowerCase() === email);
    if (found) return found.id;
    if ((list.users ?? []).length < 200) break;
  }
  throw new Error(`Couldn't create or find ${email}`);
}

const roles = { president: alias("president"), treasurer: alias("treasurer"), resident: alias("resident") };
const ids = {};
for (const [role, email] of Object.entries(roles)) ids[role] = await ensureUser(email);

const seed = readFileSync(join(ROOT, "packages", "db", "seed", "demo-society.sql"), "utf8");
const call = `select pg_temp.seed_demo_society('${ids.president}', '${ids.treasurer}', '${ids.resident}', ${upi ? `'${upi}'` : "null"}) as society_id;`;
const res = await fetch(`https://api.supabase.com/v1/projects/${env.SUPABASE_PROJECT_REF}/database/query`, {
  method: "POST",
  headers: { Authorization: `Bearer ${env.SUPABASE_ACCESS_TOKEN}`, "Content-Type": "application/json" },
  body: JSON.stringify({ query: `${seed}\n${call}` }),
});
const text = await res.text();
if (!res.ok) {
  if (text.includes("demo_exists")) {
    console.log("Lakeview Residency is already set up. Log in with the accounts below.");
  } else {
    console.error(`Seeding failed → ${res.status}: ${text.slice(0, 500)}`);
    process.exit(1);
  }
} else {
  console.log("Lakeview Residency is ready: 120 flats, this month's invoices, payments, complaints and notices.");
}

console.log(`
Log in at your app's /login with an email code. Each code arrives in ${adminEmail}:
  President (committee, complaints, approvals)  ${roles.president}
  Treasurer (payments queue, dues, receipts)    ${roles.treasurer}
  Resident, flat B-304 (raise, pay, receipts)   ${roles.resident}
${upi ? `UPI ID for the ₹1 test: ${upi}` : "No UPI ID set: add DEMO_UPI_ID to apps/web/.env.local before seeding, or log in as the president and set it in Committee → Billing."}
Walkthrough script: docs/sales/demo-walkthrough.md`);
