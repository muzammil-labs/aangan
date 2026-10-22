import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { ids, seed } from "./fixtures";
import { as, createTestDb } from "./harness";

// 0029: complaint and payment notifications get a message key from their English title, so the app can word them in
// the reader's language. Titles are exactly what the functions in 0003, 0005, 0008/0017 and 0019 write.

let db: PGlite;
beforeAll(async () => {
  db = await createTestDb();
  await seed(db);
});

async function msgFor(kind: string, title: string, body: string | null = null) {
  const r = await db.query<{ msg: unknown }>(
    "insert into public.inbox_items (society_id, profile_id, kind, title, body, link) values ($1, $2, $3, $4, $5, '/x') returning msg",
    [ids.societyA, ids.resA, kind, title, body]);
  return r.rows[0]!.msg;
}

describe("deriving message keys", () => {
  it("recognises each complaint update", async () => {
    expect(await msgFor("ticket_update", "Complaint #12: assigned to Ramesh (plumber)")).toEqual({ key: "inboxMsg.ticket.assigned", vars: { number: "12", staff: "Ramesh (plumber)" } });
    expect(await msgFor("ticket_update", "Complaint #12: work started", "Bringing a new tap")).toEqual({ key: "inboxMsg.ticket.started", vars: { number: "12" } });
    expect(await msgFor("ticket_update", "Complaint #12: Ramesh is on the way", "Arriving by 04:30 PM.")).toEqual({ key: "inboxMsg.ticket.onTheWay", vars: { number: "12", staff: "Ramesh", time: "04:30 PM" } });
    expect(await msgFor("ticket_update", "Complaint #12: marked fixed. Please confirm", null)).toEqual({ key: "inboxMsg.ticket.fixed", vars: { number: "12" } });
    expect(await msgFor("ticket_update", "Complaint #12: marked fixed. Please confirm", "Ramesh says it's done.")).toEqual({ key: "inboxMsg.ticket.fixedByStaff", vars: { number: "12", staff: "Ramesh" } });
    expect(await msgFor("ticket_comment", "New reply on complaint #12", "We will come at 5")).toEqual({ key: "inboxMsg.ticket.reply", vars: { number: "12" } });
  });

  it("recognises payment outcomes, telling a confirmed UPI payment from one recorded at the office", async () => {
    expect(await msgFor("payment_confirmed", "Payment received · receipt R-2026-0042", "Thank you. Your payment has been confirmed.")).toEqual({ key: "inboxMsg.payment.confirmed", vars: { receipt: "R-2026-0042" } });
    expect(await msgFor("payment_confirmed", "Payment received · receipt R-2026-0043", "Your cash payment has been recorded. Thank you.")).toEqual({ key: "inboxMsg.payment.recorded", vars: { receipt: "R-2026-0043" } });
    expect(await msgFor("payment_rejected", "Payment not found: UTR 432112345678", "No such credit on 19 Oct")).toEqual({ key: "inboxMsg.payment.rejected", vars: { utr: "432112345678" } });
  });

  it("leaves anything it doesn't recognise, and a msg already set, alone", async () => {
    expect(await msgFor("ticket_update", "Complaint #12 was escalated")).toBeNull();
    expect(await msgFor("notice", "Water off tomorrow")).toBeNull();
    const r = await db.query<{ msg: unknown }>(
      "insert into public.inbox_items (society_id, profile_id, kind, title, link, msg) values ($1, $2, 'ticket_update', 'Complaint #1: work started', '/x', $3) returning msg",
      [ids.societyA, ids.resA, { key: "inboxMsg.custom.thing" }]);
    expect(r.rows[0]!.msg).toEqual({ key: "inboxMsg.custom.thing" });
  });

  it("matches the title a real status change writes", async () => {
    const t = await db.query<{ id: string }>("insert into public.tickets (society_id, raised_by, area, category_key, title, description) values ($1, $2, 'common', 'lift', 'Lift stuck', 'Stuck at floor 3') returning id", [ids.societyA, ids.resA]);
    await as(db, ids.presA, () => db.query("select public.update_ticket($1, 'in_progress', null, null)", [t.rows[0]!.id]));
    const r = await db.query<{ msg: { key: string } }>("select msg from public.inbox_items where profile_id = $1 and kind = 'ticket_update' order by created_at desc limit 1", [ids.resA]);
    expect(r.rows[0]!.msg.key).toBe("inboxMsg.ticket.started");
  });
});
