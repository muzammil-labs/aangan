import { toCsv, type ZipStreamEntry } from "@aangan/core";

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

/** The columns of a table, in first-seen order. */
const columnsOf = (rows: Row[]) => [...new Set(rows.flatMap((r) => Object.keys(r)))];

/** The header line. Every `*_paise` column is followed by the same amount in rupees, so a treasurer can read it. */
function csvHeader(columns: string[]): string[] {
  const header: string[] = [];
  for (const c of columns) {
    header.push(c);
    if (c.endsWith("_paise")) header.push(c.replace(/_paise$/, "_inr"));
  }
  return header;
}

function csvBody(columns: string[], rows: Row[]) {
  return rows.map((r) =>
    columns.flatMap((c) => {
      const v = cell(r[c]);
      if (!c.endsWith("_paise")) return [v];
      const n = typeof r[c] === "number" ? (r[c] as number) : Number(r[c]);
      return [v, Number.isFinite(n) && r[c] !== null && r[c] !== undefined ? (n / 100).toFixed(2) : null];
    }),
  );
}

/** One table as CSV. Every `*_paise` column is followed by the same amount in rupees, so a treasurer can read it. */
export function tableCsv(rows: Row[]): string {
  const columns = columnsOf(rows);
  return toCsv([csvHeader(columns), ...csvBody(columns, rows)]);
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

/**
 * One table's CSV as it is read, a page of rows at a time. The columns come from the first non-empty page: the database
 * returns every column on every row, so later pages have the same ones. An empty table still gets its file (just the
 * byte-order mark), so nothing looks missing.
 */
async function* csvChunks(table: string, pages: AsyncIterable<Row[]>): AsyncGenerator<Uint8Array> {
  const enc = new TextEncoder();
  let columns: string[] | null = null;
  for await (const page of pages) {
    const rows = table === "memberships" ? page.map(memberRow) : page;
    if (rows.length === 0) continue;
    if (columns === null) {
      columns = columnsOf(rows);
      yield enc.encode(toCsv([csvHeader(columns), ...csvBody(columns, rows)]));
    } else {
      // toCsv starts with the byte-order mark, which belongs only at the top of the file.
      yield enc.encode(toCsv(csvBody(columns, rows)).slice(1));
    }
  }
  if (columns === null) yield enc.encode("﻿");
}

/** What the export needs to know about one table: how many rows it has, and its rows a page at a time. */
export type ExportSource = { file: string; table: string; count: number; pages: AsyncIterable<Row[]> };

/**
 * The zip, as entries to stream: a README first (the row counts are known from the first read of every table), then one
 * CSV per table.
 */
export function societyExportEntries(society: string, day: string, sources: ExportSource[]): ZipStreamEntry[] {
  const counts: [string, number][] = sources.map((s) => [s.file, s.count]);
  return [
    { name: "README.txt", chunks: [new TextEncoder().encode(readme(society, day, counts))] },
    ...sources.map((s) => ({ name: `${s.file}.csv`, chunks: csvChunks(s.table, s.pages) })),
  ];
}
