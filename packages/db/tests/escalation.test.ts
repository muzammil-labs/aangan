import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { ids, seed } from "./fixtures";
import { as, count, createTestDb } from "./harness";

// Complaint escalation: an open complaint past its fix-by time alerts the committee and the resident, exactly once.

let db: PGlite;
beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
});

async function raise(title = "Lobby light broken", category = "electrical") {
  return as(db, ids.resA, async () => (await db.query<{ id: string }>(
    `insert into public.tickets (society_id, unit_id, raised_by, area, category_key, title)
     values ($1, null, $2, 'common', $3, $4) returning id`, [ids.societyA, ids.resA, category, title])).rows[0].id);
}
const escalate = async () => (await db.query<{ n: number }>("select app.escalate_overdue_tickets() as n")).rows[0].n;
const overdue = (id: string) => db.query("update public.tickets set sla_due_at = now() - interval '1 hour' where id = $1", [id]);

describe("escalating overdue complaints", () => {
  it("alerts the committee and the resident, records it on the timeline, and does it only once", async () => {
    const id = await raise();
    await overdue(id);
    expect(await escalate()).toBe(1);
    expect(await count(db, "select 1 from public.ticket_events where ticket_id = $1 and kind = 'escalated'", [id])).toBe(1);
    expect(await count(db, "select 1 from public.inbox_items where profile_id = $1 and kind = 'ticket_overdue'", [ids.presA])).toBe(1);
    expect(await count(db, "select 1 from public.inbox_items where profile_id = $1 and kind = 'ticket_escalated'", [ids.resA])).toBe(1);
    expect(await escalate()).toBe(0);
    expect(await count(db, "select 1 from public.ticket_events where ticket_id = $1 and kind = 'escalated'", [id])).toBe(1);
  });

  it("leaves complaints that are not yet due, or already fixed, alone", async () => {
    await raise("Not due yet");
    const fixed = await raise("Already fixed");
    await db.query("update public.tickets set status = 'resolved', sla_due_at = now() - interval '1 hour' where id = $1", [fixed]);
    expect(await escalate()).toBe(0);
  });

  it("only escalates within the complaint's own society", async () => {
    const id = await raise();
    await overdue(id);
    await escalate();
    expect(await count(db, "select 1 from public.inbox_items where profile_id = $1 and kind = 'ticket_overdue'", [ids.presB])).toBe(0);
  });

  it("can't be triggered by a signed-in user", async () => {
    await expect(as(db, ids.presA, () => db.query("select app.escalate_overdue_tickets()"))).rejects.toThrow(/permission denied/);
  });
});
