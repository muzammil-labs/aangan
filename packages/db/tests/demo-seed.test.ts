import type { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { as, createTestDb } from "./harness";

// The demo society seed (packages/db/seed/demo-society.sql) that `npm run db:seed-demo` runs.
const here = dirname(fileURLToPath(import.meta.url));
const seedSql = readFileSync(join(here, "..", "seed", "demo-society.sql"), "utf8");
const verifySql = readFileSync(join(here, "..", "backup", "verify-restore.sql"), "utf8");

const PRES = "d1000000-0000-4000-8000-000000000001";
const TREAS = "d1000000-0000-4000-8000-000000000002";
const RES = "d1000000-0000-4000-8000-000000000003";

async function one<T>(db: PGlite, sql: string, params: unknown[] = []): Promise<T> {
  return (await db.query<T>(sql, params)).rows[0];
}

describe("demo society seed", () => {
  let db: PGlite;
  let soc: string;

  beforeAll(async () => {
    db = await createTestDb();
    for (const [id, email] of [[PRES, "me+president@example.com"], [TREAS, "me+treasurer@example.com"], [RES, "me+resident@example.com"]]) {
      await db.query("insert into auth.users (id, email) values ($1, $2)", [id, email]);
    }
    await db.exec(seedSql);
    soc = (await one<{ id: string }>(db, "select pg_temp.seed_demo_society($1, $2, $3, null) as id", [PRES, TREAS, RES])).id;
  }, 120_000);

  it("builds 120 flats with this month's invoices", async () => {
    expect((await one<{ n: number }>(db, "select count(*)::int as n from public.units where society_id = $1", [soc])).n).toBe(120);
    expect((await one<{ n: number }>(db, "select count(*)::int as n from public.invoices where society_id = $1 and kind = 'maintenance'", [soc])).n).toBe(120);
  });

  it("confirms most payments and leaves three for the treasurer", async () => {
    const r = await one<{ confirmed: number; waiting: number }>(
      db,
      `select count(*) filter (where status = 'confirmed')::int as confirmed, count(*) filter (where status = 'submitted')::int as waiting
         from public.utr_submissions where society_id = $1`,
      [soc],
    );
    expect(r.waiting).toBe(3);
    expect(r.confirmed).toBeGreaterThan(70);
    expect((await one<{ n: number }>(db, "select count(*)::int as n from public.payments where society_id = $1", [soc])).n).toBe(r.confirmed);
  });

  it("keeps the demo resident's own flat unpaid, ready for the ₹1 walkthrough", async () => {
    const r = await one<{ status: string }>(
      db,
      `select iv.status from public.invoices iv join public.memberships m on m.unit_id = iv.unit_id
        where m.profile_id = $1 and iv.society_id = $2`,
      [RES, soc],
    );
    expect(r.status).toBe("issued");
  });

  it("has complaints in every state, two of them overdue", async () => {
    const rows = (await db.query<{ status: string; overdue: boolean }>(
      "select status::text, (sla_due_at < now() and status in ('open','assigned','in_progress')) as overdue from public.tickets where society_id = $1",
      [soc],
    )).rows;
    expect(new Set(rows.map((r) => r.status))).toEqual(new Set(["open", "assigned", "in_progress", "resolved", "closed"]));
    expect(rows.filter((r) => r.overdue)).toHaveLength(2);
  });

  it("leaves a balanced ledger with no orphans", async () => {
    await expect(db.exec(verifySql)).resolves.toBeDefined();
  });

  it("the restore check catches an invoice whose paid amount disagrees with its payments", async () => {
    const inv = (await db.query<{ id: string }>("select id from public.invoices where society_id = $1 and status = 'paid' limit 1", [soc])).rows[0]!;
    await db.query("update public.invoices set paid_paise = paid_paise - 100 where id = $1", [inv.id]);
    try {
      await expect(db.exec(verifySql)).rejects.toThrow(/differs from their payment allocations/);
    } finally {
      await db.query("update public.invoices set paid_paise = paid_paise + 100 where id = $1", [inv.id]);
    }
    await expect(db.exec(verifySql)).resolves.toBeDefined();
  });

  it("is visible to its members only through RLS", async () => {
    const seen = await as(db, RES, () => db.query("select id from public.societies"));
    expect(seen.rows).toEqual([{ id: soc }]);
  });

  it("refuses to run twice", async () => {
    await expect(db.query("select pg_temp.seed_demo_society($1, $2, $3, null)", [PRES, TREAS, RES])).rejects.toThrow(/demo_exists/);
  });

  it("has approved expenses for the transparency page and one still waiting for approval", async () => {
    const r = await one<{ approved: number; pending: number; self_approved: number }>(
      db,
      `select count(*) filter (where status = 'approved')::int as approved,
              count(*) filter (where status = 'pending')::int as pending,
              count(*) filter (where decided_by = recorded_by)::int as self_approved
       from public.expenses where society_id = $1`,
      [soc],
    );
    expect(r).toEqual({ approved: 8, pending: 1, self_approved: 0 });
  });

  it("has an open poll and a bookable clubhouse", async () => {
    const r = await one<{ polls: number; amenities: number }>(
      db,
      `select (select count(*)::int from public.polls where society_id = $1 and closed_at is null and closes_at > now()) as polls,
              (select count(*)::int from public.amenities where society_id = $1 and active) as amenities`,
      [soc],
    );
    expect(r).toEqual({ polls: 1, amenities: 1 });
  });
});
