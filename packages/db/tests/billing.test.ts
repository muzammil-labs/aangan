import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { ids, seed } from "./fixtures";
import { as, count, createTestDb } from "./harness";

// Day 4: billing rules, invoice runs, double-entry ledger, opening balances, advances, UTR submissions.

let db: PGlite;

beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
});

const q = <T = Record<string, unknown>>(user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query<T>(sql, params)).rows);

async function addRules() {
  await q(ids.treasA, "insert into public.billing_rules (society_id, name, method, amount_paise, due_day) values ($1, 'Maintenance', 'per_sqft', 300, 10)", [ids.societyA]);
  await q(ids.treasA, "insert into public.billing_rules (society_id, name, method, amount_paise, due_day) values ($1, 'Sinking fund', 'flat', 50000, 10)", [ids.societyA]);
}

const run = async (user: string = ids.treasA, period = "2026-10-15") =>
  (await q<{ run_invoices: Record<string, number> }>(user, "select public.run_invoices($1, $2::date)", [ids.societyA, period]))[0].run_invoices;

async function ledgerTotals(society = ids.societyA) {
  const { rows } = await db.query<{ d: string; c: string }>(
    "select coalesce(sum(debit_paise),0) as d, coalesce(sum(credit_paise),0) as c from public.ledger_entries where society_id = $1", [society]);
  return { debit: Number(rows[0].d), credit: Number(rows[0].c) };
}

const balance = async (user: string, unit: string) =>
  Number((await q<{ unit_balance: string }>(user, "select public.unit_balance($1)", [unit]))[0].unit_balance);

describe("billing rules", () => {
  it("members can read them; only billing roles can change them", async () => {
    await addRules();
    expect(await as(db, ids.resA, () => count(db, "select 1 from public.billing_rules"))).toBe(2);
    await expect(
      q(ids.resA, "insert into public.billing_rules (society_id, name, method, amount_paise) values ($1, 'x', 'flat', 1)", [ids.societyA]),
    ).rejects.toThrow(/row-level security/);
  });
});

describe("invoice runs", () => {
  it("bills every flat once per month: per-sq-ft + flat rules, numbered, due on the due day", async () => {
    await addRules();
    expect(await run()).toEqual({ created: 2, already_billed: 0, missing_area: 0, total_paise: 300 * 1200 + 50000 + 300 * 1500 + 50000 });
    const inv = await q<{ number: string; period: string; due_date: string; total_paise: string; status: string }>(ids.treasA,
      "select number, period::text, due_date::text, total_paise, status from public.invoices where unit_id = $1", [ids.unitA101]);
    expect(inv).toEqual([{ number: "INV-000001", period: "2026-10-01", due_date: "2026-10-10", total_paise: 410000, status: "issued" }]);
    expect(await count(db, "select 1 from public.invoice_lines il join public.invoices i on i.id = il.invoice_id where i.unit_id = $1", [ids.unitA101])).toBe(2);
  });

  it("running again for the same month creates nothing new", async () => {
    await addRules();
    await run();
    expect(await run()).toMatchObject({ created: 0, already_billed: 2 });
  });

  it("skips flats without an area when a per-sq-ft rule exists", async () => {
    await addRules();
    await db.query("update public.units set area_sqft = null where id = $1", [ids.unitA102]);
    expect(await run()).toMatchObject({ created: 1, missing_area: 1 });
  });

  it("needs rules, and only billing roles can run it", async () => {
    await expect(run()).rejects.toThrow(/no_rules/);
    await addRules();
    await expect(run(ids.resA)).rejects.toThrow(/not_allowed/);
    await expect(run(ids.presB)).rejects.toThrow(/not_allowed/);
  });
});

describe("ledger", () => {
  it("always balances, and every invoice posts dues receivable against income", async () => {
    await addRules();
    await run();
    const t = await ledgerTotals();
    expect(t.debit).toBe(t.credit);
    expect(t.debit).toBe(410000 + 500000);
    expect(await balance(ids.resA, ids.unitA101)).toBe(410000);
  });

  it("rejects an unbalanced entry even from privileged code", async () => {
    await expect(db.transaction(async (tx) => {
      await tx.query(
        "insert into public.ledger_entries (society_id, entry_group, account, unit_id, debit_paise, ref_type) values ($1, gen_random_uuid(), 'dues_receivable', $2, 100, 'adjustment')",
        [ids.societyA, ids.unitA101]);
    })).rejects.toThrow(/unbalanced/);
  });

  it("can't be edited or deleted, and users can't write it at all", async () => {
    await addRules();
    await run();
    await expect(db.query("update public.ledger_entries set debit_paise = 1 where debit_paise > 0")).rejects.toThrow(/can't be changed/);
    await expect(db.query("delete from public.ledger_entries")).rejects.toThrow(/can't be changed/);
    await expect(
      q(ids.treasA, "insert into public.ledger_entries (society_id, entry_group, account, debit_paise, ref_type) values ($1, gen_random_uuid(), 'bank', 1, 'adjustment')", [ids.societyA]),
    ).rejects.toThrow(/permission denied/);
  });

  it("invoices can't be edited by users", async () => {
    await addRules();
    await run();
    await expect(q(ids.treasA, "update public.invoices set total_paise = 1")).rejects.toThrow(/permission denied/);
  });
});

describe("opening balances and advances", () => {
  it("sign-off posts dues and advances to the ledger, once", async () => {
    await db.query("insert into public.opening_balances (society_id, unit_id, amount_paise) values ($1, $2, 250000), ($1, $3, -100000)", [ids.societyA, ids.unitA101, ids.unitA102]);
    await q(ids.treasA, "select public.sign_off_opening_balances($1)", [ids.societyA]);
    expect(await balance(ids.treasA, ids.unitA101)).toBe(250000);
    expect(await balance(ids.treasA, ids.unitA102)).toBe(-100000);
    const t = await ledgerTotals();
    expect(t.debit).toBe(t.credit);
    expect(await count(db, "select 1 from public.ledger_entries where ref_type = 'opening_balance'")).toBe(4);
  });

  it("an advance is used automatically against the next invoice", async () => {
    await db.query("insert into public.opening_balances (society_id, unit_id, amount_paise) values ($1, $2, -600000)", [ids.societyA, ids.unitA102]);
    await q(ids.treasA, "select public.sign_off_opening_balances($1)", [ids.societyA]);
    await addRules();
    await run();
    const [inv] = await q<{ paid_paise: string; status: string; total_paise: string }>(ids.treasA,
      "select paid_paise, status, total_paise from public.invoices where unit_id = $1", [ids.unitA102]);
    expect(inv).toEqual({ paid_paise: 500000, status: "paid", total_paise: 500000 });
    expect(await balance(ids.treasA, ids.unitA102)).toBe(-100000); // ₹1,000 advance still left
  });
});

describe("one-off charges", () => {
  it("billing roles add a charge to one flat; others can't; amounts are validated", async () => {
    await q(ids.treasA, "select public.add_charge($1, 'Painting contribution', 250000, null)", [ids.unitA101]);
    expect(await balance(ids.resA, ids.unitA101)).toBe(250000);
    await expect(q(ids.resA, "select public.add_charge($1, 'x charge', 100, null)", [ids.unitA101])).rejects.toThrow(/not_allowed/);
    await expect(q(ids.treasA, "select public.add_charge($1, 'Bad', 0, null)", [ids.unitA101])).rejects.toThrow(/invalid_amount/);
  });
});

describe("who sees money", () => {
  it("residents see only their flat's invoices and balance; treasurers see all; other societies see nothing", async () => {
    await addRules();
    await run();
    expect(await as(db, ids.resA, () => count(db, "select 1 from public.invoices"))).toBe(1);
    expect(await as(db, ids.treasA, () => count(db, "select 1 from public.invoices"))).toBe(2);
    expect(await as(db, ids.presB, () => count(db, "select 1 from public.invoices where society_id = $1", [ids.societyA]))).toBe(0);
    expect(await balance(ids.resA, ids.unitA102)).toBe(0); // not their flat: the function returns nothing
    expect(await as(db, ids.pendingA, () => count(db, "select 1 from public.ledger_entries"))).toBe(0);
  });
});

describe("UTR submissions", () => {
  async function invoiceA101() {
    await addRules();
    await run();
    return (await db.query<{ id: string }>("select id from public.invoices where unit_id = $1", [ids.unitA101])).rows[0].id;
  }

  it("a resident submits a UTR for their own invoice; the treasurer is told", async () => {
    const inv = await invoiceA101();
    await q(ids.resA, "select public.submit_utr($1, '4321 1234 5678', 410000, current_date)", [inv]);
    const [s] = await q<{ utr: string; status: string }>(ids.resA, "select utr, status from public.utr_submissions where invoice_id = $1", [inv]);
    expect(s).toEqual({ utr: "432112345678", status: "submitted" });
    expect(await q(ids.treasA, "select 1 from public.inbox_items where kind = 'payment_submitted'")).toHaveLength(1);
  });

  it("rejects other people's invoices, reused UTRs, malformed UTRs and odd dates", async () => {
    const inv = await invoiceA101();
    const other = (await db.query<{ id: string }>("select id from public.invoices where unit_id = $1", [ids.unitA102])).rows[0].id;
    await expect(q(ids.resA, "select public.submit_utr($1, '123456789012', 100, current_date)", [other])).rejects.toThrow(/not_allowed/);
    await q(ids.resA, "select public.submit_utr($1, '123456789012', 410000, current_date)", [inv]);
    await expect(q(ids.resA, "select public.submit_utr($1, '123456789012', 410000, current_date)", [inv])).rejects.toThrow(/duplicate_utr/);
    await expect(q(ids.resA, "select public.submit_utr($1, '12345', 410000, current_date)", [inv])).rejects.toThrow(/invalid_utr/);
    await expect(q(ids.resA, "select public.submit_utr($1, '222233334444', 410000, current_date + 10)", [inv])).rejects.toThrow(/invalid_date/);
  });

  it("the same UTR may exist in two different societies", async () => {
    const inv = await invoiceA101();
    await q(ids.resA, "select public.submit_utr($1, '999988887777', 410000, current_date)", [inv]); // B already has this UTR
    expect(await count(db, "select 1 from public.utr_submissions where utr = '999988887777'")).toBe(2);
  });
});
