import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { ids, seed } from "./fixtures";
import { as, count, createTestDb } from "./harness";

// Cash / cheque payments: recorded by one committee member, confirmed by another, posted like a UPI payment.

let db: PGlite;

const q = <T = Record<string, unknown>>(user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query<T>(sql, params)).rows);

beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
  await q(ids.treasA, "insert into public.billing_rules (society_id, name, method, amount_paise) values ($1, 'Maintenance', 'flat', 300000)", [ids.societyA]);
  await q(ids.treasA, "select public.run_invoices($1, date '2026-09-01')", [ids.societyA]);
  await q(ids.treasA, "select public.run_invoices($1, date '2026-10-01')", [ids.societyA]);
});

async function record(user: string = ids.treasA, unit: string = ids.unitA101, amount = 300_000, method = "cash", society: string = ids.societyA) {
  const [r] = await q<{ id: string }>(user,
    `insert into public.offline_payments (society_id, unit_id, method, amount_paise, received_on, reference, recorded_by)
     values ($1, $2, $3, $4, current_date, 'Cheque 004512', $5) returning id`, [society, unit, method, amount, user]);
  return r.id;
}
const decide = async (user: string, id: string, approve = true) =>
  (await q<{ decide_offline_payment: string | null }>(user, "select public.decide_offline_payment($1, $2, 'checked')", [id, approve]))[0].decide_offline_payment;
const balance = async (unit: string) => Number((await q<{ unit_balance: number }>(ids.treasA, "select public.unit_balance($1)", [unit]))[0].unit_balance);

describe("recording", () => {
  it("is pending and does not touch the books until someone else confirms", async () => {
    const before = await balance(ids.unitA101);
    await record();
    expect(await balance(ids.unitA101)).toBe(before);
    expect(await count(db, "select 1 from public.payments where society_id = $1", [ids.societyA])).toBe(0);
  });

  it("residents can't record, nor into another society, another society's flat, or already-confirmed", async () => {
    await expect(record(ids.resA)).rejects.toThrow(/row-level security/);
    await expect(record(ids.treasA, ids.unitA101, 100, "cash", ids.societyB)).rejects.toThrow(/row-level security/);
    await expect(record(ids.treasA, ids.unitB101)).rejects.toThrow(/row-level security/);
    await expect(
      q(ids.treasA, `insert into public.offline_payments (society_id, unit_id, method, amount_paise, received_on, recorded_by, status, decided_by)
                     values ($1, $2, 'cash', 100, current_date, $3, 'confirmed', $4)`, [ids.societyA, ids.unitA101, ids.treasA, ids.presA]),
    ).rejects.toThrow(/row-level security/);
  });

  it("UPI is not an offline method", async () => {
    await expect(record(ids.treasA, ids.unitA101, 100, "upi")).rejects.toThrow(/check constraint/);
  });
});

describe("second approver", () => {
  it("can't be confirmed by the person who recorded it", async () => {
    const id = await record(ids.treasA);
    await expect(decide(ids.treasA, id)).rejects.toThrow(/own_entry/);
  });

  it("another committee member confirms: receipt, oldest invoice paid first, ledger stays balanced", async () => {
    const id = await record(ids.treasA, ids.unitA101, 300_000);
    const paymentId = await decide(ids.presA, id);
    expect(paymentId).toBeTruthy();
    const sept = await db.query<{ status: string }>("select status from public.invoices where unit_id = $1 and period = '2026-09-01'", [ids.unitA101]);
    const oct = await db.query<{ status: string }>("select status from public.invoices where unit_id = $1 and period = '2026-10-01'", [ids.unitA101]);
    expect(sept.rows[0].status).toBe("paid");
    expect(oct.rows[0].status).toBe("issued");
    const pay = await db.query<{ method: string; receipt_number: string; note: string }>("select method, receipt_number, note from public.payments where id = $1", [paymentId]);
    expect(pay.rows[0]).toMatchObject({ method: "cash", receipt_number: "RCPT-000001", note: "Cheque 004512" });
    const t = (await db.query<{ d: number; c: number }>("select sum(debit_paise)::bigint d, sum(credit_paise)::bigint c from public.ledger_entries where society_id = $1", [ids.societyA])).rows[0];
    expect(Number(t.d)).toBe(Number(t.c));
    expect(await balance(ids.unitA101)).toBe(300_000);
  });

  it("anything above the dues is held as advance", async () => {
    const id = await record(ids.treasA, ids.unitA101, 900_000, "cheque");
    const paymentId = await decide(ids.presA, id);
    const pay = await db.query<{ advance_paise: number }>("select advance_paise from public.payments where id = $1", [paymentId]);
    expect(Number(pay.rows[0].advance_paise)).toBe(300_000);
    expect(await balance(ids.unitA101)).toBe(-300_000);
  });

  it("a rejection posts nothing, and a decision is final", async () => {
    const id = await record(ids.treasA);
    expect(await decide(ids.presA, id, false)).toBeNull();
    expect(await count(db, "select 1 from public.payments where society_id = $1", [ids.societyA])).toBe(0);
    await expect(decide(ids.presA, id)).rejects.toThrow(/already_decided/);
  });

  it("the flat's residents get the receipt in their inbox; outsiders and residents can't decide", async () => {
    const id = await record(ids.treasA);
    await expect(decide(ids.resA, id)).rejects.toThrow(/not_allowed/);
    await expect(decide(ids.presB, id)).rejects.toThrow(/not_allowed/);
    await decide(ids.presA, id);
    expect(await count(db, "select 1 from public.inbox_items where profile_id = $1 and kind = 'payment_confirmed'", [ids.resA])).toBe(1);
  });
});

describe("visibility", () => {
  it("only money-handling committee members see the queue", async () => {
    await record();
    expect(await q(ids.presA, "select id from public.offline_payments")).toHaveLength(1);
    expect(await q(ids.resA, "select id from public.offline_payments")).toEqual([]);
    expect(await q(ids.presB, "select id from public.offline_payments")).toEqual([]);
  });
});
