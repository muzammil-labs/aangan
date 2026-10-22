import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { ids, seed } from "./fixtures";
import { as, count, createTestDb } from "./harness";

// Fair use for AI: each AI call takes one unit of a per-person daily allowance.

let db: PGlite;
beforeAll(async () => {
  db = await createTestDb();
  await seed(db);
});
const take = (user: string, society: string, kind: string) =>
  as(db, user, async () => (await db.query<{ ok: boolean }>("select public.take_ai_quota($1, $2) as ok", [society, kind])).rows[0].ok);

describe("take_ai_quota", () => {
  it("allows 15 helpdesk questions a day, then refuses, without touching other features", async () => {
    for (let i = 0; i < 15; i++) expect(await take(ids.resA, ids.societyA, "helpdesk")).toBe(true);
    expect(await take(ids.resA, ids.societyA, "helpdesk")).toBe(false);
    expect(await take(ids.resA, ids.societyA, "complaint_photo")).toBe(true);
    // Someone else in the same society still has their own allowance.
    expect(await take(ids.presA, ids.societyA, "helpdesk")).toBe(true);
  });

  it("allows 20 payment screenshot reads a day, then refuses, independently of the other features", async () => {
    for (let i = 0; i < 20; i++) expect(await take(ids.resB, ids.societyB, "payment_screenshot")).toBe(true);
    expect(await take(ids.resB, ids.societyB, "payment_screenshot")).toBe(false);
    expect(await take(ids.resB, ids.societyB, "helpdesk")).toBe(true);
    // The allowance is the resident's own: the president of the same society still has theirs.
    expect(await take(ids.presB, ids.societyB, "payment_screenshot")).toBe(true);
  });

  it("allows 10 voice complaints a day, then refuses", async () => {
    for (let i = 0; i < 10; i++) expect(await take(ids.resB, ids.societyB, "complaint_voice")).toBe(true);
    expect(await take(ids.resB, ids.societyB, "complaint_voice")).toBe(false);
    expect(await take(ids.presB, ids.societyB, "complaint_voice")).toBe(true);
  });

  it("frees the allowance after 24 hours", async () => {
    await db.query("update public.ai_usage set created_at = now() - interval '25 hours' where profile_id = $1 and kind = 'helpdesk'", [ids.resA]);
    expect(await take(ids.resA, ids.societyA, "helpdesk")).toBe(true);
  });

  it("refuses other societies, outsiders and unknown features", async () => {
    await expect(take(ids.resA, ids.societyB, "helpdesk")).rejects.toThrow(/not_allowed/);
    await expect(take(ids.outsider, ids.societyA, "helpdesk")).rejects.toThrow(/not_allowed/);
    await expect(take(ids.resA, ids.societyA, "poetry")).rejects.toThrow(/bad_kind/);
  });

  it("shows people only their own usage and can't be written directly", async () => {
    const mine = await as(db, ids.resA, () => count(db, "select 1 from public.ai_usage"));
    expect(mine).toBe(await count(db, "select 1 from public.ai_usage where profile_id = $1", [ids.resA]));
    expect(await as(db, ids.presA, () => count(db, "select 1 from public.ai_usage where profile_id = $1", [ids.resA]))).toBe(0);
    await expect(
      as(db, ids.resA, () => db.query("insert into public.ai_usage (profile_id, society_id, kind) values ($1, $2, 'helpdesk')", [ids.resA, ids.societyA])),
    ).rejects.toThrow(/permission denied/);
    await expect(as(db, ids.resA, () => db.query("delete from public.ai_usage"))).rejects.toThrow(/permission denied/);
  });
});
