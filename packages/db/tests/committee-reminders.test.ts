import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { ids, seed } from "./fixtures";
import { as, createTestDb } from "./harness";

// 0030: contract-ending and report-ready reminders reach the committee once, with a message key.

let db: PGlite;
async function service<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  await db.exec("set role service_role");
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec("reset role");
  }
}
type Row = { profile_id: string; title: string; msg: { key: string; vars: Record<string, unknown> } };
const items = (kind: string) => db.query<Row>("select profile_id, title, msg from public.inbox_items where kind = $1 order by title", [kind]).then((r) => r.rows);

beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
});

describe("contract reminders", () => {
  beforeEach(async () => {
    await as(db, ids.treasA, () => db.query(
      "insert into public.vendors (society_id, name, category, amc_start, amc_end, created_by) values ($1, 'Otis Lifts', 'lift', '2025-11-30', '2026-11-20', $2)",
      [ids.societyA, ids.treasA]));
  });

  it("tells the committee 30 and 7 days before a contract ends, once each, never residents", async () => {
    const queue = async (day: string) => (await service<{ n: number }>("select app.queue_contract_reminders($1::date) as n", [day]))[0]!.n;
    expect(await queue("2026-10-21")).toBeGreaterThan(0);
    expect(await queue("2026-10-21")).toBe(0);
    expect(await queue("2026-10-22")).toBe(0);
    expect(await queue("2026-11-13")).toBeGreaterThan(0);
    const got = await items("vendor_contract");
    expect(got.some((g) => g.profile_id === ids.resA)).toBe(false);
    expect(got.some((g) => g.profile_id === ids.treasA)).toBe(true);
    expect(got.map((g) => g.msg.vars.days).sort()).toContain(30);
    expect(got.find((g) => g.msg.vars.days === 7)).toMatchObject({ title: "Otis Lifts's contract ends in 7 days", msg: { key: "inboxMsg.contract.ending", vars: { vendor: "Otis Lifts", date: "2026-11-20" } } });
  });

  it("ignores contracts that were switched off", async () => {
    await db.query("update public.vendors set active = false");
    expect((await service<{ n: number }>("select app.queue_contract_reminders('2026-10-21'::date) as n"))[0]!.n).toBe(0);
  });
});

describe("report ready", () => {
  it("on the 1st, tells the committee last month's report is ready, once", async () => {
    expect((await service<{ n: number }>("select app.queue_report_ready('2026-11-02'::date) as n"))[0]!.n).toBe(0);
    expect((await service<{ n: number }>("select app.queue_report_ready('2026-11-01'::date) as n"))[0]!.n).toBeGreaterThan(0);
    expect((await service<{ n: number }>("select app.queue_report_ready('2026-11-01'::date) as n"))[0]!.n).toBe(0);
    const got = await items("report_ready");
    expect(got.some((g) => g.profile_id === ids.resA)).toBe(false);
    expect(got[0]).toMatchObject({ title: "Your October 2026 report is ready", msg: { key: "inboxMsg.report.ready", vars: { month: "2026-10-01" } } });
  });

  it("can't be run by a signed-in person", async () => {
    await expect(as(db, ids.presA, () => db.query("select app.queue_report_ready()"))).rejects.toThrow(/permission denied/);
  });
});
