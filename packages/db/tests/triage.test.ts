import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { ids, seed } from "./fixtures";
import { as, count, createTestDb } from "./harness";

// Complaint triage suggestions (0020): stored for the committee, applied only when a member accepts or edits them.

let db: PGlite;
let staffA: string;
let staffB: string;
let ticket: string;

const rows = <T = Record<string, unknown>>(user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query<T>(sql, params)).rows);

const save = async (user: string, staff: string | null = staffA, severity = "high") =>
  (await rows<{ id: string }>(user, "select public.save_triage($1, $2, true, $3, 'Thanks, we have asked Ramesh to look.', 'Leak', 'ai') as id",
    [ticket, severity, staff]))[0].id;

beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
  staffA = (await db.query<{ id: string }>("insert into public.staff (society_id, name, staff_type) values ($1, 'Ramesh', 'plumber') returning id", [ids.societyA])).rows[0].id;
  staffB = (await db.query<{ id: string }>("insert into public.staff (society_id, name, staff_type) values ($1, 'Other', 'plumber') returning id", [ids.societyB])).rows[0].id;
  [{ id: ticket }] = await rows<{ id: string }>(ids.resA,
    `insert into public.tickets (society_id, unit_id, raised_by, area, category_key, title)
     values ($1, $2, $3, 'unit', 'plumbing', 'Tap leaking in kitchen') returning id`, [ids.societyA, ids.unitA101, ids.resA]);
});

describe("triage suggestions", () => {
  it("only complaint managers save and see them; residents never do", async () => {
    await expect(save(ids.resA)).rejects.toThrow(/not_allowed/);
    await expect(save(ids.presB)).rejects.toThrow(/not_allowed/);
    await save(ids.presA);
    expect(await as(db, ids.presA, () => count(db, "select 1 from public.ticket_ai_suggestions"))).toBe(1);
    expect(await as(db, ids.resA, () => count(db, "select 1 from public.ticket_ai_suggestions"))).toBe(0);
  });

  it("drops a suggested staff member from another society", async () => {
    const id = await save(ids.presA, staffB);
    const { rows: [s] } = await db.query<{ suggested_staff_id: string | null }>("select suggested_staff_id from public.ticket_ai_suggestions where id = $1", [id]);
    expect(s.suggested_staff_id).toBeNull();
  });

  it("changes nothing until decided; accepting sets the priority; a decision is final", async () => {
    const id = await save(ids.presA, staffA, "urgent");
    expect((await db.query<{ priority: string }>("select priority from public.tickets where id = $1", [ticket])).rows[0].priority).toBe("high");
    await rows(ids.presA, "select public.decide_triage($1, 'accepted')", [id]);
    expect((await db.query<{ priority: string }>("select priority from public.tickets where id = $1", [ticket])).rows[0].priority).toBe("urgent");
    await expect(rows(ids.presA, "select public.decide_triage($1, 'dismissed')", [id])).rejects.toThrow(/already_decided/);
  });

  it("an edited suggestion uses the committee's severity; a dismissed one leaves the complaint alone", async () => {
    const edited = await save(ids.presA, staffA, "urgent");
    await rows(ids.presA, "select public.decide_triage($1, 'edited', 'normal')", [edited]);
    expect((await db.query<{ priority: string }>("select priority from public.tickets where id = $1", [ticket])).rows[0].priority).toBe("normal");
    const dismissed = await save(ids.presA, staffA, "low");
    await rows(ids.presA, "select public.decide_triage($1, 'dismissed')", [dismissed]);
    expect((await db.query<{ priority: string }>("select priority from public.tickets where id = $1", [ticket])).rows[0].priority).toBe("normal");
    await expect(rows(ids.resA, "select public.decide_triage($1, 'accepted')", [dismissed])).rejects.toThrow(/not_allowed/);
  });

  it("has its own daily AI allowance", async () => {
    for (let i = 0; i < 40; i++) await rows(ids.presA, "select public.take_ai_quota($1, 'complaint_triage')", [ids.societyA]);
    const [{ ok }] = await rows<{ ok: boolean }>(ids.presA, "select public.take_ai_quota($1, 'complaint_triage') as ok", [ids.societyA]);
    expect(ok).toBe(false);
  });
});
