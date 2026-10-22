import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { ids, seed } from "./fixtures";
import { as, count, createTestDb } from "./harness";

// 0022: the vendor and AMC register (committee keeps it, every member reads it) and the society's emergency contacts.

let db: PGlite;

beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
});

const rows = <T = Record<string, unknown>>(user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query<T>(sql, params)).rows);

async function addVendor(user: string = ids.treasA, society: string = ids.societyA) {
  const [v] = await rows<{ id: string }>(user,
    `insert into public.vendors (society_id, name, category, phone, gstin, amc_start, amc_end, contract_paise, created_by)
     values ($1, 'Otis Elevators', 'lift', '98765 43210', '36AAACO1234A1Z5', '2026-04-01', '2027-03-31', 9600000, $2)
     returning id`,
    [society, user]);
  return v!.id;
}

describe("vendors", () => {
  it("the treasurer adds one; every member of the society reads it, and it's audited", async () => {
    const id = await addVendor();
    expect(await rows(ids.resA, "select name, contract_paise from public.vendors where id = $1", [id])).toEqual([
      { name: "Otis Elevators", contract_paise: 9600000 },
    ]);
    expect(await count(db, "select 1 from public.audit_log where entity = 'vendors' and entity_id = $1", [id])).toBe(1);
  });

  it("the president can add one too; a resident can't, and nobody adds one to another society", async () => {
    await expect(addVendor(ids.presA)).resolves.toBeTruthy();
    await expect(addVendor(ids.resA)).rejects.toThrow(/row-level security/);
    await expect(addVendor(ids.treasA, ids.societyB)).rejects.toThrow(/row-level security/);
  });

  it("can't be recorded as added by someone else", async () => {
    await expect(
      rows(ids.treasA, "insert into public.vendors (society_id, name, category, created_by) values ($1, 'Ghost', 'other', $2)", [
        ids.societyA,
        ids.presA,
      ]),
    ).rejects.toThrow(/row-level security/);
  });

  it("another society can't see it, and a resident can't change it", async () => {
    const id = await addVendor();
    expect(await rows(ids.presB, "select id from public.vendors where id = $1", [id])).toEqual([]);
    await rows(ids.resA, "update public.vendors set active = false where id = $1", [id]);
    expect(await rows(ids.treasA, "select active from public.vendors where id = $1", [id])).toEqual([{ active: true }]);
  });

  it("is marked inactive rather than deleted", async () => {
    const id = await addVendor();
    await rows(ids.treasA, "update public.vendors set active = false where id = $1", [id]);
    await expect(rows(ids.treasA, "delete from public.vendors where id = $1", [id])).rejects.toThrow(/permission denied/);
    expect(await rows(ids.resA, "select active from public.vendors where id = $1", [id])).toEqual([{ active: false }]);
  });

  it("rejects a contract that ends before it starts, a value with no end date, and a malformed GSTIN or phone", async () => {
    const bad = (cols: string, vals: string) =>
      rows(ids.treasA, `insert into public.vendors (society_id, name, created_by, ${cols}) values ($1, 'Acme', $2, ${vals})`, [
        ids.societyA,
        ids.treasA,
      ]);
    await expect(bad("category, amc_start, amc_end", "'other', '2027-01-01', '2026-01-01'")).rejects.toThrow(/check constraint/);
    await expect(bad("category, contract_paise", "'other', 100000")).rejects.toThrow(/check constraint/);
    await expect(bad("category, gstin", "'other', '36aaaco1234a1z5'")).rejects.toThrow(/check constraint/);
    await expect(bad("category, phone", "'other', 'call me'")).rejects.toThrow(/check constraint/);
    await expect(bad("category", "'gifts'")).rejects.toThrow(/check constraint/);
  });

  it("links a contract document only from its own society", async () => {
    const docA = "a0000000-0000-4000-8000-00000000d0c1";
    const docB = "b0000000-0000-4000-8000-00000000d0c1";
    await db.query(
      `insert into public.documents (id, society_id, title, category, path, mime, bytes, uploaded_by) values
         ($1, $2, 'Lift AMC 2026', 'finance', 'a/lift.pdf', 'application/pdf', 1000, $3),
         ($4, $5, 'Their contract', 'finance', 'b/x.pdf', 'application/pdf', 1000, $6)`,
      [docA, ids.societyA, ids.presA, docB, ids.societyB, ids.presB],
    );
    const id = await addVendor();
    await rows(ids.treasA, "update public.vendors set document_id = $1 where id = $2", [docA, id]);
    expect(await rows(ids.resA, "select document_id from public.vendors where id = $1", [id])).toEqual([{ document_id: docA }]);
    await expect(rows(ids.treasA, "update public.vendors set document_id = $1 where id = $2", [docB, id])).rejects.toThrow(
      /document_other_society/,
    );
  });
});

describe("emergency contacts", () => {
  const add = (user: string, society: string = ids.societyA, phone = "040 2345 6789") =>
    rows<{ id: string }>(user,
      `insert into public.emergency_contacts (society_id, kind, name, phone, available_24x7)
       values ($1, 'security_desk', 'Main gate', $2, true) returning id`,
      [society, phone]);

  it("the committee adds them, every member reads them, and changes are audited", async () => {
    const [c] = await add(ids.presA);
    expect(await rows(ids.resA, "select name, phone from public.emergency_contacts")).toEqual([{ name: "Main gate", phone: "040 2345 6789" }]);
    await rows(ids.presA, "delete from public.emergency_contacts where id = $1", [c!.id]);
    expect(await count(db, "select 1 from public.audit_log where entity = 'emergency_contacts' and entity_id = $1", [c!.id])).toBe(2);
  });

  it("allows short service numbers such as 108, but not text", async () => {
    await expect(add(ids.presA, ids.societyA, "108")).resolves.toHaveLength(1);
    await expect(add(ids.presA, ids.societyA, "12")).rejects.toThrow(/check constraint/);
    await expect(add(ids.presA, ids.societyA, "ring the bell")).rejects.toThrow(/check constraint/);
  });

  it("residents can't add or change them, and other societies can't see them", async () => {
    await expect(add(ids.resA)).rejects.toThrow(/row-level security/);
    await expect(add(ids.presA, ids.societyB)).rejects.toThrow(/row-level security/);
    const [c] = await add(ids.presA);
    await rows(ids.resA, "update public.emergency_contacts set phone = '999' where id = $1", [c!.id]);
    expect(await rows(ids.presA, "select phone from public.emergency_contacts where id = $1", [c!.id])).toEqual([{ phone: "040 2345 6789" }]);
    expect(await rows(ids.presB, "select id from public.emergency_contacts")).toEqual([]);
  });
});
