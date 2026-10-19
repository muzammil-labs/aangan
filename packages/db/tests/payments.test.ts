import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { ids, seed } from "./fixtures";
import { as, count, createTestDb } from "./harness";

// Day 5: confirming payments, receipts, allocation, defaulters, collection summary.

let db: PGlite;
let inv1: string;

const q = <T = Record<string, unknown>>(user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query<T>(sql, params)).rows);

beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
  await q(ids.treasA, "insert into public.billing_rules (society_id, name, method, amount_paise) values ($1, 'Maintenance', 'flat', 300000)", [ids.societyA]);
  await q(ids.treasA, "select public.run_invoices($1, date '2026-09-01')", [ids.societyA]);
  await q(ids.treasA, "select public.run_invoices($1, date '2026-10-01')", [ids.societyA]);
  inv1 = (await db.query<{ id: string }>("select id from public.invoices where unit_id = $1 and period = '2026-09-01'", [ids.unitA101])).rows[0].id;
});

async function submit(amount: number, utr = "111122223333") {
  await q(ids.resA, "select public.submit_utr($1, $2, $3, current_date)", [inv1, utr, amount]);
  return (await db.query<{ id: string }>("select id from public.utr_submissions where utr = $1 and society_id = $2", [utr, ids.societyA])).rows[0].id;
}
const confirm = async (sub: string, user: string = ids.treasA, amount: number | null = null) =>
  (await q<{ confirm_utr: string }>(user, "select public.confirm_utr($1, $2)", [sub, amount]))[0].confirm_utr;
const balance = async (unit: string) => Number((await q<{ unit_balance: number }>(ids.treasA, "select public.unit_balance($1)", [unit]))[0].unit_balance);
const totals = async () => (await db.query<{ d: number; c: number }>("select sum(debit_paise)::bigint d, sum(credit_paise)::bigint c from public.ledger_entries where society_id = $1", [ids.societyA])).rows[0];

describe("confirming a payment", () => {
  it("pays invoices oldest-first, issues a numbered receipt, keeps the ledger balanced and tells the resident", async () => {
    const pay = await confirm(await submit(450000));
    const invs = await q<{ period: string; paid_paise: number; status: string }>(ids.resA, "select period::text, paid_paise, status from public.invoices where unit_id = $1 order by period", [ids.unitA101]);
    expect(invs).toEqual([
      { period: "2026-09-01", paid_paise: 300000, status: "paid" },
      { period: "2026-10-01", paid_paise: 150000, status: "partially_paid" },
    ]);
    const [p] = await q<{ receipt_number: string; advance_paise: number }>(ids.resA, "select receipt_number, advance_paise from public.payments where id = $1", [pay]);
    expect(p).toEqual({ receipt_number: "RCPT-000001", advance_paise: 0 });
    expect(await balance(ids.unitA101)).toBe(150000);
    const t = await totals();
    expect(Number(t.d)).toBe(Number(t.c));
    expect(await q(ids.resA, "select 1 from public.inbox_items where kind = 'payment_confirmed'")).toHaveLength(1);
  });

  it("an overpayment becomes advance", async () => {
    const pay = await confirm(await submit(700000));
    expect((await q<{ advance_paise: number }>(ids.treasA, "select advance_paise from public.payments where id = $1", [pay]))[0].advance_paise).toBe(100000);
    expect(await balance(ids.unitA101)).toBe(-100000);
  });

  it("the treasurer can correct the amount to what the bank shows", async () => {
    await confirm(await submit(300000), ids.treasA, 250000);
    expect(await balance(ids.unitA101)).toBe(350000);
  });

  it("can't be confirmed twice, by a resident, by another society, or by the person who submitted it", async () => {
    const sub = await submit(300000);
    await expect(confirm(sub, ids.resA)).rejects.toThrow(/not_allowed/);
    await expect(confirm(sub, ids.presB)).rejects.toThrow(/not_allowed/);
    await confirm(sub);
    await expect(confirm(sub)).rejects.toThrow(/not_pending/);

    // Treasurer submitting their own UTR can't confirm it themselves.
    await db.query("insert into public.memberships (society_id, profile_id, unit_id, relation, status) values ($1, $2, $3, 'owner', 'active')", [ids.societyA, ids.treasA, ids.unitA102]);
    const inv2 = (await db.query<{ id: string }>("select id from public.invoices where unit_id = $1 limit 1", [ids.unitA102])).rows[0].id;
    await q(ids.treasA, "select public.submit_utr($1, '555566667777', 300000, current_date)", [inv2]);
    const own = (await db.query<{ id: string }>("select id from public.utr_submissions where utr = '555566667777'")).rows[0].id;
    await expect(confirm(own)).rejects.toThrow(/cannot_confirm_own/);
  });

  it("rejecting needs a reason and tells the resident", async () => {
    const sub = await submit(300000);
    await expect(q(ids.treasA, "select public.reject_utr($1, '')", [sub])).rejects.toThrow(/reason_required/);
    await q(ids.treasA, "select public.reject_utr($1, 'Not in bank statement')", [sub]);
    expect((await q<{ status: string }>(ids.resA, "select status from public.utr_submissions where id = $1", [sub]))[0].status).toBe("rejected");
    expect(await q(ids.resA, "select 1 from public.inbox_items where kind = 'payment_rejected'")).toHaveLength(1);
    expect(await balance(ids.unitA101)).toBe(600000);
  });

  it("residents see their own payments and receipts only", async () => {
    await confirm(await submit(300000));
    expect(await as(db, ids.resA, () => count(db, "select 1 from public.payments"))).toBe(1);
    expect(await as(db, ids.resB, () => count(db, "select 1 from public.payments where society_id = $1", [ids.societyA]))).toBe(0);
    await expect(q(ids.treasA, "update public.payments set amount_paise = 1")).rejects.toThrow(/permission denied/);
  });
});

describe("reports", () => {
  it("defaulters lists flats with dues, oldest first; committee only", async () => {
    await confirm(await submit(600000));
    const rows = await q<{ flat: string; balance_paise: number; open_invoices: number }>(ids.treasA, "select flat, balance_paise, open_invoices from public.defaulters($1)", [ids.societyA]);
    expect(rows).toEqual([{ flat: "A-102", balance_paise: 600000, open_invoices: 2 }]);
    await expect(q(ids.resA, "select * from public.defaulters($1)", [ids.societyA])).rejects.toThrow(/not_allowed/);
  });

  it("collection summary shows billed, collected and outstanding to every member", async () => {
    await confirm(await submit(300000));
    const [s] = await q<{ billed_paise: number; collected_paise: number; outstanding_paise: number; collection_rate: string }>(ids.resA,
      "select * from public.collection_summary($1, date '2026-09-15')", [ids.societyA]);
    expect(s.billed_paise).toBe(600000);
    expect(s.collected_paise).toBe(300000);
    expect(s.outstanding_paise).toBe(900000);
    expect(Number(s.collection_rate)).toBe(50);
    await expect(q(ids.outsider, "select * from public.collection_summary($1, current_date)", [ids.societyA])).rejects.toThrow(/not_allowed/);
  });
});
