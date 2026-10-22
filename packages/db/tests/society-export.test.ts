import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { EXPORT_TABLES, orderOf } from "../../../apps/web/lib/society-export";
import { ids, seed } from "./fixtures";
import { as, createTestDb } from "./harness";

// 0036: recording a whole-society export. Only people who manage the society or its billing may, and only for
// their own society; the record lands in the audit log.

let db: PGlite;
beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
});

const record = (who: string, society: string) => as(db, who, () => db.query("select public.record_society_export($1, 14)", [society]));

describe("record_society_export", () => {
  it("records the president's export in the audit log", async () => {
    await record(ids.presA, ids.societyA);
    const rows = (await db.query<{ action: string; actor_id: string; after: { files: number } }>(
      "select action, actor_id, after from public.audit_log where society_id = $1 and action = 'export'", [ids.societyA])).rows;
    expect(rows).toEqual([{ action: "export", actor_id: ids.presA, after: { files: 14 } }]);
  });

  it("refuses residents, other societies and signed-out callers", async () => {
    await expect(record(ids.resA, ids.societyA)).rejects.toThrow(/not_allowed/);
    await expect(record(ids.presA, ids.societyB)).rejects.toThrow(/not_allowed/);
    await expect(db.query("select public.record_society_export($1, 1)", [ids.societyA])).rejects.toThrow(/not_allowed/);
  });
});

// The export reads each table a page at a time; pages are only stable when read in primary-key order (apps/web/lib/society-export.ts).
describe("export table order", () => {
  it("is the real primary key of every exported table, and every exported table has a society_id", async () => {
    for (const t of EXPORT_TABLES) {
      const pk = (await db.query<{ cols: string | null }>(
        `select string_agg(a.attname, ',' order by array_position(i.indkey::int[], a.attnum::int)) cols
           from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
          where i.indrelid = ('public.' || $1)::regclass and i.indisprimary`, [t.table])).rows[0].cols;
      expect({ table: t.table, order: orderOf(t).join(",") }).toEqual({ table: t.table, order: pk });
      const hasSociety = (await db.query("select 1 from information_schema.columns where table_schema = 'public' and table_name = $1 and column_name = 'society_id'", [t.table])).rows;
      expect({ table: t.table, hasSociety: hasSociety.length }).toEqual({ table: t.table, hasSociety: 1 });
    }
  });
});
