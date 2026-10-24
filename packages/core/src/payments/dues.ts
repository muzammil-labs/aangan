// The dues statement (public.dues_statement): the lines that make up what a flat owes, and whether bills are late.
// Language-neutral on purpose: screens put the words on from the message catalog.

export type OpenInvoice = {
  id: string; number: string; kind: "maintenance" | "one_off"; period: string | null; due_date: string;
  total_paise: number; paid_paise: number; open_paise: number; label: string | null;
};

export type DuesStatement = {
  unit_id: string; block: string | null; number: string; area_sqft: number | null;
  today: string;
  balance_paise: number; arrears_paise: number; arrears_as_of: string | null; advance_paise: number;
  open_invoices: OpenInvoice[];
  paid_invoices: { id: string; number: string; kind: string; period: string | null; due_date: string; total_paise: number }[];
  payments: { id: string; receipt_number: string; method: string; amount_paise: number; received_on: string }[];
  pending: { id: string; utr: string; amount_paise: number; paid_on: string; invoice_id: string | null }[];
  rules: { name: string; method: "flat" | "per_sqft"; amount_paise: number; due_day: number }[];
  /** Approved balance corrections for the flat, newest first (migration 0041). Absent on a database that hasn't run it. */
  corrections?: { id: string; direction: "charge" | "credit"; amount_paise: number; reason: string; decided_on: string }[];
};

export type BillState = { state: "overdue" | "due_today" | "due"; days: number };

/** Whole days from one YYYY-MM-DD date to another (negative if `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** billState("2026-10-10", "2026-10-20") → { state: "overdue", days: 10 }. A bill is overdue the day after its due date. */
export function billState(dueDate: string, today: string): BillState {
  const days = daysBetween(dueDate, today);
  if (days > 0) return { state: "overdue", days };
  if (days === 0) return { state: "due_today", days: 0 };
  return { state: "due", days: -days };
}

export type StatementLine =
  | { kind: "arrears"; amount_paise: number; as_of: string | null }
  | { kind: "invoice"; amount_paise: number; invoice: OpenInvoice; bill: BillState }
  | { kind: "advance"; amount_paise: number };

export type StatementView = {
  lines: StatementLine[];
  /** The sum of the lines: what the flat has to pay (negative = credit in hand). */
  total_paise: number;
  /** True when the lines add up to the ledger balance. Always true unless the database is wrong. */
  adds_up: boolean;
  /** Oldest overdue bill's due date and how late it is, if any bill is overdue. */
  overdue: { since: string; days: number } | null;
  /** The next bill that isn't late yet. */
  next_due: string | null;
};

/** Splits a statement into the lines shown on screen: arrears, each open bill (oldest first), advance as a credit. */
export function statementView(s: DuesStatement): StatementView {
  const lines: StatementLine[] = [];
  if (s.arrears_paise !== 0) lines.push({ kind: "arrears", amount_paise: s.arrears_paise, as_of: s.arrears_as_of });
  for (const invoice of s.open_invoices) {
    lines.push({ kind: "invoice", amount_paise: invoice.open_paise, invoice, bill: billState(invoice.due_date, s.today) });
  }
  if (s.advance_paise > 0) lines.push({ kind: "advance", amount_paise: -s.advance_paise });

  const total_paise = lines.reduce((sum, l) => sum + l.amount_paise, 0);
  const late = s.open_invoices.filter((i) => billState(i.due_date, s.today).state === "overdue");
  const oldest = late.reduce<string | null>((min, i) => (min === null || i.due_date < min ? i.due_date : min), null);
  const upcoming = s.open_invoices.find((i) => billState(i.due_date, s.today).state !== "overdue");
  return {
    lines,
    total_paise,
    adds_up: total_paise === s.balance_paise,
    overdue: oldest ? { since: oldest, days: daysBetween(oldest, s.today) } : null,
    next_due: upcoming?.due_date ?? null,
  };
}
