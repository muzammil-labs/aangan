import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { ids, seed } from "./fixtures";
import { as, count, createTestDb } from "./harness";

// Amenity booking: no double-booking, hours and slot boundaries, per-flat limit, cancellation rules.

let db: PGlite;
let hall: string;

beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
  hall = (await db.query<{ id: string }>(
    `insert into public.amenities (society_id, name, open_time, close_time, slot_minutes, created_by)
     values ($1, 'Clubhouse', '06:00', '22:00', 60, $2) returning id`, [ids.societyA, ids.presA])).rows[0].id;
});

const q = <T = Record<string, unknown>>(user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query<T>(sql, params)).rows);

/** A start time `days` from now at hh:mm India time. */
const at = (days: number, hhmm: string) => `((current_date + ${days + 1}) + time '${hhmm}') at time zone 'Asia/Kolkata'`;
const book = async (user: string, unit: string, when: string, amenity = hall) =>
  (await q<{ book_amenity: string }>(user, `select public.book_amenity($1, $2, ${when})`, [amenity, unit]))[0].book_amenity;

describe("booking", () => {
  it("a resident books a slot for their own flat; everyone in the society can see it", async () => {
    const id = await book(ids.resA, ids.unitA101, at(2, "10:00"));
    expect((await q<{ id: string }>(ids.presA, "select id from public.bookings")).map((r) => r.id)).toEqual([id]);
    expect(await q(ids.resB, "select id from public.bookings")).toEqual([]);
  });

  it("two flats can't take the same slot, but adjacent slots are fine", async () => {
    await book(ids.resA, ids.unitA101, at(2, "10:00"));
    await expect(book(ids.presA, ids.unitA102, at(2, "10:00"))).rejects.toThrow(/slot_taken/);
    await book(ids.presA, ids.unitA102, at(2, "11:00"));
    await book(ids.presA, ids.unitA102, at(2, "09:00"));
  });

  it("must fit opening hours, slot boundaries and the booking window", async () => {
    await expect(book(ids.resA, ids.unitA101, at(2, "05:00"))).rejects.toThrow(/outside_hours/);
    await expect(book(ids.resA, ids.unitA101, at(2, "22:00"))).rejects.toThrow(/outside_hours/);
    await expect(book(ids.resA, ids.unitA101, at(2, "10:30"))).rejects.toThrow(/outside_hours/);
    await expect(book(ids.resA, ids.unitA101, at(-5, "10:00"))).rejects.toThrow(/in_the_past/);
    await expect(book(ids.resA, ids.unitA101, at(40, "10:00"))).rejects.toThrow(/too_far_ahead/);
    await book(ids.resA, ids.unitA101, at(2, "21:00")); // last slot of the day ends exactly at closing
  });

  it("only for your own flat, as an active member, in your own society", async () => {
    await expect(book(ids.resA, ids.unitA102, at(2, "10:00"))).rejects.toThrow(/not_allowed/);
    await expect(book(ids.pendingA, ids.unitA101, at(2, "10:00"))).rejects.toThrow(/not_allowed/);
    await expect(book(ids.resB, ids.unitB101, at(2, "10:00"))).rejects.toThrow(/not_allowed/);
    await expect(book(ids.outsider, ids.unitA101, at(2, "10:00"))).rejects.toThrow(/not_allowed/);
  });

  it("a flat can hold at most three upcoming bookings per amenity", async () => {
    for (const h of ["08:00", "09:00", "10:00"]) await book(ids.resA, ids.unitA101, at(2, h));
    await expect(book(ids.resA, ids.unitA101, at(2, "11:00"))).rejects.toThrow(/limit_reached/);
  });

  it("an inactive amenity can't be booked, and residents can't write bookings directly", async () => {
    await db.query("update public.amenities set active = false where id = $1", [hall]);
    await expect(book(ids.resA, ids.unitA101, at(2, "10:00"))).rejects.toThrow(/not_allowed/);
    await expect(
      q(ids.resA, `insert into public.bookings (society_id, amenity_id, unit_id, booked_by, starts_at, ends_at)
                   values ($1, $2, $3, $4, now() + interval '1 day', now() + interval '1 day 1 hour')`, [ids.societyA, hall, ids.unitA101, ids.resA]),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("cancelling", () => {
  it("the booker cancels and the slot frees up", async () => {
    const id = await book(ids.resA, ids.unitA101, at(2, "10:00"));
    await q(ids.resA, "select public.cancel_booking($1)", [id]);
    await book(ids.presA, ids.unitA102, at(2, "10:00"));
    await expect(q(ids.resA, "select public.cancel_booking($1)", [id])).rejects.toThrow(/already_cancelled/);
  });

  it("another resident can't cancel it; the committee can, and the booker is told", async () => {
    const id = await book(ids.resA, ids.unitA101, at(2, "10:00"));
    await expect(q(ids.resB, "select public.cancel_booking($1)", [id])).rejects.toThrow(/not_allowed/);
    await q(ids.presA, "select public.cancel_booking($1)", [id]);
    expect(await count(db, "select 1 from public.inbox_items where profile_id = $1 and kind = 'booking_cancelled'", [ids.resA])).toBe(1);
  });

  it("a booking that has already started can't be cancelled", async () => {
    const id = await book(ids.resA, ids.unitA101, at(2, "10:00"));
    await db.query("update public.bookings set starts_at = now() - interval '10 minutes', ends_at = now() + interval '50 minutes' where id = $1", [id]);
    await expect(q(ids.resA, "select public.cancel_booking($1)", [id])).rejects.toThrow(/already_started/);
  });
});

describe("amenities", () => {
  it("only the committee sets them up; residents see their own society's list", async () => {
    await expect(
      q(ids.resA, "insert into public.amenities (society_id, name, created_by) values ($1, 'Pool', $2)", [ids.societyA, ids.resA]),
    ).rejects.toThrow(/row-level security/);
    await q(ids.presA, "insert into public.amenities (society_id, name, created_by) values ($1, 'Badminton court', $2)", [ids.societyA, ids.presA]);
    expect(await q(ids.resA, "select name from public.amenities order by name")).toEqual([{ name: "Badminton court" }, { name: "Clubhouse" }]);
    expect(await q(ids.resB, "select name from public.amenities")).toEqual([]);
  });

  it("closing time must be after opening time", async () => {
    await expect(
      q(ids.presA, "insert into public.amenities (society_id, name, open_time, close_time, created_by) values ($1, 'Bad hours', '20:00', '08:00', $2)", [ids.societyA, ids.presA]),
    ).rejects.toThrow(/check constraint/);
  });
});
