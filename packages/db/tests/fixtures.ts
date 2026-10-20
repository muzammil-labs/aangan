import type { PGlite } from "@electric-sql/pglite";

// Two societies (A and B) and a cast of users, inserted as the database owner (bypassing RLS),
// the way the platform admin / service role creates societies.

export const ids = {
  societyA: "a0000000-0000-4000-8000-000000000001",
  societyB: "b0000000-0000-4000-8000-000000000001",
  blockA: "a0000000-0000-4000-8000-0000000000b1",
  blockB: "b0000000-0000-4000-8000-0000000000b1",
  unitA101: "a0000000-0000-4000-8000-000000000101",
  unitA102: "a0000000-0000-4000-8000-000000000102",
  unitB101: "b0000000-0000-4000-8000-000000000101",
  presA: "a1000000-0000-4000-8000-000000000001",
  treasA: "a1000000-0000-4000-8000-000000000002",
  resA: "a1000000-0000-4000-8000-000000000003",
  pendingA: "a1000000-0000-4000-8000-000000000004",
  presB: "b1000000-0000-4000-8000-000000000001",
  resB: "b1000000-0000-4000-8000-000000000003",
  outsider: "c1000000-0000-4000-8000-000000000001",
} as const;

export async function seed(db: PGlite): Promise<void> {
  const people: Array<[string, string]> = [
    [ids.presA, "Asha (president A)"],
    [ids.treasA, "Tariq (treasurer A)"],
    [ids.resA, "Ravi (resident A)"],
    [ids.pendingA, "Priya (pending A)"],
    [ids.presB, "Bhavana (president B)"],
    [ids.resB, "Bilal (resident B)"],
    [ids.outsider, "Omar (no society)"],
  ];
  for (const [id, name] of people) {
    await db.query("insert into auth.users (id, email) values ($1, $2)", [id, `${id}@test.local`]);
    await db.query("insert into public.profiles (id, full_name) values ($1, $2)", [id, name]);
  }

  await db.query(
    `insert into public.societies (id, name, slug, upi_id) values
       ($1, 'Lakeview Residency', 'lakeview-residency', 'lakeview@okaxis'),
       ($2, 'Banjara Heights', 'banjara-heights', 'banjara@okhdfcbank')`,
    [ids.societyA, ids.societyB],
  );
  await db.query(
    "insert into public.blocks (id, society_id, name) values ($1, $2, 'A'), ($3, $4, 'B')",
    [ids.blockA, ids.societyA, ids.blockB, ids.societyB],
  );
  await db.query(
    `insert into public.units (id, society_id, block_id, number, area_sqft) values
       ($1, $4, $5, '101', 1200), ($2, $4, $5, '102', 1500), ($3, $6, $7, '101', 1100)`,
    [ids.unitA101, ids.unitA102, ids.unitB101, ids.societyA, ids.blockA, ids.societyB, ids.blockB],
  );

  const memberships: Array<[string, string, string | null, string, string, string[]]> = [
    // profile, society, unit, relation, status, roles
    [ids.presA, ids.societyA, ids.unitA102, "owner", "active", ["resident", "president"]],
    [ids.treasA, ids.societyA, null, "none", "active", ["treasurer"]],
    [ids.resA, ids.societyA, ids.unitA101, "owner", "active", ["resident"]],
    [ids.pendingA, ids.societyA, ids.unitA101, "tenant", "pending", []],
    [ids.presB, ids.societyB, null, "none", "active", ["president"]],
    [ids.resB, ids.societyB, ids.unitB101, "owner", "active", ["resident"]],
  ];
  // Society B data in the day-2 tables, so cross-society checks have something to leak.
  await db.query("insert into public.unit_contacts (society_id, unit_id, name, email) values ($1, $2, 'B owner', 'bowner@test.local')", [ids.societyB, ids.unitB101]);
  await db.query("insert into public.opening_balances (society_id, unit_id, amount_paise) values ($1, $2, 250000)", [ids.societyB, ids.unitB101]);
  await db.query("insert into public.pending_role_grants (society_id, email, role) values ($1, 'futuretreasurer@test.local', 'treasurer')", [ids.societyB]);

  for (const [profile, society, unit, relation, status, roles] of memberships) {
    const { rows } = await db.query<{ id: string }>(
      `insert into public.memberships (society_id, profile_id, unit_id, relation, status)
       values ($1, $2, $3, $4, $5) returning id`,
      [society, profile, unit, relation, status],
    );
    for (const role of roles) {
      await db.query("insert into public.membership_roles (membership_id, role) values ($1, $2)", [rows[0].id, role]);
    }
  }

  // Society B day-3 data: a staff member, a ticket (with its timeline and committee inbox item),
  // a photo record, a notice (which fills B members' inboxes) and a read receipt.
  const { rows: staffB } = await db.query<{ id: string }>(
    "insert into public.staff (society_id, name, staff_type) values ($1, 'Bhanu (plumber)', 'plumber') returning id", [ids.societyB]);
  const { rows: ticketB } = await db.query<{ id: string }>(
    `insert into public.tickets (society_id, unit_id, raised_by, area, category_key, title)
     values ($1, $2, $3, 'unit', 'plumbing', 'Leak in B-101 kitchen') returning id`, [ids.societyB, ids.unitB101, ids.resB]);
  await db.query("insert into public.ticket_media (society_id, ticket_id, path) values ($1, $2, 'b/leak.jpg')", [ids.societyB, ticketB[0].id]);
  const { rows: noticeB } = await db.query<{ id: string }>(
    "insert into public.notices (society_id, title, body, created_by) values ($1, 'Water cut Sunday', 'Tank cleaning 10am-2pm', $2) returning id", [ids.societyB, ids.presB]);
  await db.query("insert into public.notice_reads (notice_id, profile_id, society_id) values ($1, $2, $3)", [noticeB[0].id, ids.resB, ids.societyB]);
  void staffB;

  // Society B day-4 data: a billing rule, an invoice (with its ledger pair) and a UTR submission.
  await db.query("insert into public.billing_rules (society_id, name, method, amount_paise) values ($1, 'Maintenance', 'flat', 300000)", [ids.societyB]);
  const { rows: invB } = await db.query<{ id: string }>(
    `select app.issue_invoice($1, $2, 'maintenance', date '2026-10-01', date '2026-10-10',
       '[{"description":"Maintenance · Oct 2026","amount_paise":300000}]'::jsonb) as id`, [ids.societyB, ids.unitB101]);
  await db.query(
    "insert into public.utr_submissions (society_id, unit_id, invoice_id, submitted_by, utr, amount_paise, paid_on) values ($1, $2, $3, $4, '999988887777', 300000, current_date)",
    [ids.societyB, ids.unitB101, invB[0].id, ids.resB]);

  // Society B day-5 data: a confirmed payment with its allocation.
  const { rows: payB } = await db.query<{ id: string }>(
    "insert into public.payments (society_id, unit_id, method, amount_paise, received_on, receipt_number, confirmed_by) values ($1, $2, 'upi', 300000, current_date, 'RCPT-000001', $3) returning id",
    [ids.societyB, ids.unitB101, ids.presB]);
  await db.query("insert into public.payment_allocations (payment_id, invoice_id, society_id, amount_paise) values ($1, $2, $3, 300000)", [payB[0].id, invB[0].id, ids.societyB]);
  // What confirm_utr does after allocating: the invoice shows what was paid (the nightly restore check relies on this).
  await db.query("update public.invoices set paid_paise = 300000, status = 'paid' where id = $1", [invB[0].id]);
}
