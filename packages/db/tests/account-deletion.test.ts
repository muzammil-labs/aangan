import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { ids, seed } from "./fixtures";
import { as, count, createTestDb } from "./harness";

// A resident deleting their own account: personal data goes, the society's records stay.

let db: PGlite;
beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
});
const del = (user: string | null) => as(db, user, () => db.query("select public.delete_my_account()"));

describe("delete_my_account", () => {
  it("removes the person's personal data and access, but keeps their complaint on record", async () => {
    await as(db, ids.resA, () => db.query(
      "insert into public.tickets (society_id, unit_id, raised_by, area, category_key, title) values ($1, $2, $3, 'unit', 'plumbing', 'Tap leaking')",
      [ids.societyA, ids.unitA101, ids.resA]));
    await db.query("insert into public.consents (profile_id, society_id, purpose, notice_version) values ($1, $2, 'privacy_notice', '2026-10')", [ids.resA, ids.societyA]);
    await db.query("insert into public.inbox_items (society_id, profile_id, kind, title) values ($1, $2, 'notice', 'Hello')", [ids.societyA, ids.resA]);

    await del(ids.resA);

    const p = (await db.query<{ full_name: string; email: string | null; deleted_at: string | null }>("select full_name, email, deleted_at from public.profiles where id = $1", [ids.resA])).rows[0]!;
    expect(p).toMatchObject({ full_name: "Former resident", email: null });
    expect(p.deleted_at).not.toBeNull();
    expect(await count(db, "select 1 from public.memberships where profile_id = $1 and status = 'active'", [ids.resA])).toBe(0);
    expect(await count(db, "select 1 from public.membership_roles r join public.memberships m on m.id = r.membership_id where m.profile_id = $1", [ids.resA])).toBe(0);
    expect(await count(db, "select 1 from public.consents where profile_id = $1 and withdrawn_at is null", [ids.resA])).toBe(0);
    expect(await count(db, "select 1 from public.inbox_items where profile_id = $1", [ids.resA])).toBe(0);
    expect(await count(db, "select 1 from public.tickets where raised_by = $1", [ids.resA])).toBe(1); // kept for the society
    // No longer a member: the society's data is out of reach.
    expect(await as(db, ids.resA, async () => (await db.query("select id from public.societies")).rows)).toEqual([]);
  });

  it("refuses while the person is president, secretary or treasurer", async () => {
    await expect(del(ids.presA)).rejects.toThrow(/committee_role/);
    await expect(del(ids.treasA)).rejects.toThrow(/committee_role/);
    expect(await count(db, "select 1 from public.memberships where profile_id = $1 and status = 'active'", [ids.presA])).toBeGreaterThan(0);
  });

  it("can't be run twice, or by someone who isn't signed in", async () => {
    await del(ids.resA);
    await expect(del(ids.resA)).rejects.toThrow(/not_allowed/);
    await expect(del(null)).rejects.toThrow(/permission denied|not_allowed/);
  });
});
