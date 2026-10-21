import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { ids, seed } from "./fixtures";
import { as, createTestDb } from "./harness";

// 0023: the Today screens. One call per screen returns what needs the person; the committee's queues
// appear only for the permission that acts on them.

let db: PGlite;

beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
});

type Queue<T = Record<string, unknown>> = { total: number; items: T[] } | null;
type ResidentToday = {
  polls: { id: string; question: string; flats_voted: number; flats_total: number }[];
  tickets: { id: string; title: string; staff_name: string | null; fixed_by_staff: boolean }[];
  open_tickets: number;
  month: { billed_paise: number; collected_paise: number; fixed: number; spent_paise: number };
  notice: { title: string; read: boolean } | null;
};
type CommitteeToday = {
  payments: Queue<{ flat: string; utr: string }>;
  expenses: Queue<{ description: string }>;
  overdue_tickets: Queue<{ title: string; flat: string | null }>;
  joins: Queue<{ name: string; flat: string | null }>;
  month: { billed_paise: number; collected_paise: number; overdue_flats: number | null; fixed: number; fixed_on_time: number; notice_read_percent: number | null };
  setup: { units: number; rules: number; invoices: number; residents: number; notices: number; baselines: number; upi_set: boolean };
};

const resident = (user: string, society: string = ids.societyA) =>
  as(db, user, async () => (await db.query<{ r: ResidentToday }>("select public.resident_today($1) as r", [society])).rows[0]!.r);
const committee = (user: string, society: string = ids.societyA) =>
  as(db, user, async () => (await db.query<{ r: CommitteeToday }>("select public.committee_today($1) as r", [society])).rows[0]!.r);

const tomorrow = () => new Date(Date.now() + 86_400_000).toISOString();
async function poll(closesAt = tomorrow(), society: string = ids.societyA, by: string = ids.presA) {
  const { rows } = await db.query<{ id: string }>(
    `insert into public.polls (society_id, question, options, closes_at, created_by)
     values ($1, 'Repaint the clubhouse?', array['Yes','No'], $2, $3) returning id`,
    [society, closesAt, by],
  );
  return rows[0]!.id;
}
async function ticket(opts: { by?: string; status?: string; sla?: string | null; title?: string } = {}) {
  const { rows } = await db.query<{ id: string }>(
    `insert into public.tickets (society_id, unit_id, raised_by, area, category_key, title)
     values ($1, $2, $3, 'unit', 'plumbing', $4) returning id`,
    [ids.societyA, ids.unitA101, opts.by ?? ids.resA, opts.title ?? "Kitchen sink leak"],
  );
  // The insert trigger sets the status and the target time; tests set the state they need afterwards.
  await db.query("update public.tickets set status = $2::public.ticket_status, sla_due_at = $3 where id = $1", [
    rows[0]!.id,
    opts.status ?? "open",
    opts.sla ?? null,
  ]);
  return rows[0]!.id;
}

describe("resident_today", () => {
  it("lists open polls the flat hasn't voted on, and drops one once the flat votes", async () => {
    const p = await poll();
    const before = await resident(ids.resA);
    expect(before.polls).toHaveLength(1);
    expect(before.polls[0]).toMatchObject({ id: p, question: "Repaint the clubhouse?", flats_voted: 0, flats_total: 2 });

    await as(db, ids.resA, () => db.query("select public.cast_vote($1, $2, 0)", [p, ids.unitA101]));
    expect((await resident(ids.resA)).polls).toEqual([]);
    // The other flat still has it, and now sees one flat of two voted.
    expect((await resident(ids.presA)).polls[0]).toMatchObject({ id: p, flats_voted: 1 });
  });

  it("leaves out polls that are closed, expired or another society's", async () => {
    await poll(new Date(Date.now() - 3_600_000).toISOString());
    const closed = await poll();
    await db.query("update public.polls set closed_at = now() where id = $1", [closed]);
    await poll(tomorrow(), ids.societyB, ids.presB);
    expect((await resident(ids.resA)).polls).toEqual([]);
  });

  it("shows only my own open complaints, with the staff member and whether staff fixed it", async () => {
    const mine = await ticket({ status: "resolved" });
    await ticket({ by: ids.presA, title: "Someone else's complaint" });
    await ticket({ status: "closed", title: "Old and closed" });
    const { rows: staff } = await db.query<{ id: string }>("insert into public.staff (society_id, name, staff_type) values ($1, 'Suresh', 'plumber') returning id", [ids.societyA]);
    await db.query("update public.tickets set assigned_staff_id = $1 where id = $2", [staff[0]!.id, mine]);
    await db.query(
      "insert into public.ticket_events (society_id, ticket_id, kind, data) values ($1, $2, 'status', '{\"status\":\"resolved\",\"via\":\"link\"}')",
      [ids.societyA, mine],
    );

    const today = await resident(ids.resA);
    expect(today.tickets.map((t) => t.title)).toEqual(["Kitchen sink leak"]);
    expect(today.tickets[0]).toMatchObject({ id: mine, staff_name: "Suresh", fixed_by_staff: true });
    expect(today.open_tickets).toBe(1);
  });

  it("reports the society's month from the invoices and approved spending, and the newest notice", async () => {
    const month = "date_trunc('month', now() at time zone 'Asia/Kolkata')::date";
    await db.query(
      `select app.issue_invoice($1, $2, 'maintenance', ${month}, ${month} + 9,
         '[{"description":"Maintenance","amount_paise":300000}]'::jsonb)`,
      [ids.societyA, ids.unitA101],
    );
    await db.query(`update public.invoices set paid_paise = 100000, status = 'partially_paid' where society_id = $1`, [ids.societyA]);
    await db.query(
      `insert into public.expenses (society_id, spent_on, category, description, amount_paise, recorded_by, status, decided_by, decided_at)
       values ($1, current_date, 'repairs', 'Pump repair', 250000, $2, 'approved', $3, now())`,
      [ids.societyA, ids.treasA, ids.presA],
    );
    await db.query("insert into public.notices (society_id, title, body, created_by) values ($1, 'Water cut Sunday', 'Tank cleaning', $2)", [ids.societyA, ids.presA]);

    const today = await resident(ids.resA);
    expect(today.month).toMatchObject({ billed_paise: 300000, collected_paise: 100000, spent_paise: 250000 });
    expect(today.notice).toMatchObject({ title: "Water cut Sunday", read: false });
  });

  it("refuses people who aren't in the society, and signed-out callers", async () => {
    await expect(resident(ids.outsider)).rejects.toThrow(/not_allowed/);
    await expect(resident(ids.resB)).rejects.toThrow(/not_allowed/);
    await expect(as(db, null, () => db.query("select public.resident_today($1)", [ids.societyA]))).rejects.toThrow(/permission denied/);
  });
});

describe("committee_today", () => {
  async function submitPayment() {
    await db.query(
      "insert into public.utr_submissions (society_id, unit_id, submitted_by, utr, amount_paise, paid_on) values ($1, $2, $3, '123412341234', 275000, current_date)",
      [ids.societyA, ids.unitA101, ids.resA],
    );
  }
  async function recordExpense(by: string) {
    await as(db, by, () =>
      db.query(
        `insert into public.expenses (society_id, spent_on, category, description, vendor, amount_paise, recorded_by)
         values ($1, current_date, 'electricity', 'Common-area power bill', 'TSSPDCL', 3850000, $2)`,
        [ids.societyA, by],
      ),
    );
  }

  it("gives the treasurer the money queues but not complaints or join requests", async () => {
    await submitPayment();
    const t = await committee(ids.treasA);
    expect(t.payments).toMatchObject({ total: 1, items: [{ flat: "A-101", utr: "123412341234" }] });
    expect(t.expenses).toMatchObject({ total: 0 });
    expect(t.overdue_tickets).toBeNull();
    expect(t.joins).toBeNull();
    expect(t.month.overdue_flats).toBe(0);
  });

  it("gives the president complaints and join requests too", async () => {
    await ticket({ status: "assigned", sla: new Date(Date.now() - 3_600_000).toISOString() });
    await ticket({ title: "Not late yet", sla: new Date(Date.now() + 86_400_000).toISOString() });
    const p = await committee(ids.presA);
    expect(p.overdue_tickets).toMatchObject({ total: 1, items: [{ title: "Kitchen sink leak", flat: "A-101" }] });
    expect(p.joins).toMatchObject({ total: 1, items: [{ name: expect.stringContaining("Priya"), flat: "A-101" }] });
  });

  it("offers an expense only to the other approver, never to the person who recorded it", async () => {
    await recordExpense(ids.treasA);
    expect((await committee(ids.treasA)).expenses).toMatchObject({ total: 0, items: [] });
    expect((await committee(ids.presA)).expenses).toMatchObject({ total: 1, items: [{ description: "Common-area power bill" }] });
  });

  it("counts flats with a bill past its due date, and complaints fixed on time", async () => {
    await db.query(
      `select app.issue_invoice($1, $2, 'maintenance', date '2026-01-01', date '2026-01-10',
         '[{"description":"Maintenance","amount_paise":300000}]'::jsonb)`,
      [ids.societyA, ids.unitA101],
    );
    const onTime = await ticket({ status: "resolved", sla: new Date(Date.now() + 3_600_000).toISOString() });
    const late = await ticket({ status: "resolved", sla: new Date(Date.now() - 3_600_000).toISOString() });
    await db.query("update public.tickets set resolved_at = now() where id in ($1, $2)", [onTime, late]);
    const t = await committee(ids.treasA);
    expect(t.month.overdue_flats).toBe(1);
    expect(t.month).toMatchObject({ fixed: 2, fixed_on_time: 1 });
  });

  it("shows the share of residents who opened the newest notice", async () => {
    expect((await committee(ids.presA)).month.notice_read_percent).toBeNull();
    const { rows } = await db.query<{ id: string }>(
      "insert into public.notices (society_id, title, body, created_by) values ($1, 'AGM on Sunday', 'All welcome', $2) returning id",
      [ids.societyA, ids.presA],
    );
    await db.query("insert into public.notice_reads (notice_id, profile_id, society_id) values ($1, $2, $3)", [rows[0]!.id, ids.resA, ids.societyA]);
    // Two residents have flats (Ravi and Asha); one has read it.
    expect((await committee(ids.presA)).month.notice_read_percent).toBe(50);
  });

  it("counts what the first-weeks checklist needs", async () => {
    const { setup } = await committee(ids.presA);
    expect(setup).toEqual({ units: 2, rules: 0, invoices: 0, residents: 2, notices: 0, baselines: 0, upi_set: true });
  });

  it("refuses residents, other societies' committees and signed-out callers", async () => {
    await expect(committee(ids.resA)).rejects.toThrow(/not_allowed/);
    await expect(committee(ids.presB)).rejects.toThrow(/not_allowed/);
    await expect(as(db, null, () => db.query("select public.committee_today($1)", [ids.societyA]))).rejects.toThrow(/permission denied/);
  });
});
