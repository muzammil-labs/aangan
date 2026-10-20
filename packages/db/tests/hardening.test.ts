import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { ids, seed } from "./fixtures";
import { as, createTestDb } from "./harness";

// Regression tests for the fixes in migration 0011 (security review of 0006-0010).

let db: PGlite;
beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
});
const q = <T = Record<string, unknown>>(user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query<T>(sql, params)).rows);

describe("documents can't be pointed at another society's file", () => {
  const insert = (path: string, society: string = ids.societyA) =>
    q<{ id: string }>(ids.presA, `insert into public.documents (society_id, title, category, path, mime, bytes, uploaded_by)
                  values ($1, 'Bylaws 2026', 'bylaws', $2, 'application/pdf', 1000, $3) returning id`, [society, path, ids.presA]);

  it("the path must start with the society's own id", async () => {
    await insert(`${ids.societyA}/a.pdf`);
    await expect(insert(`${ids.societyB}/secret.pdf`)).rejects.toThrow(/row-level security/);
    await expect(insert("elsewhere/a.pdf")).rejects.toThrow(/row-level security/);
  });

  it("an update can change the title, category and removal flag, and nothing else", async () => {
    const [d] = await insert(`${ids.societyA}/b.pdf`);
    await q(ids.presA, "update public.documents set title = 'Renamed bylaws', deleted_at = now() where id = $1", [d.id]);
    await expect(q(ids.presA, "update public.documents set path = $2 where id = $1", [d.id, `${ids.societyB}/x.pdf`])).rejects.toThrow(/permission denied/);
    await expect(q(ids.presA, "update public.documents set society_id = $2 where id = $1", [d.id, ids.societyB])).rejects.toThrow(/permission denied/);
    await expect(q(ids.presA, "update public.documents set uploaded_by = $2 where id = $1", [d.id, ids.resA])).rejects.toThrow(/permission denied/);
  });
});

describe("amenities can't be moved or re-attributed", () => {
  it("only descriptive columns are editable", async () => {
    const [a] = await q<{ id: string }>(ids.presA, "insert into public.amenities (society_id, name, created_by) values ($1, 'Hall', $2) returning id", [ids.societyA, ids.presA]);
    await q(ids.presA, "update public.amenities set name = 'Party hall', active = false where id = $1", [a.id]);
    await expect(q(ids.presA, "update public.amenities set society_id = $2 where id = $1", [a.id, ids.societyB])).rejects.toThrow(/permission denied/);
    await expect(q(ids.presA, "update public.amenities set created_by = $2 where id = $1", [a.id, ids.resA])).rejects.toThrow(/permission denied/);
  });
});

describe("cancel_booking needs an active membership", () => {
  it("a resident who has left can't cancel their old bookings", async () => {
    const [a] = await q<{ id: string }>(ids.presA, "insert into public.amenities (society_id, name, created_by) values ($1, 'Hall', $2) returning id", [ids.societyA, ids.presA]);
    const [{ book_amenity: id }] = await q<{ book_amenity: string }>(ids.resA,
      "select public.book_amenity($1, $2, ((current_date + 3) + time '10:00') at time zone 'Asia/Kolkata')", [a.id, ids.unitA101]);
    await db.query("update public.memberships set status = 'left' where profile_id = $1 and society_id = $2", [ids.resA, ids.societyA]);
    await expect(q(ids.resA, "select public.cancel_booking($1)", [id])).rejects.toThrow(/not_allowed/);
  });
});

describe("dates are checked by the database", () => {
  it("expenses and offline payments can't be dated far in the future or the distant past", async () => {
    const expense = (date: string) => q(ids.treasA,
      `insert into public.expenses (society_id, spent_on, category, description, amount_paise, recorded_by) values ($1, ${date}, 'repairs', 'Pump repair', 100, $2)`, [ids.societyA, ids.treasA]);
    await expense("current_date");
    await expect(expense("current_date + 30")).rejects.toThrow(/check constraint/);
    await expect(expense("date '1990-01-01'")).rejects.toThrow(/check constraint/);
    await expect(
      q(ids.treasA, `insert into public.offline_payments (society_id, unit_id, method, amount_paise, received_on, recorded_by)
                     values ($1, $2, 'cash', 100, current_date + 30, $3)`, [ids.societyA, ids.unitA101, ids.treasA]),
    ).rejects.toThrow(/check constraint/);
  });
});
