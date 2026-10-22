import { toCsv, zipFiles, type ZipEntry } from "@aangan/core";

// The whole-society export (next-steps plan E3): everything the society holds in Aangan, as spreadsheets in one zip.
// Pure from rows to files, so it is unit-tested; the route reads the rows with the person's own access.

/**
 * What goes in, in this order. Each is read with the committee member's own row-level security. `order` is the table's
 * primary key (every table has `id` except the two that are keyed by a pair): pages of 1,000 rows are only stable, with no
 * row repeated or skipped, when they are read in a fixed order. A test (packages/db/tests/society-export.test.ts) checks
 * these against the real primary keys.
 */
export const EXPORT_TABLES = [
  { table: "blocks", file: "blocks" },
  { table: "units", file: "flats" },
  { table: "unit_contacts", file: "flat-contacts" },
  // Names and email beside each membership, so the members file is readable on its own.
  { table: "memberships", file: "members", select: "*, profile:profiles!memberships_profile_id_fkey(full_name, email)" },
  { table: "opening_balances", file: "opening-balances" },
  { table: "invoices", file: "invoices" },
  { table: "invoice_lines", file: "invoice-lines" },
  { table: "payments", file: "payments" },
  { table: "payment_allocations", file: "payment-allocations", order: ["payment_id", "invoice_id"] },
  { table: "utr_submissions", file: "upi-submissions" },
  { table: "offline_payments", file: "cash-and-cheque-payments" },
  { table: "money_adjustments", file: "balance-corrections" },
  { table: "ledger_entries", file: "ledger" },
  { table: "expenses", file: "expenses" },
  { table: "tickets", file: "complaints" },
  { table: "ticket_events", file: "complaint-timeline" },
  { table: "staff", file: "staff" },
  { table: "vendors", file: "vendors" },
  { table: "notices", file: "notices" },
  { table: "polls", file: "polls" },
  { table: "poll_votes", file: "poll-votes", order: ["poll_id", "unit_id"] },
  { table: "amenities", file: "amenities" },
  { table: "bookings", file: "bookings" },
  { table: "documents", file: "documents-list" },
  { table: "emergency_contacts", file: "emergency-contacts" },
  { table: "society_baselines", file: "baseline" },
  { table: "opening_funds", file: "opening-fund" },
] as const;

/** The columns to order a table's pages by. */
export const orderOf = (t: { table: string; order?: readonly string[] }): readonly string[] => t.order ?? ["id"];

type Row = Record<string, unknown>;

const cell = (v: unknown): string | number | null =>
  v === null || v === undefined ? null : typeof v === "number" ? v : typeof v === "object" ? JSON.stringify(v) : String(v);

/** One table as CSV. Every `*_paise` column is followed by the same amount in rupees, so a treasurer can read it. */
export function tableCsv(rows: Row[]): string {
  const columns = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const header: string[] = [];
  for (const c of columns) {
    header.push(c);
    if (c.endsWith("_paise")) header.push(c.replace(/_paise$/, "_inr"));
  }
  const body = rows.map((r) =>
    columns.flatMap((c) => {
      const v = cell(r[c]);
      if (!c.endsWith("_paise")) return [v];
      const n = typeof r[c] === "number" ? (r[c] as number) : Number(r[c]);
      return [v, Number.isFinite(n) && r[c] !== null && r[c] !== undefined ? (n / 100).toFixed(2) : null];
    }),
  );
  return toCsv([header, ...body]);
}

const readme = (society: string, day: string, counts: [string, number][]) =>
  [
    `Aangan export for ${society}, made ${day} (India time).`,
    "",
    "Everything your society holds in Aangan, one spreadsheet per kind of record. It belongs to your society.",
    "Amounts are stored in paise (1 rupee = 100 paise); each *_paise column is followed by the same amount in rupees (*_inr).",
    "Ids join the files together: for example payments.unit_id is flats.id.",
    "Photos and uploaded documents are not inside; documents-list.csv lists them. Ask Aangan for a copy of the files.",
    "",
    "Files:",
    ...counts.map(([file, n]) => `  ${file}.csv  ${n} row${n === 1 ? "" : "s"}`),
    "",
  ].join("\r\n");

/** A membership row with its embedded profile turned into plain name and email columns. */
export function memberRow({ profile, ...rest }: Row): Row {
  const p = (profile ?? null) as { full_name?: string | null; email?: string | null } | null;
  return { ...rest, name: p?.full_name ?? null, email: p?.email ?? null };
}

/** The zip: a README and one CSV per table (an empty table still gets its file, so nothing looks missing). */
export function buildSocietyExport(society: string, day: string, data: Record<string, Row[]>): Uint8Array {
  const entries: ZipEntry[] = [];
  const counts: [string, number][] = [];
  for (const { table, file } of EXPORT_TABLES) {
    const rows = table === "memberships" ? (data[table] ?? []).map(memberRow) : (data[table] ?? []);
    counts.push([file, rows.length]);
    entries.push({ name: `${file}.csv`, data: rows.length ? tableCsv(rows) : "﻿" });
  }
  return zipFiles([{ name: "README.txt", data: readme(society, day, counts) }, ...entries]);
}
