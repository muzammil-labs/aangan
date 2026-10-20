import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { ids, seed } from "./fixtures";
import { as, createTestDb } from "./harness";

// Phase 1.1: the dues statement. Its lines (arrears + open invoices − advance) must always add up to the
// flat's ledger balance, and payments settle the chosen bill, then arrears, then other bills oldest-first.

let db: PGlite;

const q = <T = Record<string, unknown>>(user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query<T>(sql, params)).rows);

type Statement = {
  balance_paise: number; arrears_paise: number; advance_paise: number; arrears_as_of: string | null;
  open_invoices: { id: string; period: string | null; open_paise: number; due_date: string }[];
  pending: { utr: string; invoice_id: string | null }[];
  payments: { receipt_number: string; amount_paise: number }[];
  rules: { name: string; method: string; amount_paise: number }[];
};

const statement = async (unit: string = ids.unitA101, user: string = ids.resA) =>
  (await q<{ s: Statement }>(user, "select public.dues_statement($1) as s", [unit]))[0].s;
const balance = async (unit: string = ids.unitA101) =>
  Number((await q<{ b: number }>(ids.treasA, "select public.unit_balance($1) as b", [unit]))[0].b);

/** The promise the screen makes: the visible lines add up to the ledger balance. */
async function expectAddsUp(unit: string = ids.unitA101) {
  const s = await statement(unit, ids.treasA);
  const lines = s.arrears_paise + s.open_invoices.reduce((a, i) => a + i.open_paise, 0) - s.advance_paise;
  expect(lines).toBe(s.balance_paise);
  expect(s.balance_paise).toBe(await balance(unit));
  return s;
}

async function openingArrears(amount: number, unit: string = ids.unitA101) {
  await db.query("insert into public.opening_balances (society_id, unit_id, amount_paise, as_of) values ($1, $2, $3, '2026-08-31')", [ids.societyA, unit, amount]);
  await q(ids.treasA, "select public.sign_off_opening_balances($1)", [ids.societyA]);
}

let utrSeq = 0;
async function payFlat(amount: number, unit: string = ids.unitA101) {
  const utr = String(400000000000 + ++utrSeq);
  const [{ id }] = await q<{ id: string }>(ids.resA, "select public.submit_flat_utr($1, $2, $3, current_date) as id", [unit, utr, amount]);
  return (await q<{ id: string }>(ids.treasA, "select public.confirm_utr($1) as id", [id]))[0].id;
}
async function payInvoice(invoice: string, amount: number) {
  const utr = String(500000000000 + ++utrSeq);
  const [{ id }] = await q<{ id: string }>(ids.resA, "select public.submit_utr($1, $2, $3, current_date) as id", [invoice, utr, amount]);
  return (await q<{ id: string }>(ids.treasA, "select public.confirm_utr($1) as id", [id]))[0].id;
}
const paymentSplit = async (payment: string) =>
  (await q<{ arrears_paise: number; advance_paise: number; allocated: number }>(ids.treasA,
    `select p.arrears_paise::int, p.advance_paise::int, coalesce((select sum(amount_paise) from public.payment_allocations a where a.payment_id = p.id), 0)::int as allocated
       from public.payments p where p.id = $1`, [payment]))[0];

beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
  utrSeq = 0;
  await q(ids.treasA, "insert into public.billing_rules (society_id, name, method, amount_paise) values ($1, 'Maintenance', 'flat', 275000)", [ids.societyA]);
});

describe("the statement", () => {
  it("shows arrears that are on no invoice next to the month's bill, adding up to the balance (the B-304 case)", async () => {
    await openingArrears(300000);
    await q(ids.treasA, "select public.run_invoices($1, date '2026-10-01')", [ids.societyA]);
    const s = await expectAddsUp();
    expect(s.balance_paise).toBe(575000);
    expect(s.arrears_paise).toBe(300000);
    expect(s.arrears_as_of).toBe("2026-08-31");
    expect(s.open_invoices.map((i) => [i.period, i.open_paise, i.due_date])).toEqual([["2026-10-01", 275000, "2026-10-10"]]);
    expect(s.rules).toEqual([{ name: "Maintenance", method: "flat", amount_paise: 275000, due_day: 10 }]);
  });

  it("shows advance as a credit line", async () => {
    await db.query("insert into public.opening_balances (society_id, unit_id, amount_paise) values ($1, $2, -100000)", [ids.societyA, ids.unitA101]);
    await q(ids.treasA, "select public.sign_off_opening_balances($1)", [ids.societyA]);
    const s = await expectAddsUp();
    expect(s).toMatchObject({ balance_paise: -100000, arrears_paise: 0, advance_paise: 100000 });
  });

  it("is only for people who can see the flat's money; my_dues lists only my flats", async () => {
    await q(ids.treasA, "select public.run_invoices($1, date '2026-10-01')", [ids.societyA]);
    await expect(statement(ids.unitA102, ids.resA)).rejects.toThrow(/not_allowed/);
    await expect(statement(ids.unitA101, ids.resB)).rejects.toThrow(/not_allowed/);
    await expect(statement(ids.unitA101, ids.outsider)).rejects.toThrow(/not_allowed/);
    expect((await statement(ids.unitA101, ids.treasA)).balance_paise).toBe(275000);
    const [{ d }] = await q<{ d: { unit_id: string }[] }>(ids.resA, "select public.my_dues($1) as d", [ids.societyA]);
    expect(d.map((x) => x.unit_id)).toEqual([ids.unitA101]);
    const [{ d: none }] = await q<{ d: unknown[] }>(ids.resA, "select public.my_dues($1) as d", [ids.societyB]);
    expect(none).toEqual([]);
  });
});

describe("settling payments", () => {
  beforeEach(async () => {
    await openingArrears(300000);
    await q(ids.treasA, "select public.run_invoices($1, date '2026-09-01')", [ids.societyA]);
    await q(ids.treasA, "select public.run_invoices($1, date '2026-10-01')", [ids.societyA]);
  });

  it("pays everything on the statement in one go, with nothing left as advance", async () => {
    const pay = await payFlat(850000);
    expect(await paymentSplit(pay)).toEqual({ arrears_paise: 300000, advance_paise: 0, allocated: 550000 });
    const s = await expectAddsUp();
    expect(s).toMatchObject({ balance_paise: 0, arrears_paise: 0, advance_paise: 0, open_invoices: [] });
  });

  it("a part payment clears arrears first (the oldest money owed), then bills oldest-first", async () => {
    let s;
    await payFlat(200000);
    s = await expectAddsUp();
    expect(s.arrears_paise).toBe(100000);
    expect(s.open_invoices.map((i) => i.open_paise)).toEqual([275000, 275000]);

    await payFlat(200000);
    s = await expectAddsUp();
    expect(s.arrears_paise).toBe(0);
    expect(s.open_invoices.map((i) => [i.period, i.open_paise])).toEqual([["2026-09-01", 175000], ["2026-10-01", 275000]]);
  });

  it("paying one bill pays that bill, and only then arrears", async () => {
    const oct = (await statement()).open_invoices.find((i) => i.period === "2026-10-01")!;
    const pay = await payInvoice(oct.id, 275000);
    expect(await paymentSplit(pay)).toEqual({ arrears_paise: 0, advance_paise: 0, allocated: 275000 });
    const s = await expectAddsUp();
    expect(s.arrears_paise).toBe(300000);
    expect(s.open_invoices.map((i) => i.period)).toEqual(["2026-09-01"]);
  });

  it("an overpayment becomes advance only after arrears and bills are cleared, and the next bill uses it", async () => {
    const pay = await payFlat(900000);
    expect(await paymentSplit(pay)).toEqual({ arrears_paise: 300000, advance_paise: 50000, allocated: 550000 });
    expect((await expectAddsUp()).advance_paise).toBe(50000);
    await q(ids.treasA, "select public.run_invoices($1, date '2026-11-01')", [ids.societyA]);
    const s = await expectAddsUp();
    expect(s).toMatchObject({ balance_paise: 225000, advance_paise: 0, arrears_paise: 0 });
  });

  it("cash and cheque payments settle the same way", async () => {
    const [{ id }] = await q<{ id: string }>(ids.treasA,
      "insert into public.offline_payments (society_id, unit_id, method, amount_paise, received_on, recorded_by) values ($1, $2, 'cash', 400000, current_date, $3) returning id",
      [ids.societyA, ids.unitA101, ids.treasA]);
    const [{ p }] = await q<{ p: string }>(ids.presA, "select public.decide_offline_payment($1, true) as p", [id]);
    expect(await paymentSplit(p)).toEqual({ arrears_paise: 300000, advance_paise: 0, allocated: 100000 });
    await expectAddsUp();
  });

  it("shows a statement payment as waiting until the treasurer confirms it, without changing what's owed", async () => {
    await q(ids.resA, "select public.submit_flat_utr($1, '123412341234', 850000, current_date)", [ids.unitA101]);
    const s = await expectAddsUp();
    expect(s.balance_paise).toBe(850000);
    expect(s.pending).toEqual([expect.objectContaining({ utr: "123412341234", invoice_id: null })]);
    expect(await q(ids.treasA, "select 1 from public.inbox_items where kind = 'payment_submitted' and title = 'Payment to confirm: Flat A-101'")).toHaveLength(1);
  });

  it("a statement payment can't be sent for someone else's flat", async () => {
    await expect(q(ids.resA, "select public.submit_flat_utr($1, '123412341234', 100000, current_date)", [ids.unitA102])).rejects.toThrow(/not_allowed/);
    await expect(q(ids.resB, "select public.submit_flat_utr($1, '123412341234', 100000, current_date)", [ids.unitA101])).rejects.toThrow(/not_allowed/);
  });

  it("keeps every ledger group balanced", async () => {
    await payFlat(200000);
    await payFlat(900000);
    const [t] = await q<{ d: number; c: number }>(ids.treasA, "select sum(debit_paise)::bigint d, sum(credit_paise)::bigint c from public.ledger_entries where society_id = $1", [ids.societyA]);
    expect(Number(t.d)).toBe(Number(t.c));
  });
});

describe("arrears signed off after a flat already holds advance", () => {
  it("uses the advance on the arrears straight away", async () => {
    await q(ids.treasA, "select public.run_invoices($1, date '2026-10-01')", [ids.societyA]);
    await payFlat(375000); // ₹1,000 more than the bill → advance
    expect((await expectAddsUp()).advance_paise).toBe(100000);
    await openingArrears(300000);
    const s = await expectAddsUp();
    expect(s).toMatchObject({ balance_paise: 200000, arrears_paise: 200000, advance_paise: 0 });
  });
});
