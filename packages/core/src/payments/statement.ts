import { parseCsv } from "../import/csv";
import { parseRupeesToPaise } from "../money";

// Matches residents' UPI payment submissions against a bank statement CSV, so a treasurer can confirm many at once.
// Banks export different layouts, so columns are found by their headers; only money coming IN (credits) is considered.

export interface StatementEntry {
  /** All the descriptive text of the row (narration, reference, cheque no.), where the UTR usually appears. */
  text: string;
  /** Credit amount in paise (always positive). */
  amountPaise: number;
  date: string | null;
}

export type StatementParse = { ok: true; entries: StatementEntry[] } | { ok: false; error: string };

const norm = (s: string) => s.trim().toLowerCase();
const isCreditHeader = (h: string) => /^(credit|credits|deposit|deposits|cr|credit amount|deposit amt\.?|deposit amount)(\s*\(.*\))?$/.test(norm(h));
const isAmountHeader = (h: string) => /^(amount|transaction amount|amt)(\s*\(.*\))?$/.test(norm(h));
const isTypeHeader = (h: string) => /^(dr\/cr|cr\/dr|type|txn type|transaction type|debit\/credit)$/.test(norm(h));
const isTextHeader = (h: string) => /narration|description|particulars|remarks|details|reference|ref\b|chq|cheque|utr/.test(norm(h));
const isDateHeader = (h: string) => /date/.test(norm(h));
const CR_MARK = /\bcr\.?$/i;

function paise(cell: string | undefined): number | null {
  if (!cell) return null;
  const cleaned = cell.replace(/\s*(cr|dr)\.?$/i, "").replace(/[₹\s]/g, "");
  if (cleaned === "" || cleaned === "-") return null;
  try {
    const v = parseRupeesToPaise(cleaned);
    return v !== null && v > 0 ? v : null;
  } catch {
    return null;
  }
}

/** Reads a bank statement CSV. Finds the header row (banks add address lines above it) and returns the credits. */
export function parseStatement(csv: string): StatementParse {
  const rows = parseCsv(csv);
  const headerIndex = rows.slice(0, 40).findIndex((r) => r.some(isDateHeader) && (r.some(isCreditHeader) || r.some(isAmountHeader)));
  if (headerIndex === -1) {
    return { ok: false, error: "We couldn't find the columns. The file needs a Date column and a Credit (or Amount) column." };
  }
  const header = rows[headerIndex]!;
  const credit = header.findIndex(isCreditHeader);
  const amount = header.findIndex(isAmountHeader);
  const type = header.findIndex(isTypeHeader);
  const date = header.findIndex(isDateHeader);
  const textCols = header.flatMap((h, i) => (isTextHeader(h) ? [i] : []));

  const entries: StatementEntry[] = [];
  for (const r of rows.slice(headerIndex + 1)) {
    let amountPaise: number | null = null;
    if (credit !== -1) {
      amountPaise = paise(r[credit]);
    } else if (amount !== -1) {
      const cell = (r[amount] ?? "").trim();
      const isCredit = type !== -1 ? /^(c|cr|credit)$/.test(norm(r[type] ?? "")) : CR_MARK.test(cell);
      if (isCredit) amountPaise = paise(cell);
    }
    if (amountPaise === null) continue;
    const parts = textCols.length ? textCols.map((i) => r[i] ?? "") : r.filter((_, i) => i !== credit && i !== amount && i !== date);
    entries.push({ text: parts.join(" ").replace(/\s+/g, " ").trim(), amountPaise, date: date !== -1 ? r[date]?.trim() || null : null });
  }
  return { ok: true, entries };
}

export interface SubmissionRef {
  id: string;
  utr: string;
  amountPaise: number;
}
export type MatchStatus = "match" | "amount_differs" | "not_found";
export interface MatchResult {
  submissionId: string;
  utr: string;
  status: MatchStatus;
  /** What the bank shows, when a row with this UTR was found. */
  statementAmountPaise?: number;
  statementText?: string;
}

/** For each pending submission: is there a bank credit carrying its UTR, and is the amount the same? Each bank row is used once. */
export function matchSubmissions(entries: StatementEntry[], submissions: SubmissionRef[]): MatchResult[] {
  const runs = entries.map((e) => e.text.replace(/\D+/g, " ").split(" ").filter((d) => d.length >= 12));
  const used = new Set<number>();
  return submissions.map((s) => {
    const i = runs.findIndex((r, idx) => !used.has(idx) && r.some((digits) => digits === s.utr || digits.includes(s.utr)));
    if (i === -1) return { submissionId: s.id, utr: s.utr, status: "not_found" as const };
    used.add(i);
    const e = entries[i]!;
    return {
      submissionId: s.id,
      utr: s.utr,
      status: e.amountPaise === s.amountPaise ? ("match" as const) : ("amount_differs" as const),
      statementAmountPaise: e.amountPaise,
      statementText: e.text,
    };
  });
}
