import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { ids, seed } from "./fixtures";
import { as, count, createTestDb } from "./harness";

// Day 3: complaints (tickets), staff, inbox, notices.

let db: PGlite;
let staffA: string;

beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
  staffA = (await db.query<{ id: string }>(
    "insert into public.staff (society_id, name, staff_type) values ($1, 'Ramesh (plumber)', 'plumber') returning id", [ids.societyA])).rows[0].id;
});

const rows = <T = Record<string, unknown>>(user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query<T>(sql, params)).rows);

async function raise(user: string, unit: string | null, title = "Tap leaking in kitchen", category = "plumbing") {
  const [t] = await rows<{ id: string; number: number; status: string; priority: string; sla_due_at: string }>(user,
    `insert into public.tickets (society_id, unit_id, raised_by, area, category_key, title)
     values ($1, $2, $3, $4, $5, $6) returning id, number, status, priority, sla_due_at`,
    [ids.societyA, unit, user, unit ? "unit" : "common", category, title]);
  return t;
}

describe("raising complaints", () => {
  it("a resident raises one for their own flat; it gets a number, priority, deadline and a timeline entry", async () => {
    const t = await raise(ids.resA, ids.unitA101);
    expect(t).toMatchObject({ number: 1, status: "open", priority: "high" });
    expect(new Date(t.sla_due_at).getTime()).toBeGreaterThan(Date.now() + 23 * 3600_000);
    expect(await count(db, "select 1 from public.ticket_events where ticket_id = $1 and kind = 'created'", [t.id])).toBe(1);
    const second = await raise(ids.resA, null, "Lobby light broken", "electrical");
    expect(second.number).toBe(2);
  });

  it("numbers are per society", async () => {
    // Society B already has ticket #1 from the fixtures; A's first is also #1.
    expect((await raise(ids.resA, ids.unitA101)).number).toBe(1);
  });

  it("can't be raised for someone else's flat, another society, or by a pending member", async () => {
    await expect(raise(ids.resA, ids.unitA102)).rejects.toThrow(/row-level security/);
    await expect(raise(ids.pendingA, ids.unitA101)).rejects.toThrow(/row-level security/);
    await expect(
      rows(ids.resA, `insert into public.tickets (society_id, unit_id, raised_by, area, category_key, title)
                      values ($1, $2, $3, 'unit', 'plumbing', 'x leak')`, [ids.societyB, ids.unitB101, ids.resA]),
    ).rejects.toThrow(/row-level security/);
  });

  it("residents can't set status, assignee or rating themselves", async () => {
    const [t] = await rows<{ status: string; assigned_staff_id: string | null; rating: number | null }>(ids.resA,
      `insert into public.tickets (society_id, unit_id, raised_by, area, category_key, title, status, assigned_staff_id, rating)
       values ($1, $2, $3, 'unit', 'plumbing', 'Sneaky ticket', 'closed', $4, 5) returning status, assigned_staff_id, rating`,
      [ids.societyA, ids.unitA101, ids.resA, staffA]);
    expect(t).toEqual({ status: "open", assigned_staff_id: null, rating: null });
    const t2 = await raise(ids.resA, ids.unitA101);
    await expect(
      as(db, ids.resA, () => db.query("update public.tickets set status = 'closed' where id = $1", [t2.id])),
    ).rejects.toThrow(/permission denied/);
  });

  it("the committee gets an inbox item for every new complaint", async () => {
    const t = await raise(ids.resA, ids.unitA101);
    const inbox = await rows<{ title: string; link: string }>(ids.presA, "select title, link from public.inbox_items where kind = 'ticket_new'");
    expect(inbox).toEqual([{ title: "New complaint #1: Tap leaking in kitchen", link: `/complaints/${t.id}` }]);
    // the treasurer has no tickets.manage permission, so isn't notified
    expect(await rows(ids.treasA, "select 1 from public.inbox_items where kind = 'ticket_new'")).toHaveLength(0);
  });
});

describe("who sees which complaints", () => {
  it("flat complaints: the raiser, their household and managers; common-area complaints: every member", async () => {
    const flat = await raise(ids.resA, ids.unitA101);
    const common = await raise(ids.resA, null, "Gate light broken", "electrical");

    expect(await as(db, ids.presA, () => count(db, "select 1 from public.tickets"))).toBe(2);
    expect(await as(db, ids.treasA, () => count(db, "select 1 from public.tickets where id = $1", [flat.id]))).toBe(0);
    expect(await as(db, ids.treasA, () => count(db, "select 1 from public.tickets where id = $1", [common.id]))).toBe(1);
    expect(await as(db, ids.presB, () => count(db, "select 1 from public.tickets where society_id = $1", [ids.societyA]))).toBe(0);
    expect(await as(db, ids.pendingA, () => count(db, "select 1 from public.tickets where id = $1", [common.id]))).toBe(0);
  });
});

describe("handling complaints", () => {
  it("a manager assigns, starts and resolves; the raiser is told each time and the timeline records it", async () => {
    const t = await raise(ids.resA, ids.unitA101);
    await rows(ids.presA, "select public.update_ticket($1, 'assigned', $2, 'Ramesh will come at 5pm')", [t.id, staffA]);
    await rows(ids.presA, "select public.update_ticket($1, 'in_progress')", [t.id]);
    await rows(ids.presA, "select public.update_ticket($1, 'resolved', null, 'Washer replaced')", [t.id]);

    const [ticket] = await rows<{ status: string; assigned_staff_id: string; resolved_at: string | null }>(ids.resA,
      "select status, assigned_staff_id, resolved_at from public.tickets where id = $1", [t.id]);
    expect(ticket.status).toBe("resolved");
    expect(ticket.assigned_staff_id).toBe(staffA);
    expect(ticket.resolved_at).not.toBeNull();

    const inbox = await rows<{ title: string }>(ids.resA, "select title from public.inbox_items order by created_at");
    expect(inbox.map((i) => i.title)).toEqual([
      "Complaint #1: assigned to Ramesh (plumber)",
      "Complaint #1: work started",
      "Complaint #1: marked fixed. Please confirm",
    ]);
    const kinds = await rows<{ kind: string }>(ids.resA, "select kind from public.ticket_events where ticket_id = $1 order by created_at", [t.id]);
    expect(kinds.map((k) => k.kind)).toEqual(["created", "assigned", "status", "status"]);
  });

  it("residents and other societies can't update complaints; staff must belong to the society", async () => {
    const t = await raise(ids.resA, ids.unitA101);
    await expect(rows(ids.resA, "select public.update_ticket($1, 'resolved')", [t.id])).rejects.toThrow(/not_allowed/);
    await expect(rows(ids.presB, "select public.update_ticket($1, 'resolved')", [t.id])).rejects.toThrow(/not_allowed/);
    const [{ id: staffB }] = await db.query<{ id: string }>("select id from public.staff where society_id = $1", [ids.societyB]).then((r) => r.rows);
    await expect(rows(ids.presA, "select public.update_ticket($1, 'assigned', $2)", [t.id, staffB])).rejects.toThrow(/invalid_staff/);
    await expect(rows(ids.presA, "select public.update_ticket($1, 'assigned')", [t.id])).rejects.toThrow(/staff_required/);
  });

  it("the raiser confirms the fix with a rating, or reopens it (which tells the committee)", async () => {
    const t = await raise(ids.resA, ids.unitA101);
    await rows(ids.presA, "select public.update_ticket($1, 'resolved')", [t.id]);

    await rows(ids.resA, "select public.close_ticket($1, true, null, 'Still dripping')", [t.id]);
    expect((await rows<{ status: string }>(ids.resA, "select status from public.tickets where id = $1", [t.id]))[0].status).toBe("open");
    expect(await rows(ids.presA, "select 1 from public.inbox_items where kind = 'ticket_reopened'")).toHaveLength(1);

    await expect(rows(ids.resA, "select public.close_ticket($1, false)", [t.id])).rejects.toThrow(/rating_required/);
    await rows(ids.resA, "select public.close_ticket($1, false, 4::smallint)", [t.id]);
    const [closed] = await rows<{ status: string; rating: number }>(ids.resA, "select status, rating from public.tickets where id = $1", [t.id]);
    expect(closed).toEqual({ status: "closed", rating: 4 });
    await expect(rows(ids.presA, "select public.update_ticket($1, 'in_progress')", [t.id])).rejects.toThrow(/ticket_closed/);
  });

  it("only the raiser can close or rate", async () => {
    const t = await raise(ids.resA, ids.unitA101);
    await expect(rows(ids.presA, "select public.close_ticket($1, false, 5::smallint)", [t.id])).rejects.toThrow(/not_allowed/);
  });

  it("comments notify the other side; outsiders can't comment", async () => {
    const t = await raise(ids.resA, ids.unitA101);
    await rows(ids.resA, "select public.comment_ticket($1, 'Please come after 6pm')", [t.id]);
    expect(await rows(ids.presA, "select 1 from public.inbox_items where kind = 'ticket_comment'")).toHaveLength(1);
    await rows(ids.presA, "select public.comment_ticket($1, 'Okay, 6:30pm')", [t.id]);
    expect(await rows(ids.resA, "select 1 from public.inbox_items where kind = 'ticket_comment'")).toHaveLength(1);
    await expect(rows(ids.treasA, "select public.comment_ticket($1, 'hi')", [t.id])).rejects.toThrow(/not_allowed/);
    await expect(rows(ids.resA, "select public.comment_ticket($1, '   ')", [t.id])).rejects.toThrow(/empty_note/);
  });
});

describe("staff", () => {
  it("members see staff names; only managers add them", async () => {
    expect(await as(db, ids.resA, () => count(db, "select 1 from public.staff"))).toBe(1);
    await expect(rows(ids.resA, "insert into public.staff (society_id, name) values ($1, 'X')", [ids.societyA])).rejects.toThrow(/row-level security/);
    await rows(ids.presA, "insert into public.staff (society_id, name) values ($1, 'Suresh')", [ids.societyA]);
    expect(await as(db, ids.resA, () => count(db, "select 1 from public.staff"))).toBe(2);
  });
});

describe("inbox", () => {
  it("each person sees only their own items and can mark them read", async () => {
    await raise(ids.resA, ids.unitA101);
    expect(await as(db, ids.resA, () => count(db, "select 1 from public.inbox_items"))).toBe(0);
    expect(await as(db, ids.presA, () => count(db, "select 1 from public.inbox_items where read_at is null"))).toBe(1);
    const [{ mark_inbox_read: n }] = await rows<{ mark_inbox_read: number }>(ids.presA, "select public.mark_inbox_read()");
    expect(n).toBe(1);
    expect(await as(db, ids.presA, () => count(db, "select 1 from public.inbox_items where read_at is null"))).toBe(0);
  });

  it("users can't write inbox items directly", async () => {
    await expect(
      rows(ids.resA, "insert into public.inbox_items (profile_id, kind, title) values ($1, 'x', 'spoof')", [ids.presA]),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("notices", () => {
  it("managers post; every other active member gets it in their inbox; pending members don't", async () => {
    const [n] = await rows<{ id: string }>(ids.presA,
      "insert into public.notices (society_id, title, body, created_by) values ($1, 'AGM on Sunday', 'Clubhouse, 10am', $2) returning id",
      [ids.societyA, ids.presA]);
    expect(await as(db, ids.resA, () => count(db, "select 1 from public.inbox_items where kind = 'notice'"))).toBe(1);
    expect(await as(db, ids.treasA, () => count(db, "select 1 from public.inbox_items where kind = 'notice'"))).toBe(1);
    expect(await as(db, ids.presA, () => count(db, "select 1 from public.inbox_items where kind = 'notice'"))).toBe(0);
    expect(await as(db, ids.pendingA, () => count(db, "select 1 from public.inbox_items"))).toBe(0);
    expect(await as(db, ids.resA, () => count(db, "select 1 from public.notices where id = $1", [n.id]))).toBe(1);
    expect(await as(db, ids.resB, () => count(db, "select 1 from public.notices where id = $1", [n.id]))).toBe(0);
  });

  it("residents can't post or edit notices, or post as someone else", async () => {
    await expect(
      rows(ids.resA, "insert into public.notices (society_id, title, body, created_by) values ($1, 'Fake', 'x', $2)", [ids.societyA, ids.resA]),
    ).rejects.toThrow(/row-level security/);
    await expect(
      rows(ids.treasA, "insert into public.notices (society_id, title, body, created_by) values ($1, 'Fake', 'x', $2)", [ids.societyA, ids.presA]),
    ).rejects.toThrow(/row-level security/);
  });

  it("read receipts: members record their own; managers see who read", async () => {
    const [n] = await rows<{ id: string }>(ids.presA,
      "insert into public.notices (society_id, title, body, created_by) values ($1, 'Lift service', 'Tower A lift off 2-4pm', $2) returning id",
      [ids.societyA, ids.presA]);
    await rows(ids.resA, "insert into public.notice_reads (notice_id, profile_id, society_id) values ($1, $2, $3)", [n.id, ids.resA, ids.societyA]);
    await expect(
      rows(ids.resA, "insert into public.notice_reads (notice_id, profile_id, society_id) values ($1, $2, $3)", [n.id, ids.treasA, ids.societyA]),
    ).rejects.toThrow(/row-level security/);
    expect(await as(db, ids.presA, () => count(db, "select 1 from public.notice_reads where notice_id = $1", [n.id]))).toBe(1);
    expect(await as(db, ids.treasA, () => count(db, "select 1 from public.notice_reads where notice_id = $1", [n.id]))).toBe(0);
  });

  it("deleted notices disappear for residents", async () => {
    const [n] = await rows<{ id: string }>(ids.presA,
      "insert into public.notices (society_id, title, body, created_by) values ($1, 'Old notice', 'x', $2) returning id", [ids.societyA, ids.presA]);
    await rows(ids.presA, "update public.notices set deleted_at = now() where id = $1", [n.id]);
    expect(await as(db, ids.resA, () => count(db, "select 1 from public.notices where id = $1", [n.id]))).toBe(0);
  });
});
