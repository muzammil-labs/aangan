import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { ids, seed } from "./fixtures";
import { as, count, createTestDb } from "./harness";

// Where a society started from (0018): typed in by the treasurer or president at onboarding, seen only by them.

let db: PGlite;

beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
});

const record = (user: string, society: string, invoices = 120, paid = 74, start = "2026-07-01", end = "2026-09-30") =>
  as(db, user, () =>
    db.query("select public.record_baseline($1, $2, $3, $4, $5, $6, $7, $8)", [
      society, start, end, invoices, paid, 18, 6.5, "Treasurer's register and the WhatsApp group",
    ]),
  );

describe("society baselines", () => {
  it("only people who manage billing in that society can record one", async () => {
    await expect(record(ids.resA, ids.societyA)).rejects.toThrow(/not_allowed/);
    await expect(record(ids.presB, ids.societyA)).rejects.toThrow(/not_allowed/);
    await record(ids.treasA, ids.societyA);
    expect(await count(db, "select 1 from public.society_baselines where society_id = $1", [ids.societyA])).toBe(1);
  });

  it("recording again replaces the society's one baseline", async () => {
    await record(ids.treasA, ids.societyA);
    await record(ids.presA, ids.societyA, 130, 90);
    const { rows } = await db.query<{ invoices_raised: number; paid_by_due_date: number; recorded_by: string }>(
      "select invoices_raised, paid_by_due_date, recorded_by from public.society_baselines where society_id = $1", [ids.societyA]);
    expect(rows).toEqual([{ invoices_raised: 130, paid_by_due_date: 90, recorded_by: ids.presA }]);
  });

  it("rejects numbers that can't be right", async () => {
    await expect(record(ids.treasA, ids.societyA, 10, 11)).rejects.toThrow(/society_baselines_paid/);
    await expect(record(ids.treasA, ids.societyA, 10, 5, "2026-01-01", "2026-09-30")).rejects.toThrow(/society_baselines_period/);
    await expect(record(ids.treasA, ids.societyA, 10, 5, "2026-09-30", "2026-07-01")).rejects.toThrow(/society_baselines_period/);
  });

  it("residents can't read it, and nobody can write it directly", async () => {
    await record(ids.treasA, ids.societyA);
    expect(await as(db, ids.resA, () => count(db, "select 1 from public.society_baselines"))).toBe(0);
    expect(await as(db, ids.treasA, () => count(db, "select 1 from public.society_baselines"))).toBe(1);
    await expect(
      as(db, ids.treasA, () => db.query("update public.society_baselines set invoices_raised = 1")),
    ).rejects.toThrow(/permission denied/);
  });
});
