import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { ids, seed } from "./fixtures";
import { as, createTestDb } from "./harness";

// 0024: the monthly report. Its numbers come from the books, and three checks computed from the ledger say whether
// they agree; a report is only called "checked" when all three hold.

let db: PGlite;
let thisMonth: string;
let invoiceA101: string;

type Report = {
  society: string;
  month: string;
  is_current: boolean;
  collected_paise: number;
  billed_paise: number;
  billed_paid_paise: number;
  spent_paise: number;
  spent_by_category: { category: string; spent_paise: number }[];
  fund_start_paise: number;
  fund_end_paise: number;
  owed_paise: number;
  advance_paise: number;
  flats_owing: number;
  complaints: { raised: number; fixed: number; on_time: number; avg_rating: number | null };
  contracts: { name: string; category: string; amc_end: string; contract_paise: number | null }[];
  checks: { collected_matches_ledger: boolean; fund_matches_ledger: boolean; ledger_balanced: boolean };
};

const q = <T = Record<string, unknown>>(user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query<T>(sql, params)).rows);
const report = async (user: string, month: string = thisMonth, society: string = ids.societyA) =>
  (await q<{ r: Report }>(user, "select public.monthly_report($1, $2::date) as r", [society, month]))[0]!.r;

beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
  thisMonth = (await db.query<{ m: string }>("select to_char(date_trunc('month', now() at time zone 'Asia/Kolkata'), 'YYYY-MM-DD') as m")).rows[0]!.m;
  await q(ids.treasA, "insert into public.billing_rules (society_id, name, method, amount_paise) values ($1, 'Maintenance', 'flat', 300000)", [ids.societyA]);
  await q(ids.treasA, "select public.run_invoices($1, $2::date)", [ids.societyA, thisMonth]);
  invoiceA101 = (await db.query<{ id: string }>("select id from public.invoices where unit_id = $1 and period = $2::date", [ids.unitA101, thisMonth])).rows[0]!.id;
});

async function pay(amount: number, utr = "111122223333") {
  await q(ids.resA, "select public.submit_utr($1, $2, $3, current_date)", [invoiceA101, utr, amount]);
  const sub = (await db.query<{ id: string }>("select id from public.utr_submissions where utr = $1", [utr])).rows[0]!.id;
  await q(ids.treasA, "select public.confirm_utr($1, null)", [sub]);
}
async function spend(amount: number, category = "electricity") {
  const [e] = await q<{ id: string }>(ids.treasA,
    `insert into public.expenses (society_id, spent_on, category, description, amount_paise, recorded_by)
     values ($1, current_date, $2, 'Test spend', $3, $4) returning id`,
    [ids.societyA, category, amount, ids.treasA]);
  await q(ids.presA, "select public.decide_expense($1, true, 'ok')", [e!.id]);
}

describe("the numbers", () => {
  it("adds up the month from payments, invoices, expenses and the ledger", async () => {
    await pay(270000);
    await spend(100000);
    await spend(50000, "repairs");
    await spend(25000);

    const r = await report(ids.resA);
    expect(r.society).toBe("Lakeview Residency");
    expect(r.month).toBe(thisMonth);
    expect(r.is_current).toBe(true);
    expect(r.collected_paise).toBe(270000);
    expect(r.billed_paise).toBe(600000);
    expect(r.billed_paid_paise).toBe(270000);
    expect(r.spent_paise).toBe(175000);
    expect(r.spent_by_category).toEqual([
      { category: "electricity", spent_paise: 125000 },
      { category: "repairs", spent_paise: 50000 },
    ]);
    expect(r.fund_start_paise).toBe(0);
    expect(r.fund_end_paise).toBe(270000 - 175000);
    // Two flats were billed 3,000 each; one has paid 2,700 of its bill.
    expect(r.owed_paise).toBe(600000 - 270000);
    expect(r.flats_owing).toBe(2);
    expect(r.checks).toEqual({ collected_matches_ledger: true, fund_matches_ledger: true, ledger_balanced: true });
  });

  it("keeps an earlier month apart: its own collected, and the fund carried into this one", async () => {
    await pay(300000);
    // Move that payment and an expense into last month.
    await db.query("update public.payments set received_on = (date_trunc('month', now() at time zone 'Asia/Kolkata') - interval '1 day')::date where society_id = $1", [ids.societyA]);
    const [e] = await q<{ id: string }>(ids.treasA,
      `insert into public.expenses (society_id, spent_on, category, description, amount_paise, recorded_by)
       values ($1, (date_trunc('month', now() at time zone 'Asia/Kolkata') - interval '1 day')::date, 'security', 'Guards', 80000, $2) returning id`,
      [ids.societyA, ids.treasA]);
    await q(ids.presA, "select public.decide_expense($1, true, null)", [e!.id]);

    const now = await report(ids.resA);
    expect(now.collected_paise).toBe(0);
    expect(now.spent_paise).toBe(0);
    expect(now.fund_start_paise).toBe(220000);
    expect(now.fund_end_paise).toBe(220000);

    const prev = (await db.query<{ m: string }>("select to_char(date_trunc('month', now() at time zone 'Asia/Kolkata') - interval '1 month', 'YYYY-MM-DD') as m")).rows[0]!.m;
    const last = await report(ids.resA, prev);
    expect(last.is_current).toBe(false);
    expect(last.collected_paise).toBe(300000);
    expect(last.spent_paise).toBe(80000);
    expect(last.fund_end_paise).toBe(220000);
    expect(last.checks.collected_matches_ledger).toBe(true);
  });

  it("counts complaints raised, fixed and fixed on time in the month", async () => {
    const make = async (sla: string) => {
      const [t] = await q<{ id: string }>(ids.resA,
        `insert into public.tickets (society_id, unit_id, raised_by, area, category_key, title)
         values ($1, $2, $3, 'unit', 'plumbing', 'Leak') returning id`, [ids.societyA, ids.unitA101, ids.resA]);
      await db.query("update public.tickets set status = 'resolved', resolved_at = now(), sla_due_at = $2, rating = 4 where id = $1", [t!.id, sla]);
    };
    await make(new Date(Date.now() + 3_600_000).toISOString());
    await make(new Date(Date.now() - 3_600_000).toISOString());
    await q(ids.resA, `insert into public.tickets (society_id, unit_id, raised_by, area, category_key, title)
                       values ($1, $2, $3, 'unit', 'plumbing', 'Still open')`, [ids.societyA, ids.unitA101, ids.resA]);
    const r = await report(ids.resA);
    expect(r.complaints).toEqual({ raised: 3, fixed: 2, on_time: 1, avg_rating: 4 });
  });

  it("lists contracts running in the month, soonest to end first, and not inactive ones", async () => {
    const add = (name: string, end: string, active = true) =>
      q(ids.treasA,
        `insert into public.vendors (society_id, name, category, amc_start, amc_end, contract_paise, active, created_by)
         values ($1, $2, 'lift', '1990-01-01', $3::date, 9600000, $4, $5)`,
        [ids.societyA, name, end, active, ids.treasA]);
    await add("Otis", "2099-03-31");
    await add("Kirloskar", "2099-01-15");
    await add("Old contract", "2000-01-01");
    await add("Dormant", "2099-02-01", false);
    const r = await report(ids.resA);
    expect(r.contracts.map((c) => c.name)).toEqual(["Kirloskar", "Otis"]);
    expect(r.contracts[0]).toMatchObject({ category: "lift", amc_end: "2099-01-15", contract_paise: 9600000 });
  });
});

describe("the checks", () => {
  it("fail when the ledger and the payments disagree", async () => {
    await pay(300000);
    // A bank debit the payments table knows nothing about, balanced by an advance credit so the books still balance.
    const [p] = await q<{ id: string }>(ids.treasA, "select id from public.payments where society_id = $1", [ids.societyA]);
    await db.exec(
      `begin;
       insert into public.ledger_entries (society_id, entry_group, account, debit_paise, ref_type, ref_id)
       values ('${ids.societyA}', '00000000-0000-4000-8000-0000000000e1', 'bank', 5000, 'payment', '${p!.id}');
       insert into public.ledger_entries (society_id, entry_group, account, unit_id, credit_paise, ref_type, ref_id)
       values ('${ids.societyA}', '00000000-0000-4000-8000-0000000000e1', 'advance', '${ids.unitA101}', 5000, 'payment', '${p!.id}');
       commit;`,
    );
    const r = await report(ids.resA);
    expect(r.checks).toEqual({ collected_matches_ledger: false, fund_matches_ledger: false, ledger_balanced: true });
  });

  it("fail when an entry group doesn't balance", async () => {
    await pay(300000);
    await db.exec(
      `set session_replication_role = replica;
       insert into public.ledger_entries (society_id, entry_group, account, unit_id, debit_paise, ref_type)
       values ('${ids.societyA}', gen_random_uuid(), 'dues_receivable', '${ids.unitA101}', 100, 'adjustment');
       set session_replication_role = origin;`,
    );
    expect((await report(ids.resA)).checks).toEqual({ collected_matches_ledger: true, fund_matches_ledger: true, ledger_balanced: false });
  });
});

describe("who can ask", () => {
  it("never mixes in another society's money", async () => {
    await pay(270000);
    // Society B's seeded payment is 3,000; it must not appear in A's report.
    expect((await report(ids.resA)).collected_paise).toBe(270000);
    expect((await report(ids.presB, thisMonth, ids.societyB)).collected_paise).toBe(300000);
  });

  it("refuses people outside the society, signed-out callers and months that haven't happened", async () => {
    await expect(report(ids.presB)).rejects.toThrow(/not_allowed/);
    await expect(report(ids.outsider)).rejects.toThrow(/not_allowed/);
    await expect(as(db, null, () => db.query("select public.monthly_report($1, $2::date)", [ids.societyA, thisMonth]))).rejects.toThrow(/permission denied/);
    await expect(report(ids.resA, "2099-01-01")).rejects.toThrow(/bad_month/);
  });
});
