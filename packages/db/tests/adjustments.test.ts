import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { ids, seed } from "./fixtures";
import { as, createTestDb } from "./harness";

// 0037: a flat's balance is corrected by a new entry with a reason, recorded by one member and approved by another.

let db: PGlite;

const q = <T = Record<string, unknown>>(user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query<T>(sql, params)).rows);

beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
  await q(ids.treasA, "insert into public.billing_rules (society_id, name, method, amount_paise) values ($1, 'Maintenance', 'flat', 300000)", [ids.societyA]);
  await q(ids.treasA, "select public.run_invoices($1, date '2026-10-01')", [ids.societyA]);
});

async function record(user: string, direction: "charge" | "credit", amount: number, unit: string = ids.unitA101, society: string = ids.societyA) {
  const [r] = await q<{ id: string }>(user,
    `insert into public.money_adjustments (society_id, unit_id, direction, amount_paise, reason, recorded_by)
     values ($1, $2, $3, $4, 'Opening balance was entered wrong', $5) returning id`, [society, unit, direction, amount, user]);
  return r.id;
}
const decide = (user: string, id: string, approve = true) => q(user, "select public.decide_adjustment($1, $2, 'checked')", [id, approve]);
const balance = async (unit: string = ids.unitA101) => Number((await q<{ unit_balance: number }>(ids.treasA, "select public.unit_balance($1)", [unit]))[0].unit_balance);
const problems = async () => (await db.query("select * from public.money_invariants()")).rows;

describe("money adjustments", () => {
  it("do nothing until a second person approves; the recorder can't approve their own", async () => {
    const id = await record(ids.treasA, "charge", 50_000);
    expect(await balance()).toBe(300_000);
    await expect(decide(ids.treasA, id)).rejects.toThrow(/own_entry/);
    await decide(ids.presA, id);
    expect(await balance()).toBe(350_000);
    await expect(decide(ids.presA, id)).rejects.toThrow(/already_decided/);
  });

  it("the database itself refuses a row decided by its recorder", async () => {
    await expect(
      q(ids.treasA, `insert into public.money_adjustments (society_id, unit_id, direction, amount_paise, reason, recorded_by, status, decided_by)
                     values ($1, $2, 'charge', 100, 'test reason', $3, 'approved', $3)`, [ids.societyA, ids.unitA101, ids.treasA]),
    ).rejects.toThrow(/row-level security/);
  });

  it("residents, other societies and outsiders can't record, approve or see them", async () => {
    await expect(record(ids.resA, "credit", 100)).rejects.toThrow(/row-level security/);
    await expect(record(ids.treasA, "credit", 100, ids.unitB101)).rejects.toThrow(/row-level security/);
    await expect(record(ids.treasA, "credit", 100, ids.unitA101, ids.societyB)).rejects.toThrow(/row-level security/);
    const id = await record(ids.treasA, "credit", 100);
    await expect(decide(ids.resA, id)).rejects.toThrow(/not_allowed/);
    await expect(decide(ids.presB, id)).rejects.toThrow(/not_allowed/);
    expect(await q(ids.resA, "select id from public.money_adjustments")).toHaveLength(0);
    expect(await q(ids.presB, "select id from public.money_adjustments")).toHaveLength(0);
    expect(await q(ids.presA, "select id from public.money_adjustments")).toHaveLength(1);
  });

  it("a credit takes arrears down first, then holds the rest as advance; the books stay balanced", async () => {
    await decide(ids.presA, await record(ids.treasA, "charge", 40_000)); // arrears 400
    await decide(ids.presA, await record(ids.treasA, "credit", 100_000)); // 400 off arrears, 600 as advance
    expect(await balance()).toBe(300_000 + 40_000 - 100_000);
    const arrears = await db.query<{ a: number }>("select app.unit_arrears($1) a", [ids.unitA101]);
    expect(Number(arrears.rows[0].a)).toBe(0);
    const adv = await db.query<{ a: number }>("select app.unit_advance($1) a", [ids.unitA101]);
    expect(Number(adv.rows[0].a)).toBe(60_000);
    expect(await problems()).toEqual([]);
    const statuses = await db.query<{ status: string }>("select status from public.invoices where unit_id = $1", [ids.unitA101]);
    expect(statuses.rows.map((r) => r.status)).toEqual(["issued"]);
  });

  it("a rejection posts nothing", async () => {
    const id = await record(ids.treasA, "charge", 50_000);
    await decide(ids.presA, id, false);
    expect(await balance()).toBe(300_000);
    const n = await db.query("select 1 from public.ledger_entries where ref_type = 'adjustment'");
    expect(n.rows).toHaveLength(0);
  });

  it("tells the flat's members, with the reason, as a translatable message", async () => {
    await decide(ids.presA, await record(ids.treasA, "credit", 25_050));
    const items = await db.query<{ profile_id: string; kind: string; title: string; msg: { key: string; vars: Record<string, unknown> } }>(
      "select profile_id, kind, title, msg from public.inbox_items where kind = 'dues_adjusted'");
    expect(items.rows.map((r) => r.profile_id)).toEqual([ids.resA]);
    expect(items.rows[0].title).toBe("₹250.50 taken off your dues");
    expect(items.rows[0].msg).toEqual({ key: "inboxMsg.dues.adjustedDown", vars: { amount_paise: 25_050, reason: "Opening balance was entered wrong" } });
  });

  it("is in the audit log", async () => {
    await decide(ids.presA, await record(ids.treasA, "charge", 100));
    const rows = await db.query<{ n: number }>("select count(*)::int n from public.audit_log where entity = 'money_adjustments'");
    expect(rows.rows[0].n).toBe(2);
  });
});
