import type { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { as, createTestDb } from "./harness";

// 0035: pilot_review() gives the day-30 numbers as counts, on the demo society.

const here = dirname(fileURLToPath(import.meta.url));
const seedSql = readFileSync(join(here, "..", "seed", "demo-society.sql"), "utf8");
const PRES = "d1000000-0000-4000-8000-000000000001";
const TREAS = "d1000000-0000-4000-8000-000000000002";
const RES = "d1000000-0000-4000-8000-000000000003";

let db: PGlite;
let soc: string;
type Review = {
  households: { flats: number; joined: number; active_7d: number };
  dues: { invoices: number; paid: number; paid_on_time: number };
  complaints: { raised: number; fixed: number; median_days_to_fix: number | null; fixed_with_after_photo: number };
  baseline: Record<string, unknown> | null;
};
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
async function review(from = day(-200), to = day(100)): Promise<Review> {
  await db.exec("set role service_role");
  try {
    return (await db.query<{ r: Review }>("select public.pilot_review($1, $2::date, $3::date) as r", [soc, from, to])).rows[0]!.r;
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
  soc = (await db.query<{ id: string }>("select pg_temp.seed_demo_society($1, $2, $3, null) as id", [PRES, TREAS, RES])).rows[0]!.id;
}, 120_000);

describe("pilot_review", () => {
  it("counts flats, households that joined, this month's maintenance and the seeded complaints", async () => {
    const r = await review();
    expect(r.households.flats).toBe(120);
    expect(r.households.joined).toBeGreaterThan(0);
    expect(r.households.joined).toBeLessThanOrEqual(120);
    expect(r.dues.invoices).toBe(120);
    expect(r.dues.paid).toBeGreaterThan(0);
    expect(r.dues.paid_on_time).toBeLessThanOrEqual(r.dues.paid);
    expect(r.complaints.raised).toBeGreaterThanOrEqual(5);
    expect(r.complaints.fixed).toBeLessThanOrEqual(r.complaints.raised);
    expect(r.baseline).toBeNull();
  });

  it("counts a flat active in the last 7 days once, however much it did", async () => {
    const r = await review();
    expect(r.households.active_7d).toBeGreaterThan(0);
    expect(r.households.active_7d).toBeLessThanOrEqual(120);
  });

  it("reports a period with nothing in it as zeros, with no median", async () => {
    const r = await review("2020-01-01", "2020-02-01");
    expect(r.dues).toEqual({ invoices: 0, paid: 0, paid_on_time: 0 });
    expect(r.complaints).toMatchObject({ raised: 0, fixed: 0, median_days_to_fix: null, fixed_with_after_photo: 0 });
  });

  it("puts the baseline beside the numbers once the committee has recorded one", async () => {
    await db.query(
      "insert into public.society_baselines (society_id, period_start, period_end, invoices_raised, paid_by_due_date, complaints_raised, median_days_to_fix, source) values ($1, '2026-07-01', '2026-09-30', 360, 190, 24, 6.5, 'committee sheet')",
      [soc]);
    const r = await review();
    expect(r.baseline).toMatchObject({ invoices_raised: 360, paid_by_due_date: 190, complaints_raised: 24, median_days_to_fix: 6.5, source: "committee sheet" });
  });

  it("refuses an impossible period, and is for the service role only", async () => {
    await expect(review("2026-02-01", "2026-01-01")).rejects.toThrow(/bad_period/);
    await expect(as(db, PRES, () => db.query("select public.pilot_review($1, '2026-01-01', '2026-12-31')", [soc]))).rejects.toThrow(/permission denied/);
  });
});
