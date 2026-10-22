import type { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { as, createTestDb } from "./harness";

// 0033: money_invariants() is silent on honest books (the whole demo society, with its payments, advances and
// arrears) and names the problem when a row is tampered with.

const here = dirname(fileURLToPath(import.meta.url));
const seedSql = readFileSync(join(here, "..", "seed", "demo-society.sql"), "utf8");
const PRES = "d1000000-0000-4000-8000-000000000001";
const TREAS = "d1000000-0000-4000-8000-000000000002";
const RES = "d1000000-0000-4000-8000-000000000003";

let db: PGlite;
async function problems() {
  await db.exec("set role service_role");
  try {
    return (await db.query<{ problem: string; ref_id: string | null; expected_paise: number; actual_paise: number }>("select * from public.money_invariants()")).rows;
  } finally {
    await db.exec("reset role");
  }
}

beforeAll(async () => {
  db = await createTestDb();
  for (const [id, email] of [[PRES, "me+president@example.com"], [TREAS, "me+treasurer@example.com"], [RES, "me+resident@example.com"]]) {
    await db.query("insert into auth.users (id, email) values ($1, $2)", [id, email]);
  }
  await db.exec(seedSql);
  await db.query("select pg_temp.seed_demo_society($1, $2, $3, null)", [PRES, TREAS, RES]);
}, 120_000);

describe("money_invariants", () => {
  it("finds nothing wrong in an honest society", async () => {
    expect(await problems()).toEqual([]);
  });

  it("names an invoice whose paid amount doesn't match its payments", async () => {
    const inv = (await db.query<{ id: string }>("select id from public.invoices where paid_paise = 0 and total_paise > 100 limit 1")).rows[0]!;
    await db.query("update public.invoices set paid_paise = 100, status = 'partially_paid' where id = $1", [inv.id]);
    expect(await problems()).toEqual([expect.objectContaining({ problem: "invoice_paid_mismatch", ref_id: inv.id, expected_paise: 100, actual_paise: 0 })]);
    await db.query("update public.invoices set paid_paise = 0, status = 'issued' where id = $1", [inv.id]);
    expect(await problems()).toEqual([]);
  });

  it("names a payment whose parts don't add up to what was received", async () => {
    const p = (await db.query<{ id: string; amount_paise: string }>("select id, amount_paise from public.payments limit 1")).rows[0]!;
    await db.query("update public.payments set amount_paise = amount_paise + 500 where id = $1", [p.id]);
    expect(await problems()).toEqual([expect.objectContaining({ problem: "payment_split_mismatch", ref_id: p.id })]);
    await db.query("update public.payments set amount_paise = amount_paise - 500 where id = $1", [p.id]);
    expect(await problems()).toEqual([]);
  });

  it("names a society whose ledger doesn't balance", async () => {
    await db.exec("alter table public.ledger_entries disable trigger user");
    const le = (await db.query<{ id: string; society_id: string }>("select id, society_id from public.ledger_entries where debit_paise > 0 limit 1")).rows[0]!;
    await db.query("update public.ledger_entries set debit_paise = debit_paise + 7 where id = $1", [le.id]);
    expect(await problems()).toEqual([expect.objectContaining({ problem: "ledger_unbalanced" })]);
    await db.query("update public.ledger_entries set debit_paise = debit_paise - 7 where id = $1", [le.id]);
    await db.exec("alter table public.ledger_entries enable trigger user");
    expect(await problems()).toEqual([]);
  });

  it("is for the service role only", async () => {
    await expect(as(db, PRES, () => db.query("select * from public.money_invariants()"))).rejects.toThrow(/permission denied/);
  });
});
