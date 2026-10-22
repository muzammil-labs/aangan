import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { ids, seed } from "./fixtures";
import { as, count, createTestDb } from "./harness";

// Tenant-isolation and permission tests (docs/specs/security.md §3, docs/specs/database.md §3).
// Rule: a new table with society_id must be added to TENANT_TABLES, or the coverage test fails.

const TENANT_TABLES = [
  "blocks", "units", "memberships", "consents", "audit_log",
  "unit_contacts", "opening_balances", "pending_role_grants",
  "staff", "tickets", "ticket_events", "ticket_media", "inbox_items", "notices", "notice_reads", "society_counters",
  "billing_rules", "invoices", "invoice_lines", "ledger_entries", "utr_submissions",
  "payments", "payment_allocations", "polls", "poll_votes", "expenses", "offline_payments", "documents", "amenities", "bookings", "ticket_supporters", "ai_usage", "society_baselines", "job_links", "ticket_ai_suggestions", "dues_reminders_sent", "vendors", "emergency_contacts", "money_adjustments", "opening_funds",
] as const;

let db: PGlite;

beforeAll(async () => {
  db = await createTestDb();
  await seed(db);
});

describe("schema guard rails", () => {
  it("has row-level security enabled on every table in public", async () => {
    const { rows } = await db.query<{ relname: string }>(
      `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`,
    );
    expect(rows.map((r) => r.relname)).toEqual([]);
  });

  it("covers every table that has a society_id column in the isolation tests", async () => {
    const { rows } = await db.query<{ table_name: string }>(
      `select table_name from information_schema.columns
       where table_schema = 'public' and column_name = 'society_id' order by table_name`,
    );
    expect(rows.map((r) => r.table_name).sort()).toEqual([...TENANT_TABLES].sort());
  });

  it("has an index on every foreign-key column", async () => {
    const { rows } = await db.query<{ tbl: string; col: string }>(
      `select c.conrelid::regclass::text as tbl, a.attname as col
       from pg_constraint c
       join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
       join pg_namespace n on n.oid = (select relnamespace from pg_class where oid = c.conrelid)
       where c.contype = 'f' and n.nspname = 'public'
         and not exists (
           select 1 from pg_index i
           where i.indrelid = c.conrelid and i.indkey[0] = a.attnum
         )`,
    );
    // profiles.id is the primary key (indexed); membership_roles.membership_id leads the primary key.
    expect(rows).toEqual([]);
  });
});

describe("anonymous visitors", () => {
  it("can't read anything", async () => {
    for (const table of ["societies", "blocks", "units", "profiles", "memberships", "audit_log"]) {
      await expect(as(db, null, () => db.query(`select * from public.${table}`))).rejects.toThrow(/permission denied/);
    }
  });
});

describe("society isolation", () => {
  it("a resident sees only their own society", async () => {
    const societies = await as(db, ids.resA, () => db.query<{ id: string }>("select id from public.societies"));
    expect(societies.rows.map((r) => r.id)).toEqual([ids.societyA]);
  });

  it("no tenant table leaks society B's rows to society A's president", async () => {
    for (const table of TENANT_TABLES) {
      const n = await as(db, ids.presA, () =>
        count(db, `select 1 from public.${table} where society_id = $1`, [ids.societyB]),
      );
      expect(n, table).toBe(0);
    }
  });

  it("society A's president can't change society B's blocks, units or settings", async () => {
    await expect(
      as(db, ids.presA, () =>
        db.query("insert into public.units (society_id, block_id, number) values ($1, $2, '999')", [ids.societyB, ids.blockB]),
      ),
    ).rejects.toThrow(/row-level security/);

    const updated = await as(db, ids.presA, () =>
      db.query("update public.societies set name = 'hacked' where id = $1", [ids.societyB]),
    );
    expect(updated.affectedRows).toBe(0);

    const deleted = await as(db, ids.presA, () => db.query("delete from public.blocks where id = $1", [ids.blockB]));
    expect(deleted.affectedRows).toBe(0);
  });

  it("someone with no membership sees no society data", async () => {
    for (const table of ["societies", "blocks", "units", "memberships"]) {
      expect(await as(db, ids.outsider, () => count(db, `select 1 from public.${table}`)), table).toBe(0);
    }
  });

  it("a pending member sees nothing until approved", async () => {
    expect(await as(db, ids.pendingA, () => count(db, "select 1 from public.societies"))).toBe(0);
    expect(await as(db, ids.pendingA, () => count(db, "select 1 from public.units"))).toBe(0);
    // ...but can see their own request
    expect(await as(db, ids.pendingA, () => count(db, "select 1 from public.memberships"))).toBe(1);
  });
});

describe("permissions inside a society", () => {
  it("a resident can't add flats; the president can", async () => {
    await expect(
      as(db, ids.resA, () =>
        db.query("insert into public.units (society_id, block_id, number) values ($1, $2, '201')", [ids.societyA, ids.blockA]),
      ),
    ).rejects.toThrow(/row-level security/);

    const ok = await as(db, ids.presA, () =>
      db.query("insert into public.units (society_id, block_id, number) values ($1, $2, '201')", [ids.societyA, ids.blockA]),
    );
    expect(ok.affectedRows).toBe(1);
  });

  it("a resident sees only their own membership; committee sees everyone in the society", async () => {
    expect(await as(db, ids.resA, () => count(db, "select 1 from public.memberships"))).toBe(1);
    expect(await as(db, ids.presA, () => count(db, "select 1 from public.memberships"))).toBe(4);
    expect(await as(db, ids.treasA, () => count(db, "select 1 from public.memberships"))).toBe(4);
  });

  it("profiles: residents see themselves; committee sees its own society's people only", async () => {
    expect(await as(db, ids.resA, () => count(db, "select 1 from public.profiles"))).toBe(1);
    const visible = await as(db, ids.presA, () => db.query<{ id: string }>("select id from public.profiles"));
    const seen = visible.rows.map((r) => r.id);
    expect(seen).toEqual(expect.arrayContaining([ids.presA, ids.treasA, ids.resA, ids.pendingA]));
    expect(seen).not.toContain(ids.resB);
    expect(seen).not.toContain(ids.outsider);
  });

  it("only audit.view roles read the audit log, and nobody can edit it", async () => {
    expect(await as(db, ids.resA, () => count(db, "select 1 from public.audit_log"))).toBe(0);
    expect(await as(db, ids.presA, () => count(db, "select 1 from public.audit_log"))).toBeGreaterThan(0);
    await expect(as(db, ids.presA, () => db.query("delete from public.audit_log"))).rejects.toThrow(/permission denied/);
    await expect(
      as(db, ids.presA, () => db.query("update public.audit_log set action = 'x'")),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("joining and approvals", () => {
  it("anyone signed in can request to join as pending, but not as active", async () => {
    const ok = await as(db, ids.outsider, () =>
      db.query(
        "insert into public.memberships (society_id, profile_id, unit_id, relation) values ($1, $2, $3, 'tenant')",
        [ids.societyA, ids.outsider, ids.unitA102],
      ),
    );
    expect(ok.affectedRows).toBe(1);

    await expect(
      as(db, ids.outsider, () =>
        db.query(
          "insert into public.memberships (society_id, profile_id, unit_id, relation, status) values ($1, $2, null, 'owner', 'active')",
          [ids.societyB, ids.outsider],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("nobody can request membership on someone else's behalf", async () => {
    await expect(
      as(db, ids.outsider, () =>
        db.query(
          "insert into public.memberships (society_id, profile_id, unit_id, relation) values ($1, $2, null, 'owner')",
          [ids.societyB, ids.resA],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("a pending member can't approve themselves; the president can, and it's recorded", async () => {
    const self = await as(db, ids.pendingA, () =>
      db.query("update public.memberships set status = 'active' where profile_id = $1", [ids.pendingA]),
    );
    expect(self.affectedRows).toBe(0);

    const approved = await as(db, ids.presA, () =>
      db.query<{ approved_by: string }>(
        "update public.memberships set status = 'active' where profile_id = $1 and society_id = $2 returning approved_by",
        [ids.pendingA, ids.societyA],
      ),
    );
    expect(approved.rows[0].approved_by).toBe(ids.presA);

    const audit = await as(db, ids.presA, () =>
      count(db, "select 1 from public.audit_log where entity = 'memberships' and action = 'update' and actor_id = $1", [ids.presA]),
    );
    expect(audit).toBe(1);
  });

  it("society A's president can't approve requests for society B", async () => {
    const res = await as(db, ids.presA, () =>
      db.query("update public.memberships set status = 'active' where society_id = $1", [ids.societyB]),
    );
    expect(res.affectedRows).toBe(0);
  });

  it("a membership can't be moved to another society", async () => {
    await expect(
      as(db, ids.presA, () =>
        db.query("update public.memberships set society_id = $1 where profile_id = $2", [ids.societyB, ids.resA]),
      ),
    ).rejects.toThrow();
  });
});

describe("role escalation", () => {
  it("a resident can't grant themselves the president role", async () => {
    const { rows } = await as(db, ids.resA, () =>
      db.query<{ id: string }>("select id from public.memberships where profile_id = $1", [ids.resA]),
    );
    await expect(
      as(db, ids.resA, () =>
        db.query("insert into public.membership_roles (membership_id, role) values ($1, 'president')", [rows[0].id]),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("the treasurer (no roles.manage) can't grant roles; the president can", async () => {
    const { rows } = await db.query<{ id: string }>(
      "select id from public.memberships where profile_id = $1 and society_id = $2",
      [ids.resA, ids.societyA],
    );
    await expect(
      as(db, ids.treasA, () =>
        db.query("insert into public.membership_roles (membership_id, role) values ($1, 'committee_member')", [rows[0].id]),
      ),
    ).rejects.toThrow(/row-level security/);

    const ok = await as(db, ids.presA, () =>
      db.query("insert into public.membership_roles (membership_id, role) values ($1, 'committee_member')", [rows[0].id]),
    );
    expect(ok.affectedRows).toBe(1);
  });

  it("users can't change the role → permission matrix", async () => {
    await expect(
      as(db, ids.presA, () => db.query("insert into public.role_permissions values ('resident', 'roles.manage')")),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("consents", () => {
  it("people record and see only their own consents", async () => {
    await as(db, ids.resA, () =>
      db.query("insert into public.consents (profile_id, society_id, purpose, notice_version) values ($1, $2, 'privacy_notice', '2026-10')", [ids.resA, ids.societyA]),
    );
    await expect(
      as(db, ids.resA, () =>
        db.query("insert into public.consents (profile_id, purpose, notice_version) values ($1, 'privacy_notice', '2026-10')", [ids.resB]),
      ),
    ).rejects.toThrow(/row-level security/);
    expect(await as(db, ids.presA, () => count(db, "select 1 from public.consents"))).toBe(0);
  });
});
