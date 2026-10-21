import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { ids, seed } from "./fixtures";
import { as, count, createTestDb } from "./harness";

// Day 2: invites, joining, approvals, flat import with opening balances, role grants.
// Each test gets a fresh database so they can't affect one another.

let db: PGlite;
let codeA: string;

beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
  codeA = (await db.query<{ invite_code: string }>("select invite_code from public.societies where id = $1", [ids.societyA])).rows[0].invite_code;
});

const rpc = <T = unknown>(user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query<T>(sql, params)).rows);

describe("invites", () => {
  it("each society has its own 12-character code", async () => {
    const { rows } = await db.query<{ invite_code: string }>("select invite_code from public.societies");
    expect(rows.every((r) => /^[0-9a-f]{12}$/.test(r.invite_code))).toBe(true);
    expect(new Set(rows.map((r) => r.invite_code)).size).toBe(rows.length);
  });

  it("anyone signed in can look up a society and its flats by code; a wrong code finds nothing", async () => {
    expect(await rpc(ids.outsider, "select * from public.society_for_invite($1)", [codeA])).toEqual([
      { society_id: ids.societyA, society_name: "Lakeview Residency" },
    ]);
    expect(await rpc(ids.outsider, "select * from public.units_for_invite($1)", [codeA])).toHaveLength(2);
    expect(await rpc(ids.outsider, "select * from public.society_for_invite('000000000000')")).toEqual([]);
  });

  it("anonymous visitors can't call the join functions", async () => {
    await expect(rpc(null, "select * from public.society_for_invite($1)", [codeA])).rejects.toThrow(/permission denied/);
  });

  it("only society managers can regenerate the code, and the old one stops working", async () => {
    await expect(rpc(ids.resA, "select public.regenerate_invite($1)", [ids.societyA])).rejects.toThrow(/not_allowed/);
    const [{ regenerate_invite: fresh }] = await rpc<{ regenerate_invite: string }>(ids.presA, "select public.regenerate_invite($1)", [ids.societyA]);
    expect(fresh).not.toBe(codeA);
    expect(await rpc(ids.outsider, "select * from public.society_for_invite($1)", [codeA])).toEqual([]);
  });
});

describe("joining", () => {
  it("a request without a matching contact waits for approval", async () => {
    const [{ request_join: status }] = await rpc<{ request_join: string }>(
      ids.outsider, "select public.request_join($1, $2, 'tenant')", [codeA, ids.unitA102]);
    expect(status).toBe("pending");
    expect(await as(db, ids.outsider, () => count(db, "select 1 from public.units"))).toBe(0);
  });

  it("a request whose email matches the imported flat contact is approved automatically, as a resident", async () => {
    await db.query("insert into public.unit_contacts (society_id, unit_id, email) values ($1, $2, $3)", [ids.societyA, ids.unitA102, `${ids.outsider}@test.local`]);
    const [{ request_join: status }] = await rpc<{ request_join: string }>(
      ids.outsider, "select public.request_join($1, $2, 'owner')", [codeA, ids.unitA102]);
    expect(status).toBe("active");
    expect(await as(db, ids.outsider, () => count(db, "select 1 from public.societies"))).toBe(1);
    const roles = await rpc<{ role: string }>(ids.outsider, "select role from public.membership_roles");
    expect(roles.map((r) => r.role)).toEqual(["resident"]);
  });

  it("asking twice returns the existing request instead of duplicating it", async () => {
    await rpc(ids.outsider, "select public.request_join($1, $2, 'tenant')", [codeA, ids.unitA102]);
    await rpc(ids.outsider, "select public.request_join($1, $2, 'tenant')", [codeA, ids.unitA102]);
    expect(await count(db, "select 1 from public.memberships where profile_id = $1", [ids.outsider])).toBe(1);
  });

  it("rejects flats from another society, bad codes, invalid relations and missing profiles", async () => {
    await expect(rpc(ids.outsider, "select public.request_join($1, $2, 'owner')", [codeA, ids.unitB101])).rejects.toThrow(/invalid_unit/);
    await expect(rpc(ids.outsider, "select public.request_join('nope', $1, 'owner')", [ids.unitA101])).rejects.toThrow(/invalid_invite/);
    await expect(rpc(ids.outsider, "select public.request_join($1, $2, 'staff')", [codeA, ids.unitA101])).rejects.toThrow(/invalid_relation/);

    const noProfile = "d1000000-0000-4000-8000-000000000001";
    await db.query("insert into auth.users (id, email) values ($1, 'new@test.local')", [noProfile]);
    await expect(rpc(noProfile, "select public.request_join($1, $2, 'owner')", [codeA, ids.unitA101])).rejects.toThrow(/profile_required/);
  });
});

describe("approvals", () => {
  const pendingMembership = async () =>
    (await db.query<{ id: string }>("select id from public.memberships where profile_id = $1", [ids.pendingA])).rows[0].id;

  it("residents can't decide requests; the president approves and the person becomes a resident", async () => {
    const id = await pendingMembership();
    await expect(rpc(ids.resA, "select public.decide_membership($1, true)", [id])).rejects.toThrow(/not_allowed/);
    const [{ decide_membership: status }] = await rpc<{ decide_membership: string }>(ids.presA, "select public.decide_membership($1, true)", [id]);
    expect(status).toBe("active");
    const { rows } = await db.query<{ approved_by: string }>("select approved_by from public.memberships where id = $1", [id]);
    expect(rows[0].approved_by).toBe(ids.presA);
    expect(await count(db, "select 1 from public.membership_roles where membership_id = $1 and role = 'resident'", [id])).toBe(1);
    await expect(rpc(ids.presA, "select public.decide_membership($1, false)", [id])).rejects.toThrow(/not_pending/);
  });

  it("rejecting keeps the person out", async () => {
    const id = await pendingMembership();
    await rpc(ids.presA, "select public.decide_membership($1, false)", [id]);
    expect(await as(db, ids.pendingA, () => count(db, "select 1 from public.societies"))).toBe(0);
  });

  it("another society's president can't decide this society's requests", async () => {
    await expect(rpc(ids.presB, "select public.decide_membership($1, true)", [await pendingMembership()])).rejects.toThrow(/not_allowed/);
  });
});

describe("flat import and opening balances", () => {
  const rows = [
    { block: "C", number: "301", floor: 3, area_sqft: 1400, bhk: 3, contact_name: "Kiran", contact_email: "Kiran@Example.com", opening_paise: 350000 },
    { block: "C", number: "302", area_sqft: 1200, opening_paise: -50000 },
    { block: "A", number: "101", area_sqft: 1250 },
  ];

  it("only society managers can import", async () => {
    await expect(rpc(ids.resA, "select public.import_units($1, $2)", [ids.societyA, JSON.stringify(rows)])).rejects.toThrow(/not_allowed/);
    await expect(rpc(ids.presB, "select public.import_units($1, $2)", [ids.societyA, JSON.stringify(rows)])).rejects.toThrow(/not_allowed/);
  });

  it("creates blocks and flats, updates existing flats, stores contacts and balances", async () => {
    const [{ import_units: result }] = await rpc<{ import_units: Record<string, number> }>(
      ids.presA, "select public.import_units($1, $2)", [ids.societyA, JSON.stringify(rows)]);
    expect(result).toEqual({ blocks_created: 1, units_created: 2, units_updated: 1, contacts: 1, balances: 2, balances_locked: 0 });
    const { rows: area } = await db.query<{ area_sqft: number }>("select area_sqft from public.units where id = $1", [ids.unitA101]);
    expect(area[0].area_sqft).toBe(1250);
    const { rows: contact } = await db.query<{ email: string }>("select email from public.unit_contacts where name = 'Kiran'");
    expect(contact[0].email).toBe("kiran@example.com");
  });

  it("the treasurer signs off balances, after which they can't change", async () => {
    await rpc(ids.presA, "select public.import_units($1, $2)", [ids.societyA, JSON.stringify(rows)]);
    await expect(rpc(ids.resA, "select public.sign_off_opening_balances($1)", [ids.societyA])).rejects.toThrow(/not_allowed/);
    const [{ sign_off_opening_balances: n }] = await rpc<{ sign_off_opening_balances: number }>(
      ids.treasA, "select public.sign_off_opening_balances($1)", [ids.societyA]);
    expect(n).toBe(2);

    const [{ import_units: again }] = await rpc<{ import_units: Record<string, number> }>(
      ids.presA, "select public.import_units($1, $2)", [ids.societyA, JSON.stringify(rows)]);
    expect(again.balances_locked).toBe(2);
    await expect(
      rpc(ids.treasA, "update public.opening_balances set amount_paise = 1 where society_id = $1", [ids.societyA]),
    ).rejects.toThrow(/locked/);
  });

  it("whoever imported the balances can't sign them off; nothing is locked when they try", async () => {
    await rpc(ids.presA, "select public.import_units($1, $2)", [ids.societyA, JSON.stringify(rows)]);
    await expect(rpc(ids.presA, "select public.sign_off_opening_balances($1)", [ids.societyA])).rejects.toThrow(/same_person/);
    expect(await count(db, "select 1 from public.opening_balances where society_id = $1 and signed_off_at is null", [ids.societyA])).toBe(2);
  });

  it("with two importers, neither can sign off; the database refuses a self-sign-off written directly", async () => {
    await rpc(ids.presA, "select public.import_units($1, $2)", [ids.societyA, JSON.stringify(rows)]);
    await db.query("update public.opening_balances set imported_by = $1 where amount_paise < 0", [ids.treasA]);
    await expect(rpc(ids.presA, "select public.sign_off_opening_balances($1)", [ids.societyA])).rejects.toThrow(/same_person/);
    await expect(rpc(ids.treasA, "select public.sign_off_opening_balances($1)", [ids.societyA])).rejects.toThrow(/same_person/);
    await expect(
      db.query("update public.opening_balances set signed_off_by = imported_by, signed_off_at = now() where society_id = $1", [ids.societyA]),
    ).rejects.toThrow(/opening_balances_second_person/);
  });

  it("residents see only their own flat's opening balance", async () => {
    await db.query("insert into public.opening_balances (society_id, unit_id, amount_paise) values ($1, $2, 100000), ($1, $3, 200000)", [ids.societyA, ids.unitA101, ids.unitA102]);
    const mine = await rpc<{ unit_id: string }>(ids.resA, "select unit_id from public.opening_balances");
    expect(mine.map((r) => r.unit_id)).toEqual([ids.unitA101]);
    expect(await as(db, ids.treasA, () => count(db, "select 1 from public.opening_balances"))).toBe(2);
  });

  it("rejects too many rows in one go", async () => {
    const huge = JSON.stringify(Array.from({ length: 5001 }, (_, i) => ({ block: "Z", number: String(i) })));
    await expect(rpc(ids.presA, "select public.import_units($1, $2)", [ids.societyA, huge])).rejects.toThrow(/invalid_rows/);
  });
});

describe("role grants (how the first president gets in)", () => {
  it("someone granted a role by email becomes an active member with that role after signing up", async () => {
    await db.query("insert into public.pending_role_grants (society_id, email, role) values ($1, $2, 'president')", [ids.societyB, `${ids.outsider}@test.local`]);
    const [{ claim_role_grants: n }] = await rpc<{ claim_role_grants: number }>(ids.outsider, "select public.claim_role_grants()");
    expect(n).toBe(1);
    expect(await as(db, ids.outsider, () => count(db, "select 1 from public.societies where id = $1", [ids.societyB]))).toBe(1);
    // ...and as president can now manage that society
    const ok = await as(db, ids.outsider, () =>
      db.query("insert into public.blocks (society_id, name) values ($1, 'New')", [ids.societyB]));
    expect(ok.affectedRows).toBe(1);
    // claiming again does nothing
    const [{ claim_role_grants: again }] = await rpc<{ claim_role_grants: number }>(ids.outsider, "select public.claim_role_grants()");
    expect(again).toBe(0);
  });

  it("grants for other emails aren't claimed", async () => {
    const [{ claim_role_grants: n }] = await rpc<{ claim_role_grants: number }>(ids.resA, "select public.claim_role_grants()");
    expect(n).toBe(0);
  });

  it("only role managers see a society's pending grants", async () => {
    expect(await as(db, ids.resB, () => count(db, "select 1 from public.pending_role_grants"))).toBe(0);
    expect(await as(db, ids.presB, () => count(db, "select 1 from public.pending_role_grants"))).toBe(1);
    expect(await as(db, ids.presA, () => count(db, "select 1 from public.pending_role_grants"))).toBe(0);
  });
});
