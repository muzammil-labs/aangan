import { describe, expect, it } from "vitest";
import { billState, daysBetween, statementView, type DuesStatement, type OpenInvoice } from "../src/payments/dues";

const invoice = (period: string, due: string, open: number, total = open): OpenInvoice => ({
  id: period, number: `INV-${period}`, kind: "maintenance", period, due_date: due, total_paise: total, paid_paise: total - open, open_paise: open, label: null,
});

const base: DuesStatement = {
  unit_id: "u", block: "B", number: "304", area_sqft: 1100, today: "2026-10-20",
  balance_paise: 0, arrears_paise: 0, arrears_as_of: null, advance_paise: 0,
  open_invoices: [], paid_invoices: [], payments: [], pending: [], rules: [],
};

describe("billState", () => {
  it("is overdue from the day after the due date", () => {
    expect(billState("2026-10-10", "2026-10-20")).toEqual({ state: "overdue", days: 10 });
    expect(billState("2026-10-20", "2026-10-20")).toEqual({ state: "due_today", days: 0 });
    expect(billState("2026-11-10", "2026-10-20")).toEqual({ state: "due", days: 21 });
  });

  it("counts across months and years", () => {
    expect(daysBetween("2026-12-25", "2027-01-04")).toBe(10);
  });
});

describe("statementView", () => {
  it("shows the board-review case: ₹3,000 arrears + ₹2,750 October = ₹5,750, overdue since 10 Oct", () => {
    const v = statementView({ ...base, balance_paise: 575000, arrears_paise: 300000, arrears_as_of: "2026-09-30", open_invoices: [invoice("2026-10-01", "2026-10-10", 275000)] });
    expect(v.lines.map((l) => [l.kind, l.amount_paise])).toEqual([["arrears", 300000], ["invoice", 275000]]);
    expect(v).toMatchObject({ total_paise: 575000, adds_up: true, overdue: { since: "2026-10-10", days: 10 }, next_due: null });
  });

  it("subtracts advance, and says when the next bill is due", () => {
    const v = statementView({ ...base, balance_paise: 175000, advance_paise: 100000, open_invoices: [invoice("2026-11-01", "2026-11-10", 275000)] });
    expect(v.lines.map((l) => [l.kind, l.amount_paise])).toEqual([["invoice", 275000], ["advance", -100000]]);
    expect(v).toMatchObject({ total_paise: 175000, adds_up: true, overdue: null, next_due: "2026-11-10" });
  });

  it("finds the oldest late bill and shows part-paid bills at what's left", () => {
    const v = statementView({
      ...base, balance_paise: 400000,
      open_invoices: [invoice("2026-09-01", "2026-09-10", 125000, 275000), invoice("2026-10-01", "2026-10-10", 275000)],
    });
    expect(v.overdue).toEqual({ since: "2026-09-10", days: 40 });
    expect(v.total_paise).toBe(400000);
  });

  it("flags a statement whose lines don't match the ledger", () => {
    expect(statementView({ ...base, balance_paise: 100, open_invoices: [] }).adds_up).toBe(false);
  });

  it("has no lines when nothing is owed", () => {
    expect(statementView(base)).toMatchObject({ lines: [], total_paise: 0, adds_up: true, overdue: null });
  });
});
