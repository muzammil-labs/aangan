import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { ids, seed } from "./fixtures";
import { as, count, createTestDb } from "./harness";

// 0040: the opening fund. One committee member records the money in the society's bank at the start of a date, a second
// signs it off, and only then does the monthly report and the transparency page start from it. Before that they call
// the number what it is: collected minus spent since joining.

let db: PGlite;
let thisMonth: string;
let lastMonth: string;

type Report = { fund_basis: "bank" | "since_joining"; fund_start_paise: number; fund_end_paise: number; collected_paise: number; spent_paise: number; checks: Record<string, boolean> };
type Summary = { balance_paise: number; fund_basis: "bank" | "since_joining" };

const q = <T = Record<string, unknown>>(user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query<T>(sql, params)).rows);
const record = (user: string, amount: number, asOf: string, society: string = ids.societyA) =>
  q(user, "select public.record_opening_fund($1, $2, $3::date)", [society, amount, asOf]);
const signOff = (user: string, society: string = ids.societyA) => q(user, "select public.sign_off_opening_fund($1)", [society]);
const report = async (user: string, month: string = thisMonth, society: string = ids.societyA) =>
  (await q<{ r: Report }>(user, "select public.monthly_report($1, $2::date) as r", [society, month]))[0]!.r;
const summary = async (user: string, society: string = ids.societyA) =>
  (await q<{ s: Summary }>(user, "select public.transparency_summary($1, 6) as s", [society]))[0]!.s;

/** A payment of `amount` received on `day`, with its ledger entries, through the real functions. */
async function pay(amount: number, day: string, utr: string) {
  const invoice = (await db.query<{ id: string }>("select id from public.invoices where unit_id = $1 and period = $2::date", [ids.unitA101, thisMonth])).rows[0]!.id;
  await q(ids.resA, "select public.submit_utr($1, $2, $3, current_date)", [invoice, utr, amount]);
  const sub = (await db.query<{ id: string }>("select id from public.utr_submissions where utr = $1", [utr])).rows[0]!.id;
  await q(ids.treasA, "select public.confirm_utr($1, null)", [sub]);
  await db.query("update public.payments set received_on = $2::date where society_id = $1 and received_on = current_date and amount_paise = $3", [ids.societyA, day, amount]);
}
async function spend(amount: number, day: string) {
  const [e] = await q<{ id: string }>(ids.treasA,
    `insert into public.expenses (society_id, spent_on, category, description, amount_paise, recorded_by)
     values ($1, $2::date, 'electricity', 'Test spend', $3, $4) returning id`, [ids.societyA, day, amount, ids.treasA]);
  await q(ids.presA, "select public.decide_expense($1, true, 'ok')", [e!.id]);
}

beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
  const m = (await db.query<{ this: string; last: string }>(
    `select to_char(date_trunc('month', now() at time zone 'Asia/Kolkata'), 'YYYY-MM-DD') as this,
            to_char(date_trunc('month', now() at time zone 'Asia/Kolkata') - interval '1 month', 'YYYY-MM-DD') as last`)).rows[0]!;
  thisMonth = m.this;
  lastMonth = m.last;
  await q(ids.treasA, "insert into public.billing_rules (society_id, name, method, amount_paise) values ($1, 'Maintenance', 'flat', 300000)", [ids.societyA]);
  await q(ids.treasA, "select public.run_invoices($1, $2::date)", [ids.societyA, thisMonth]);
});

describe("recording and signing off", () => {
  it("only people who manage billing in that society can record, and a resident can't even read it", async () => {
    await expect(record(ids.resA, 500000, lastMonth)).rejects.toThrow(/not_allowed/);
    await expect(record(ids.presB, 500000, lastMonth)).rejects.toThrow(/not_allowed/);
    await record(ids.treasA, 500000, lastMonth);
    expect(await as(db, ids.resA, () => count(db, "select 1 from public.opening_funds"))).toBe(0);
    expect(await as(db, ids.presB, () => count(db, "select 1 from public.opening_funds"))).toBe(0);
    expect(await as(db, ids.treasA, () => count(db, "select 1 from public.opening_funds"))).toBe(1);
  });

  it("nobody writes the table directly", async () => {
    await record(ids.treasA, 500000, lastMonth);
    await expect(q(ids.treasA, "update public.opening_funds set amount_paise = 1")).rejects.toThrow(/permission denied/);
    await expect(q(ids.treasA, "delete from public.opening_funds")).rejects.toThrow(/permission denied/);
  });

  it("refuses an amount or a date that can't be right", async () => {
    await expect(record(ids.treasA, -1, lastMonth)).rejects.toThrow(/bad_amount/);
    await expect(record(ids.treasA, 100000000001, lastMonth)).rejects.toThrow(/bad_amount/);
    await expect(record(ids.treasA, 500000, "2099-01-01")).rejects.toThrow(/bad_date/);
    await expect(record(ids.treasA, 500000, "1999-12-31")).rejects.toThrow(/bad_date/);
  });

  it("can be re-entered until it is signed off, and then the new entry is the recorder's", async () => {
    await record(ids.treasA, 500000, lastMonth);
    await record(ids.presA, 750000, lastMonth);
    const rows = await q<{ amount_paise: number; recorded_by: string }>(ids.treasA, "select amount_paise, recorded_by from public.opening_funds");
    expect(rows).toEqual([{ amount_paise: 750000, recorded_by: ids.presA }]);
  });

  it("is signed off by a second person, never the one who recorded it", async () => {
    await expect(signOff(ids.treasA)).rejects.toThrow(/nothing_to_sign/);
    await record(ids.treasA, 500000, lastMonth);
    await expect(signOff(ids.treasA)).rejects.toThrow(/same_person/);
    await expect(signOff(ids.resA)).rejects.toThrow(/not_allowed/);
    await signOff(ids.presA);
    const [row] = await q<{ signed_off_by: string }>(ids.treasA, "select signed_off_by from public.opening_funds");
    expect(row!.signed_off_by).toBe(ids.presA);
  });

  it("the table itself refuses a sign-off by the recorder", async () => {
    await record(ids.treasA, 500000, lastMonth);
    await expect(db.query("update public.opening_funds set signed_off_by = recorded_by, signed_off_at = now()")).rejects.toThrow(/opening_funds_second_person/);
  });

  it("is locked after sign-off: no re-entry, no second sign-off", async () => {
    await record(ids.treasA, 500000, lastMonth);
    await signOff(ids.presA);
    await expect(record(ids.treasA, 1, lastMonth)).rejects.toThrow(/locked/);
    await expect(record(ids.presA, 1, lastMonth)).rejects.toThrow(/locked/);
    await expect(signOff(ids.presA)).rejects.toThrow(/locked/);
    const [row] = await q<{ amount_paise: number }>(ids.treasA, "select amount_paise from public.opening_funds");
    expect(row!.amount_paise).toBe(500000);
  });

  it("keeps societies apart", async () => {
    await record(ids.treasA, 500000, lastMonth);
    await signOff(ids.presA);
    await expect(signOff(ids.presB, ids.societyB)).rejects.toThrow(/nothing_to_sign/);
    expect((await report(ids.presB, thisMonth, ids.societyB)).fund_basis).toBe("since_joining");
  });
});

// 0042: a signed-off opening fund is corrected by a proposal that a different member approves.
describe("correcting a signed-off opening fund (0042)", () => {
  const propose = (user: string, amount: number, asOf: string, reason = "The statement showed a different balance") =>
    q(user, "select public.propose_opening_fund_change($1, $2, $3::date, $4)", [ids.societyA, amount, asOf, reason]);
  const decide = (user: string, approve: boolean | null) => q(user, "select public.decide_opening_fund_change($1, $2)", [ids.societyA, approve]);
  const fund = async () => (await q<{ amount_paise: number; as_of: string; recorded_by: string; signed_off_by: string; pending_by: string | null; pending_amount_paise: number | null }>(
    ids.treasA, "select amount_paise, to_char(as_of, 'YYYY-MM-DD') as as_of, recorded_by, signed_off_by, pending_by, pending_amount_paise from public.opening_funds"))[0]!;

  beforeEach(async () => {
    await record(ids.treasA, 50000000, lastMonth);
    await signOff(ids.presA);
  });

  it("only works on a signed-off fund, for people who manage billing, with a reason and a real change", async () => {
    await expect(propose(ids.resA, 40000000, lastMonth)).rejects.toThrow(/not_allowed/);
    await expect(propose(ids.presB, 40000000, lastMonth)).rejects.toThrow(/not_allowed/);
    await expect(propose(ids.treasA, 40000000, lastMonth, "ab")).rejects.toThrow(/bad_reason/);
    await expect(propose(ids.treasA, -5, lastMonth)).rejects.toThrow(/bad_amount/);
    await expect(propose(ids.treasA, 40000000, "2099-01-01")).rejects.toThrow(/bad_date/);
    await expect(propose(ids.treasA, 50000000, lastMonth)).rejects.toThrow(/no_change/);
  });

  it("refuses when there is nothing signed to correct", async () => {
    const fresh = await createTestDb();
    await seed(fresh);
    await expect(as(fresh, ids.treasA, () => fresh.query("select public.propose_opening_fund_change($1, 1, current_date, 'some reason')", [ids.societyA]))).rejects.toThrow(/nothing_to_correct/);
    await as(fresh, ids.treasA, () => fresh.query("select public.record_opening_fund($1, 100, current_date)", [ids.societyA]));
    await expect(as(fresh, ids.treasA, () => fresh.query("select public.propose_opening_fund_change($1, 1, current_date, 'some reason')", [ids.societyA]))).rejects.toThrow(/not_signed/);
  });

  it("leaves the signed figure in force until a different member approves", async () => {
    await pay(270000, thisMonth, "111122223333");
    await propose(ids.treasA, 40000000, lastMonth);
    expect(await fund()).toMatchObject({ amount_paise: 50000000, pending_by: ids.treasA, pending_amount_paise: 40000000 });
    expect((await report(ids.resA)).fund_end_paise).toBe(50000000 + 270000);
    await expect(decide(ids.treasA, true)).rejects.toThrow(/same_person/);
    await expect(decide(ids.resA, true)).rejects.toThrow(/not_allowed/);
    await expect(decide(ids.presA, null)).rejects.toThrow(/not_allowed/);

    await decide(ids.presA, true);
    expect(await fund()).toMatchObject({ amount_paise: 40000000, recorded_by: ids.treasA, signed_off_by: ids.presA, pending_by: null, pending_amount_paise: null });
    const r = await report(ids.resA);
    expect(r.fund_basis).toBe("bank");
    expect(r.fund_end_paise).toBe(40000000 + 270000);
    expect((await summary(ids.resA)).balance_paise).toBe(40000000 + 270000);
  });

  it("can also change the date, and a rejection leaves everything as it was", async () => {
    await propose(ids.presA, 50000000, thisMonth);
    await decide(ids.treasA, false);
    expect(await fund()).toMatchObject({ amount_paise: 50000000, as_of: lastMonth, pending_by: null });
    await expect(decide(ids.treasA, true)).rejects.toThrow(/nothing_pending/);
    await propose(ids.presA, 50000000, thisMonth);
    await decide(ids.treasA, true);
    expect(await fund()).toMatchObject({ as_of: thisMonth, signed_off_by: ids.treasA });
  });

  it("a newer proposal replaces an older one, and the old values stay in the audit log", async () => {
    await propose(ids.treasA, 40000000, lastMonth);
    await propose(ids.presA, 30000000, lastMonth);
    expect(await fund()).toMatchObject({ pending_by: ids.presA, pending_amount_paise: 30000000 });
    await decide(ids.treasA, true);
    const history = await db.query<{ before: { amount_paise?: number } | null; after: { amount_paise?: number } | null }>(
      "select before, after from public.audit_log where society_id = $1 and entity = 'opening_funds' and action = 'update' order by at, id", [ids.societyA]);
    expect(history.rows.some((h) => Number(h.before?.amount_paise) === 50000000 && Number(h.after?.amount_paise) === 30000000)).toBe(true);
  });

  it("a resident can't read a proposal, and nobody writes the pending columns directly", async () => {
    await propose(ids.treasA, 40000000, lastMonth);
    expect(await as(db, ids.resA, () => count(db, "select 1 from public.opening_funds"))).toBe(0);
    await expect(q(ids.treasA, "update public.opening_funds set pending_by = null")).rejects.toThrow(/permission denied/);
  });
});

describe("the monthly report and the transparency page", () => {
  it("call the number 'since joining' until an opening fund is signed off", async () => {
    await pay(270000, thisMonth, "111122223333");
    await spend(100000, thisMonth);
    const r = await report(ids.resA);
    expect(r.fund_basis).toBe("since_joining");
    expect(r.fund_end_paise).toBe(170000);
    expect((await summary(ids.resA))).toMatchObject({ balance_paise: 170000, fund_basis: "since_joining" });

    // Recorded but not yet signed off: still the old figure, and nothing about the bank balance leaks.
    await record(ids.treasA, 500000, lastMonth);
    expect((await report(ids.resA)).fund_basis).toBe("since_joining");
    expect((await summary(ids.resA)).fund_basis).toBe("since_joining");
  });

  it("start from the signed-off bank balance, then add collections and take off approved spending", async () => {
    // The bank held ₹5,00,000 at the start of last month; this month ₹2,700 came in and ₹1,000 went out.
    await pay(270000, thisMonth, "111122223333");
    await spend(100000, thisMonth);
    await record(ids.treasA, 50000000, lastMonth);
    await signOff(ids.presA);

    const r = await report(ids.resA);
    expect(r.fund_basis).toBe("bank");
    expect(r.fund_start_paise).toBe(50000000);
    expect(r.fund_end_paise).toBe(50000000 + 270000 - 100000);
    // The other checks are about the books and are unchanged.
    expect(r.checks).toEqual({ collected_matches_ledger: true, fund_matches_ledger: true, ledger_balanced: true });

    expect(await summary(ids.resA)).toMatchObject({ balance_paise: 50000000 + 270000 - 100000, fund_basis: "bank" });
  });

  it("count only money dated on or after the opening date", async () => {
    // A payment and an expense from before the opening date are already inside the bank balance.
    await pay(270000, lastMonth, "111122223333");
    await spend(40000, lastMonth);
    await record(ids.treasA, 50000000, thisMonth);
    await signOff(ids.presA);
    const r = await report(ids.resA);
    expect(r.fund_basis).toBe("bank");
    expect(r.fund_start_paise).toBe(50000000);
    expect(r.fund_end_paise).toBe(50000000);
    expect((await summary(ids.resA)).balance_paise).toBe(50000000);
  });

  it("leave a month that starts before the opening date on the old basis", async () => {
    await pay(270000, lastMonth, "111122223333");
    await record(ids.treasA, 50000000, thisMonth);
    await signOff(ids.presA);
    const last = await report(ids.resA, lastMonth);
    expect(last.fund_basis).toBe("since_joining");
    expect(last.fund_end_paise).toBe(270000);
  });
});
