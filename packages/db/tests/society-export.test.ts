import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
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
