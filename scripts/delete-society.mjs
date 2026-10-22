#!/usr/bin/env node
// Erases a society that has left Aangan: `npm run db:erase-society -- <society-id> "<exact society name>" [--erase]`.
// Runbook: docs/runbooks/society-deletion.md. Hand the committee its export first.
//
// Without --erase it is a dry run: it prints what would go and changes nothing. With --erase it:
//   0. takes a dry run first and saves the list (file paths, login ids, row counts; no names) to
//      erase-report-<society-id>.json, so the list exists even if the script dies later;
//   1. calls platform_erase_society (migration 0038/0039): every row of the society, in one transaction;
//   2. deletes the society's stored photos and documents;
//   3. deletes the logins of people who belonged to no other society, except platform admins (PLATFORM_ADMIN_EMAILS).
// Steps 2 and 3 run after the database is done. A network error or a refusal there never loses the list: whatever
// couldn't be removed is printed and written back to the file, and `--resume erase-report-<society-id>.json` does steps
// 2 and 3 again from the file without touching the database.

import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** Removes stored files and orphaned logins named in `report`. Returns what is left and what was kept on purpose. */
export async function cleanup(report, { base, headers, adminEmails = [], fetchImpl = fetch }) {
  const leftovers = { files: [], logins: [] };
  const kept = [];
  const admins = new Set(adminEmails.map((e) => e.trim().toLowerCase()).filter(Boolean));

  for (const [bucket, paths] of Object.entries(report.files ?? {})) {
    for (let i = 0; i < paths.length; i += 100) {
      const chunk = paths.slice(i, i + 100);
      try {
        const r = await fetchImpl(`${base}/storage/v1/object/${bucket}`, { method: "DELETE", headers, body: JSON.stringify({ prefixes: chunk }) });
        if (!r.ok) leftovers.files.push(...chunk.map((p) => `${bucket}/${p}`));
      } catch {
        leftovers.files.push(...chunk.map((p) => `${bucket}/${p}`));
      }
    }
  }

  for (const id of report.logins_to_remove ?? []) {
    try {
      const who = await fetchImpl(`${base}/auth/v1/admin/users/${id}`, { headers });
      if (who.status === 404) continue;
      if (!who.ok) {
        // Can't tell whose login this is, so don't remove it blindly.
        leftovers.logins.push(id);
        continue;
      }
      const email = String((await who.json()).email ?? "").toLowerCase();
      if (email && admins.has(email)) {
        kept.push(id);
        continue;
      }
      const r = await fetchImpl(`${base}/auth/v1/admin/users/${id}`, { method: "DELETE", headers });
      if (!r.ok && r.status !== 404) leftovers.logins.push(id);
    } catch {
      leftovers.logins.push(id);
    }
  }
  return { leftovers, kept };
}

async function main() {
  const { readEnv, ENV_FILE } = await import("./lib/env-file.mjs");
  const env = { ...readEnv(), ...process.env };
  const missing = ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"].filter((k) => !env[k]);
  if (missing.length) {
    console.error(`Missing in ${ENV_FILE}: ${missing.join(", ")}.`);
    process.exit(1);
  }
  const base = env.NEXT_PUBLIC_SUPABASE_URL;
  const headers = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, "Content-Type": "application/json" };
  const adminEmails = String(env.PLATFORM_ADMIN_EMAILS ?? "").split(",");

  const args = process.argv.slice(2);
  const resumeAt = args.indexOf("--resume");
  const finish = async (report, file) => {
    const { leftovers, kept } = await cleanup(report, { base, headers, adminEmails });
    if (kept.length) console.log(`Kept ${kept.length} login(s) on purpose (platform admin).`);
    if (leftovers.files.length || leftovers.logins.length) {
      writeFileSync(file, JSON.stringify({ ...report, files: Object.fromEntries(Object.entries(report.files ?? {}).map(([b]) => [b, leftovers.files.filter((f) => f.startsWith(`${b}/`)).map((f) => f.slice(b.length + 1))])), logins_to_remove: leftovers.logins }, null, 2));
      console.error(`\nThe database part is done, but these are left (saved in ${file}; run again with --resume ${file}, or remove them in the Supabase dashboard):`);
      for (const f of leftovers.files) console.error(`  file ${f}`);
      for (const l of leftovers.logins) console.error(`  login ${l}`);
      process.exit(1);
    }
    console.log("\nDone. Write the date in the runbook's log and confirm to the committee in writing.");
  };

  if (resumeAt >= 0) {
    const file = args[resumeAt + 1];
    if (!file) throw new Error("Give the saved report: --resume erase-report-<society-id>.json");
    await finish(JSON.parse(readFileSync(file, "utf8")), file);
    return;
  }

  const [society, name] = args.filter((a) => !a.startsWith("--"));
  const erase = args.includes("--erase");
  if (!/^[0-9a-f-]{36}$/i.test(society ?? "") || !name) {
    console.error('Usage: npm run db:erase-society -- <society-id> "<exact society name>" [--erase]\n       npm run db:erase-society -- --resume erase-report-<society-id>.json');
    process.exit(1);
  }

  const call = async (dryRun) => {
    const res = await fetch(`${base}/rest/v1/rpc/platform_erase_society`, { method: "POST", headers, body: JSON.stringify({ p_society: society, p_confirm_name: name, p_dry_run: dryRun }) });
    const text = await res.text();
    if (!res.ok) {
      console.error(`The database refused: ${res.status} ${text.slice(0, 300)}`);
      process.exit(1);
    }
    return JSON.parse(text);
  };

  // Always look first, and keep the list on disk before anything is erased.
  const plan = await call(true);
  const file = `erase-report-${society}.json`;
  console.log(`${erase ? "About to erase" : "Would erase"} ${plan.rows} rows of "${name}":`);
  for (const [table, n] of Object.entries(plan.tables ?? {})) console.log(`  ${table.padEnd(28)} ${n}`);
  for (const [bucket, paths] of Object.entries(plan.files ?? {})) console.log(`  files in ${bucket.padEnd(19)} ${paths.length}`);
  console.log(`  logins to remove             ${plan.logins_to_remove.length}`);
  if (!erase) {
    console.log("\nDry run: nothing changed. Add --erase to do it.");
    return;
  }
  writeFileSync(file, JSON.stringify(plan, null, 2));
  console.log(`\nSaved the list to ${file} before erasing.`);

  const done = await call(false);
  console.log(`Erased ${done.rows} rows from the database.`);
  await finish(done, file);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
