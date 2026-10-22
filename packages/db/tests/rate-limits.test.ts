import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { ids, seed } from "./fixtures";
import { as, createTestDb } from "./harness";

// 0032: the burst limiter counts per bucket and key, refuses past the limit, starts again in the next window,
// and is for the service role only.

let db: PGlite;
async function take(bucket: string, key: string, limit: number, seconds = 600) {
  await db.exec("set role service_role");
  try {
    return (await db.query<{ ok: boolean }>("select public.take_rate_limit($1, $2, $3, $4) as ok", [bucket, key, limit, seconds])).rows[0]!.ok;
  } finally {
    await db.exec("reset role");
  }
}

beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
});

describe("take_rate_limit", () => {
  it("allows up to the limit, then refuses", async () => {
    for (let i = 0; i < 3; i++) expect(await take("login", "a", 3)).toBe(true);
    expect(await take("login", "a", 3)).toBe(false);
    expect(await take("login", "a", 3)).toBe(false);
  });

  it("counts each bucket and key on its own", async () => {
    for (let i = 0; i < 3; i++) await take("login", "a", 3);
    expect(await take("login", "b", 3)).toBe(true);
    expect(await take("verify", "a", 3)).toBe(true);
  });

  it("starts again in the next window", async () => {
    for (let i = 0; i < 4; i++) await take("login", "a", 3);
    expect(await take("login", "a", 3)).toBe(false);
    await db.query("update public.rate_limits set window_start = window_start - interval '1 hour'");
    expect(await take("login", "a", 3)).toBe(true);
  });

  it("refuses silly settings", async () => {
    await expect(take("login", "a", 0)).rejects.toThrow(/bad_limit/);
    await expect(take("login", "a", 3, 0)).rejects.toThrow(/bad_limit/);
    await expect(take("login", "a", 3, 999999)).rejects.toThrow(/bad_limit/);
  });

  it("can't be used or read by a signed-in person", async () => {
    await expect(as(db, ids.resA, () => db.query("select public.take_rate_limit('x', 'y', 5, 60)"))).rejects.toThrow(/permission denied/);
    await expect(as(db, ids.resA, () => db.query("select * from public.rate_limits"))).rejects.toThrow(/permission denied/);
  });
});
