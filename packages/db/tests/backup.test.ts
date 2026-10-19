import type { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it } from "vitest";
import { ids, seed } from "./fixtures";
import { createTestDb } from "./harness";

// The restore scripts the nightly backup workflow runs (.github/workflows/backup.yml).
const backupDir = join(dirname(fileURLToPath(import.meta.url)), "..", "backup");
const prepare = readFileSync(join(backupDir, "prepare-restore.sql"), "utf8");
const verify = readFileSync(join(backupDir, "verify-restore.sql"), "utf8");

// What pg_restore --disable-triggers does: no FK or trigger checks while loading.
async function loadUnchecked(db: PGlite, sql: string) {
  await db.exec(`set session_replication_role = replica; ${sql}; set session_replication_role = origin;`);
}

describe("backup restore scripts", () => {
  let db: PGlite;
  beforeEach(async () => {
    db = await createTestDb();
    await seed(db);
  });

  it("verify passes on a whole database", async () => {
    await expect(db.exec(verify)).resolves.toBeDefined();
  });

  it("prepare empties every table, including seeded reference data", async () => {
    await db.exec(prepare);
    for (const t of ["public.societies", "public.role_permissions", "public.ticket_categories", "public.memberships"]) {
      const { rows } = await db.query<{ n: number }>(`select count(*)::int as n from ${t}`);
      expect(rows[0].n, t).toBe(0);
    }
    await expect(db.exec(verify)).resolves.toBeDefined();
  });

  it("verify catches rows whose parent was not restored", async () => {
    await loadUnchecked(db, "delete from public.societies where id = '" + ids.societyB + "'");
    await expect(db.exec(verify)).rejects.toThrow(/break foreign key/);
  });

  it("verify catches an unbalanced ledger", async () => {
    await loadUnchecked(
      db,
      `insert into public.ledger_entries (society_id, entry_group, account, unit_id, debit_paise, ref_type)
       values ('${ids.societyA}', gen_random_uuid(), 'dues_receivable', '${ids.unitA101}', 100, 'adjustment')`,
    );
    await expect(db.exec(verify)).rejects.toThrow(/unbalanced ledger/);
  });

  it("verify catches a table that restored empty", async () => {
    await db.exec(`create schema restore_check; create table restore_check.source_counts (t text primary key, n bigint not null);
      insert into restore_check.source_counts values ('public.societies', 2), ('public.units', 3);`);
    await expect(db.exec(verify)).resolves.toBeDefined();
    await db.exec(prepare);
    await expect(db.exec(verify)).rejects.toThrow(/restored empty/);
  });
});
