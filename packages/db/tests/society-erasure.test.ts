import type { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it } from "vitest";
import { ids, seed } from "./fixtures";
import { as, createTestDb } from "./harness";

// 0038: a society that leaves is erased in one transaction, and nothing of any other society changes.
const here = dirname(fileURLToPath(import.meta.url));
const seedSql = readFileSync(join(here, "..", "seed", "demo-society.sql"), "utf8");
const PRES = "d1000000-0000-4000-8000-000000000001";
const TREAS = "d1000000-0000-4000-8000-000000000002";
const RES = "d1000000-0000-4000-8000-000000000003";

let db: PGlite;
let demo: string;

/** Rows per society in every public table that has a society_id. */
async function census(society: string) {
  const tables = (await db.query<{ t: string }>(
    `select c.table_name::text t from information_schema.columns c join information_schema.tables x
       on x.table_schema = c.table_schema and x.table_name = c.table_name
      where c.table_schema = 'public' and c.column_name = 'society_id' and x.table_type = 'BASE TABLE' order by 1`)).rows.map((r) => r.t);
  const out: Record<string, number> = {};
  for (const t of tables) out[t] = (await db.query<{ n: number }>(`select count(*)::int n from public.${t} where society_id = $1`, [society])).rows[0].n;
  return out;
}
const erase = async (name: string, dryRun: boolean) =>
  (await db.query<{ r: { dry_run: boolean; rows: number; tables: Record<string, number>; files: Record<string, string[]>; logins_to_remove: string[] } }>(
    "select public.platform_erase_society($1, $2, $3) r", [demo, name, dryRun])).rows[0].r;

beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
  // Fixture society A shares the demo society's slug; rename it so both can exist.
  await db.query("update public.societies set slug = 'fixture-a' where id = $1", [ids.societyA]);
  for (const [id, email] of [[PRES, "p@example.com"], [TREAS, "t@example.com"], [RES, "r@example.com"]]) {
    await db.query("insert into auth.users (id, email) values ($1, $2)", [id, email]);
  }
  await db.exec(seedSql);
  demo = (await db.query<{ id: string }>("select pg_temp.seed_demo_society($1, $2, $3, null) as id", [PRES, TREAS, RES])).rows[0].id;
  // The treasurer of the demo society also lives in society A, so their login must stay.
  await db.query("insert into public.memberships (society_id, unit_id, profile_id, relation, status) values ($1, $2, $3, 'tenant', 'active')", [ids.societyA, ids.unitA102, TREAS]);
}, 120_000);

describe("platform_erase_society", () => {
  it("needs the exact society name, and a dry run changes nothing", async () => {
    await expect(erase("Wrong name", false)).rejects.toThrow(/name_mismatch/);
    const name = (await db.query<{ name: string }>("select name from public.societies where id = $1", [demo])).rows[0].name;
    const before = await census(demo);
    const report = await erase(name, true);
    expect(report.dry_run).toBe(true);
    expect(report.rows).toBeGreaterThan(500);
    expect(report.tables.ledger_entries).toBeGreaterThan(0);
    expect(await census(demo)).toEqual(before);
  });

  it("erases the society, its ledger and signed-off balances, and leaves every other society row for row", async () => {
    const name = (await db.query<{ name: string }>("select name from public.societies where id = $1", [demo])).rows[0].name;
    const otherA = await census(ids.societyA);
    const otherB = await census(ids.societyB);
    const memberships = (await db.query<{ id: string }>("select id from public.memberships where society_id = $1", [demo])).rows.map((r) => r.id);
    expect(memberships.length).toBeGreaterThan(0);
    const report = await erase(name, false);
    expect(report.dry_run).toBe(false);
    // Cascaded role removals leave no audit rows behind for the erased memberships (0039).
    const stray = await db.query("select 1 from public.audit_log where society_id is null and entity = 'membership_roles' and (before->>'membership_id')::uuid = any($1::uuid[])", [memberships]);
    expect(stray.rows).toHaveLength(0);
    expect(Object.values(await census(demo)).every((n) => n === 0)).toBe(true);
    expect((await db.query("select 1 from public.societies where id = $1", [demo])).rows).toHaveLength(0);
    expect(await census(ids.societyA)).toEqual(otherA);
    expect(await census(ids.societyB)).toEqual(otherB);
    // Logins to remove: the president and resident, not the treasurer who still belongs to society A.
    expect(report.logins_to_remove.sort()).toEqual([PRES, RES].sort());
    const log = (await db.query<{ rows_deleted: number }>("select rows_deleted from public.platform_erasures where erased_society = $1", [demo])).rows;
    expect(log).toHaveLength(1);
    expect(log[0].rows_deleted).toBe(report.rows);
    // The guards are back once the erasure is over.
    await expect(db.query("delete from public.ledger_entries where society_id = $1", [ids.societyA])).resolves.toBeDefined();
    await db.query("insert into public.billing_rules (society_id, name, method, amount_paise) values ($1, 'Maintenance', 'flat', 100)", [ids.societyA]);
    await as(db, ids.treasA, () => db.query("select public.run_invoices($1, date '2026-10-01')", [ids.societyA]));
    await expect(db.query("delete from public.ledger_entries where society_id = $1", [ids.societyA])).rejects.toThrow(/can't be changed or deleted/);
  });

  it("is for the service role only", async () => {
    await expect(as(db, PRES, () => db.query("select public.platform_erase_society($1, 'x', true)", [demo]))).rejects.toThrow(/permission denied/);
  });
});
