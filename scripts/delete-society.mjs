#!/usr/bin/env node
// Erases a society that has left Aangan: `npm run db:erase-society -- <society-id> "<exact society name>" [--erase]`.
// Runbook: docs/runbooks/society-deletion.md. Hand the committee its export first.
//
// Without --erase it is a dry run: it prints what would go and changes nothing. With --erase it:
//   1. calls platform_erase_society (migration 0038): every row of the society, in one transaction;
//   2. deletes the society's stored photos and documents;
//   3. deletes the logins of people who belonged to no other society.
// Steps 2 and 3 run after the database is done, so if one fails the script says which, and running the printed
// leftovers again is safe.

import { readEnv, ENV_FILE } from "./lib/env-file.mjs";

const env = { ...readEnv(), ...process.env };
const need = ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"];
const missing = need.filter((k) => !env[k]);
if (missing.length) {
  console.error(`Missing in ${ENV_FILE}: ${missing.join(", ")}.`);
  process.exit(1);
}

const [society, name] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const erase = process.argv.includes("--erase");
if (!/^[0-9a-f-]{36}$/i.test(society ?? "") || !name) {
  console.error('Usage: npm run db:erase-society -- <society-id> "<exact society name>" [--erase]');
  process.exit(1);
}

const base = env.NEXT_PUBLIC_SUPABASE_URL;
const headers = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, "Content-Type": "application/json" };

const res = await fetch(`${base}/rest/v1/rpc/platform_erase_society`, {
  method: "POST",
  headers,
  body: JSON.stringify({ p_society: society, p_confirm_name: name, p_dry_run: !erase }),
});
const text = await res.text();
if (!res.ok) {
  console.error(`The database refused: ${res.status} ${text.slice(0, 300)}`);
  process.exit(1);
}
const report = JSON.parse(text);
const files = Object.entries(report.files ?? {});
console.log(`${erase ? "Erased" : "Would erase"} ${report.rows} rows of "${name}":`);
for (const [table, n] of Object.entries(report.tables ?? {})) console.log(`  ${table.padEnd(28)} ${n}`);
for (const [bucket, paths] of files) console.log(`  files in ${bucket.padEnd(19)} ${paths.length}`);
console.log(`  logins to remove             ${report.logins_to_remove.length}`);
if (!erase) {
  console.log("\nDry run: nothing changed. Add --erase to do it.");
  process.exit(0);
}

const leftovers = [];
for (const [bucket, paths] of files) {
  for (let i = 0; i < paths.length; i += 100) {
    const chunk = paths.slice(i, i + 100);
    const r = await fetch(`${base}/storage/v1/object/${bucket}`, { method: "DELETE", headers, body: JSON.stringify({ prefixes: chunk }) });
    if (!r.ok) leftovers.push(...chunk.map((p) => `file ${bucket}/${p}`));
  }
}
for (const id of report.logins_to_remove) {
  const r = await fetch(`${base}/auth/v1/admin/users/${id}`, { method: "DELETE", headers });
  if (!r.ok && r.status !== 404) leftovers.push(`login ${id} (${r.status})`);
}

if (leftovers.length) {
  console.error(`\nThe database part is done, but these are left (remove them in the Supabase dashboard):`);
  for (const l of leftovers) console.error(`  ${l}`);
  process.exit(1);
}
console.log("\nDone. Write the date in the runbook's log and confirm to the committee in writing.");
