import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { ids, seed } from "./fixtures";
import { as, count, createTestDb } from "./harness";

// The inbox as an outbox (0021): which items get emailed, when, and only once; and dues reminders.

let db: PGlite;

/** Delivery runs with the service role. */
async function service<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  await db.exec("set role service_role");
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec("reset role");
  }
}
type Claimed = { id: string; profile_id: string; email: string; kind: string; title: string; society_name: string };
// 11:00 and 23:00 India time on 21 Oct 2026.
const DAY = "2026-10-21T05:30:00Z";
const NIGHT = "2026-10-21T17:30:00Z";
const claim = (now = DAY, society: string | null = null) =>
  service<Claimed>("select * from public.claim_email_batch(200, $1, $2)", [society, now]);
const notify = (profile: string, kind: string, title = "Hello", urgent = false) =>
  db.query("insert into public.inbox_items (society_id, profile_id, kind, title, link, urgent) values ($1, $2, $3, $4, '/inbox', $5)",
    [ids.societyA, profile, kind, title, urgent]);
const state = async (title: string) =>
  (await db.query<{ email_state: string }>("select email_state from public.inbox_items where title = $1", [title])).rows.map((r) => r.email_state);

beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
  await db.query("update public.profiles set email = 'ravi@example.com' where id = $1", [ids.resA]);
  await db.query("update public.profiles set email = 'asha@example.com' where id = $1", [ids.presA]);
});

describe("claiming email", () => {
  it("claims pending items once, with the person's email and society, and records the outcome", async () => {
    await notify(ids.resA, "ticket_update", "Complaint #1: on the way");
    const first = await claim();
    expect(first).toHaveLength(1);
    expect(first[0]).toMatchObject({ email: "ravi@example.com", kind: "ticket_update", society_name: "Lakeview Residency" });
    expect(await claim()).toHaveLength(0);
    await service("select public.finish_email_batch($1::uuid[], '{}')", [[first[0].id]]);
    expect(await state("Complaint #1: on the way")).toEqual(["sent"]);
  });

  it("skips people without an email, and kinds they switched off", async () => {
    await notify(ids.treasA, "payment_submitted", "No email here");
    await as(db, ids.resA, () => db.query("insert into public.notification_prefs (profile_id, email_notices) values ($1, false)", [ids.resA]));
    await notify(ids.resA, "notice", "Water off tomorrow");
    await notify(ids.resA, "dues_due_soon", "Dues due");
    const got = await claim();
    expect(got.map((g) => g.title)).toEqual(["Dues due"]);
    expect(await state("No email here")).toEqual(["skipped"]);
    expect(await state("Water off tomorrow")).toEqual(["skipped"]);
  });

  it("holds back everything but urgent items during quiet hours, then sends them in the morning", async () => {
    await notify(ids.resA, "notice", "Pinned: lift shut for repair", true);
    await notify(ids.resA, "poll", "New poll");
    expect((await claim(NIGHT)).map((g) => g.title)).toEqual(["Pinned: lift shut for repair"]);
    expect((await claim(DAY)).map((g) => g.title)).toEqual(["New poll"]);
  });

  it("never sends news older than two days (e.g. queued before email was set up)", async () => {
    await notify(ids.resA, "ticket_update", "Old news");
    await db.query("update public.inbox_items set created_at = timestamptz '2026-10-18T05:00:00Z' where title = 'Old news'");
    expect(await claim(DAY)).toHaveLength(0);
    expect(await state("Old news")).toEqual(["skipped"]);
  });

  it("can be limited to one society", async () => {
    await notify(ids.resA, "ticket_update", "A's update");
    expect(await claim(DAY, ids.societyB)).toHaveLength(0);
    expect(await claim(DAY, ids.societyA)).toHaveLength(1);
  });

  it("picks up items a crashed run left in 'sending' after 30 minutes", async () => {
    await notify(ids.resA, "ticket_update", "Stuck");
    await claim("2026-10-21T05:00:00Z");
    expect(await claim("2026-10-21T05:10:00Z")).toHaveLength(0);
    expect(await claim("2026-10-21T05:40:00Z")).toHaveLength(1);
  });

  it("isn't available to signed-in people, and history is never emailed", async () => {
    await expect(as(db, ids.presA, () => db.query("select * from public.claim_email_batch()"))).rejects.toThrow(/permission denied/);
    await expect(as(db, ids.presA, () => db.query("select public.finish_email_batch('{}', '{}')"))).rejects.toThrow(/permission denied/);
    expect(await count(db, "select 1 from public.inbox_items where email_state <> 'pending' and email_state <> 'skipped'")).toBe(0);
  });

  it("people manage only their own email choices", async () => {
    await as(db, ids.resA, () => db.query("insert into public.notification_prefs (profile_id, email_money) values ($1, false)", [ids.resA]));
    await expect(
      as(db, ids.resA, () => db.query("insert into public.notification_prefs (profile_id) values ($1)", [ids.presA])),
    ).rejects.toThrow(/row-level security/);
    expect(await as(db, ids.presA, () => count(db, "select 1 from public.notification_prefs"))).toBe(0);
  });
});

describe("notices", () => {
  const post = (title: string, important: boolean, pinned: boolean) =>
    as(db, ids.presA, () =>
      db.query("insert into public.notices (society_id, title, body, important, pinned, created_by) values ($1, $2, 'Details.', $3, $4, $5)",
        [ids.societyA, title, important, pinned, ids.presA]));
  const rowsFor = async (title: string) =>
    (await db.query<{ urgent: boolean; email_state: string }>("select urgent, email_state from public.inbox_items where title = $1", [title])).rows;

  it("are emailed only when the committee marks them important; pinned ones are urgent", async () => {
    await post("Lift shut today", true, true);
    await post("Diwali party", false, false);
    const lift = await rowsFor("Lift shut today");
    expect(lift.length).toBeGreaterThan(0);
    expect(lift.every((r) => r.urgent && r.email_state === "pending")).toBe(true);
    expect((await rowsFor("Diwali party")).every((r) => !r.urgent && r.email_state === "skipped")).toBe(true);
  });
});

describe("dues reminders", () => {
  beforeEach(async () => {
    await as(db, ids.treasA, () => db.query("insert into public.billing_rules (society_id, name, method, amount_paise) values ($1, 'Maintenance', 'flat', 275000)", [ids.societyA]));
    await as(db, ids.treasA, () => db.query("select public.run_invoices($1, date '2026-10-01')", [ids.societyA]));
  });
  const queue = async (day: string) => (await service<{ n: number }>("select app.queue_dues_reminders($1::date) as n", [day]))[0].n;

  it("reminds the flat 3 days before, 1 day after and 7 days after the due date, once each", async () => {
    const flats = (await db.query("select 1 from public.invoices where society_id = $1", [ids.societyA])).rows.length;
    expect(await queue("2026-10-07")).toBe(flats);
    expect(await queue("2026-10-07")).toBe(0);
    expect(await queue("2026-10-11")).toBe(flats);
    expect(await queue("2026-10-17")).toBe(flats);
    expect(await queue("2026-10-12")).toBe(0);
    const titles = (await db.query<{ title: string }>("select title from public.inbox_items where profile_id = $1 order by created_at", [ids.resA])).rows.map((r) => r.title);
    expect(titles).toEqual(["₹2,750 maintenance due on 10 Oct", "₹2,750 maintenance overdue since 10 Oct", "₹2,750 maintenance overdue since 10 Oct"]);
  });

  it("attaches the message key and plain values, and hands them to the email batch", async () => {
    await queue("2026-10-07");
    await queue("2026-10-11");
    const rows = (await db.query<{ msg: { key: string; vars: { amount_paise: number; date: string } } }>("select msg from public.inbox_items where profile_id = $1 order by created_at", [ids.resA])).rows;
    expect(rows[0]!.msg).toEqual({ key: "inboxMsg.dues.dueSoon", vars: { amount_paise: 275000, date: "2026-10-10" } });
    expect(rows[1]!.msg.key).toBe("inboxMsg.dues.overdue");
    const claimed = await service<{ msg: { key: string } | null }>("select msg from public.claim_email_batch(50, $1::uuid, timestamptz '2026-10-11 10:00+05:30')", [ids.societyA]);
    expect(claimed.some((c) => c.msg?.key === "inboxMsg.dues.dueSoon")).toBe(true);
  });

  it("refuses a malformed msg", async () => {
    const bad = (m: string) => db.query("insert into public.inbox_items (society_id, profile_id, kind, title, msg) values ($1, $2, 'x', 't', $3::jsonb)", [ids.societyA, ids.resA, m]);
    await expect(bad('"just a string"')).rejects.toThrow(/check/);
    await expect(bad('{"key": "no spaces allowed"}')).rejects.toThrow(/check/);
    await expect(bad('{"key": "a.b", "vars": 5}')).rejects.toThrow(/check/);
    await expect(bad('{"key": "a.b", "vars": {"n": 1}}')).resolves.toBeDefined();
  });

  it("doesn't remind for paid invoices", async () => {
    await db.query("update public.invoices set paid_paise = total_paise, status = 'paid' where society_id = $1", [ids.societyA]);
    expect(await queue("2026-10-07")).toBe(0);
  });

  it("can't be run by signed-in people", async () => {
    await expect(as(db, ids.presA, () => db.query("select app.queue_dues_reminders()"))).rejects.toThrow(/permission denied/);
  });
});
