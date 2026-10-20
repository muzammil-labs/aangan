import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { ids, seed } from "./fixtures";
import { as, count, createTestDb } from "./harness";

// "Me too": residents add their flat to an open common-area complaint instead of filing a duplicate.

let db: PGlite;
let common: string;
let mine: string;
beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
  const raise = (area: string, unit: string | null, title: string) =>
    as(db, ids.resA, async () => (await db.query<{ id: string }>(
      `insert into public.tickets (society_id, unit_id, raised_by, area, category_key, title) values ($1, $2, $3, $4, 'lift', $5) returning id`,
      [ids.societyA, unit, ids.resA, area, title])).rows[0].id);
  common = await raise("common", null, "Lift stuck on 3rd floor");
  mine = await raise("unit", ids.unitA101, "Tap leaking in my kitchen");
});
const support = (user: string, ticket: string) => as(db, user, async () => (await db.query<{ n: number }>("select public.support_ticket($1) as n", [ticket])).rows[0].n);

describe("support_ticket", () => {
  it("adds another flat, returns the count and tells the person who raised it", async () => {
    expect(await support(ids.presA, common)).toBe(1);
    expect(await count(db, "select 1 from public.inbox_items where profile_id = $1 and kind = 'ticket_supported'", [ids.resA])).toBe(1);
    expect(await as(db, ids.resA, async () => (await db.query("select ticket_id from public.ticket_supporters")).rows)).toHaveLength(1);
  });

  it("refuses your own complaint, a second 'me too', a flat's private complaint and a closed one", async () => {
    await expect(support(ids.resA, common)).rejects.toThrow(/own_ticket/);
    await support(ids.presA, common);
    await expect(support(ids.presA, common)).rejects.toThrow(/already_supported/);
    await expect(support(ids.presA, mine)).rejects.toThrow(/not_common/);
    await db.query("update public.tickets set status = 'closed', closed_at = now() where id = $1", [common]);
    await expect(support(ids.treasA, common)).rejects.toThrow(/not_open/);
  });

  it("is only for active members of the same society", async () => {
    await expect(support(ids.resB, common)).rejects.toThrow(/not_allowed/);
    await expect(support(ids.pendingA, common)).rejects.toThrow(/not_allowed/);
    await support(ids.presA, common);
    expect(await as(db, ids.resB, async () => (await db.query("select ticket_id from public.ticket_supporters")).rows)).toEqual([]);
  });

  it("can't be written to directly", async () => {
    await expect(as(db, ids.presA, () => db.query(
      "insert into public.ticket_supporters (ticket_id, profile_id, society_id) values ($1, $2, $3)", [common, ids.presA, ids.societyA]))).rejects.toThrow(/permission denied/);
  });

  it("supporters are told when the committee acts on the complaint, but not about their own actions", async () => {
    await support(ids.treasA, common);
    await as(db, ids.presA, () => db.query("select public.update_ticket($1, 'in_progress', null, 'Technician on the way')", [common]));
    const got = await db.query<{ title: string; body: string }>("select title, body from public.inbox_items where profile_id = $1 and kind = 'ticket_supported_update'", [ids.treasA]);
    expect(got.rows).toHaveLength(1);
    expect(got.rows[0]!.title).toMatch(/you joined: work started/);
    expect(got.rows[0]!.body).toBe("Technician on the way");
    // The president acted, so the president (not a supporter anyway) gets nothing from the trigger.
    expect(await count(db, "select 1 from public.inbox_items where profile_id = $1 and kind = 'ticket_supported_update'", [ids.presA])).toBe(0);
  });
});
