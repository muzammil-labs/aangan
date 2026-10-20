import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { ids, seed } from "./fixtures";
import { as, count, createTestDb } from "./harness";

// Expenses: recorded by one person, approved by a different one; only approved spends are public.

let db: PGlite;

beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
});

const rows = <T = Record<string, unknown>>(user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query<T>(sql, params)).rows);

async function record(user: string = ids.treasA, society: string = ids.societyA, amount = 250_000) {
  const [e] = await rows<{ id: string }>(user,
    `insert into public.expenses (society_id, spent_on, category, description, vendor, amount_paise, recorded_by)
     values ($1, current_date, 'electricity', 'Common-area power bill', 'TSSPDCL', $2, $3) returning id`,
    [society, amount, user]);
  return e.id;
}
const decide = (user: string, id: string, approve: boolean) => rows(user, "select public.decide_expense($1, $2, 'ok')", [id, approve]);

describe("recording expenses", () => {
  it("the treasurer records one; it starts pending and is audited", async () => {
    const id = await record();
    expect(await rows(ids.treasA, "select status from public.expenses where id = $1", [id])).toEqual([{ status: "pending" }]);
    expect(await count(db, "select 1 from public.audit_log where entity = 'expenses' and entity_id = $1", [id])).toBe(1);
  });

  it("residents can't record one, and nobody can record into another society or pre-approve it", async () => {
    await expect(record(ids.resA)).rejects.toThrow(/row-level security/);
    await expect(record(ids.treasA, ids.societyB)).rejects.toThrow(/row-level security/);
    await expect(
      rows(ids.treasA, `insert into public.expenses (society_id, spent_on, category, description, amount_paise, recorded_by, status, decided_by)
                        values ($1, current_date, 'repairs', 'Sneaky approval', 100, $2, 'approved', $3)`, [ids.societyA, ids.treasA, ids.presA]),
    ).rejects.toThrow(/row-level security/);
  });

  it("rejects zero amounts and unknown categories", async () => {
    await expect(record(ids.treasA, ids.societyA, 0)).rejects.toThrow(/check constraint/);
    await expect(
      rows(ids.treasA, `insert into public.expenses (society_id, spent_on, category, description, amount_paise, recorded_by)
                        values ($1, current_date, 'gifts', 'Not a category', 100, $2)`, [ids.societyA, ids.treasA]),
    ).rejects.toThrow(/check constraint/);
  });
});

describe("second approver", () => {
  it("can't be approved by the person who recorded it", async () => {
    const id = await record(ids.treasA);
    await expect(decide(ids.treasA, id, true)).rejects.toThrow(/own_entry/);
    const mine = await record(ids.presA);
    await expect(decide(ids.presA, mine, true)).rejects.toThrow(/own_entry/);
  });

  it("another committee member approves it, and a decision is final", async () => {
    const id = await record(ids.treasA);
    await decide(ids.presA, id, true);
    expect(await rows(ids.presA, "select status, decided_by from public.expenses where id = $1", [id])).toEqual([{ status: "approved", decided_by: ids.presA }]);
    await expect(decide(ids.presA, id, false)).rejects.toThrow(/already_decided/);
  });

  it("residents and other societies' committees can't decide", async () => {
    const id = await record(ids.treasA);
    await expect(decide(ids.resA, id, true)).rejects.toThrow(/not_allowed/);
    await expect(decide(ids.presB, id, true)).rejects.toThrow(/not_allowed/);
  });

  it("the database refuses a forged decision row even from the owner", async () => {
    const id = await record(ids.treasA);
    await expect(
      db.query("update public.expenses set status = 'approved', decided_by = recorded_by where id = $1", [id]),
    ).rejects.toThrow(/check constraint/);
  });
});

describe("who sees what", () => {
  it("residents see only approved expenses; committee sees pending too; other societies see none", async () => {
    const pending = await record(ids.treasA);
    const approved = await record(ids.treasA);
    await decide(ids.presA, approved, true);
    expect((await rows<{ id: string }>(ids.resA, "select id from public.expenses")).map((r) => r.id)).toEqual([approved]);
    expect((await rows<{ id: string }>(ids.presA, "select id from public.expenses")).map((r) => r.id).sort()).toEqual([pending, approved].sort());
    expect(await rows(ids.resB, "select id from public.expenses")).toEqual([]);
    expect(await rows(ids.outsider, "select id from public.expenses")).toEqual([]);
  });
});

describe("transparency summary", () => {
  it("counts approved spend and collections, and hides pending spend", async () => {
    await db.query(
      `insert into public.payments (society_id, unit_id, method, amount_paise, received_on, receipt_number, confirmed_by)
       values ($1, $2, 'upi', 1000000, current_date, 'R-1', $3)`, [ids.societyA, ids.unitA101, ids.treasA]);
    const approved = await record(ids.treasA, ids.societyA, 300_000);
    await record(ids.treasA, ids.societyA, 999_999); // still pending
    await decide(ids.presA, approved, true);

    const [{ transparency_summary: s }] = await rows<{ transparency_summary: {
      months: { collected_paise: number; spent_paise: number }[]; categories: { category: string; spent_paise: number }[]; balance_paise: number;
      complaints: { raised: number };
    } }>(ids.resA, "select public.transparency_summary($1, 3)", [ids.societyA]);
    expect(s.months).toHaveLength(3);
    expect(s.months.at(-1)).toMatchObject({ collected_paise: 1_000_000, spent_paise: 300_000 });
    expect(s.categories).toEqual([{ category: "electricity", spent_paise: 300_000 }]);
    expect(s.balance_paise).toBe(700_000);
    expect(s.complaints.raised).toBeTypeOf("number");
  });

  it("is only for members of that society", async () => {
    await expect(rows(ids.resB, "select public.transparency_summary($1)", [ids.societyA])).rejects.toThrow(/not_allowed/);
    await expect(rows(ids.outsider, "select public.transparency_summary($1)", [ids.societyA])).rejects.toThrow(/not_allowed/);
  });
});
