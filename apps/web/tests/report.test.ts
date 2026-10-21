import { describe, expect, it } from "vitest";
import { createT } from "../lib/i18n";
import { buildReportView, type MonthlyReport } from "../lib/report";

// The words on the monthly report page and picture: built once from the database's numbers, in either language.

const base: MonthlyReport = {
  society: "Lakeview Residency",
  month: "2026-09-01",
  is_current: false,
  collected_paise: 27050000,
  billed_paise: 36000000,
  billed_paid_paise: 27000000,
  spent_paise: 15200000,
  spent_by_category: [
    { category: "electricity", spent_paise: 5400000 },
    { category: "security", spent_paise: 4800000 },
    { category: "unknown_thing", spent_paise: 5000000 },
  ],
  fund_start_paise: 41800000,
  fund_end_paise: 53650000,
  owed_paise: 8950000,
  advance_paise: 120000,
  flats_owing: 29,
  complaints: { raised: 14, fixed: 11, on_time: 9, avg_rating: 4.3 },
  contracts: [{ name: "Otis Elevators", category: "lift", amc_end: "2027-03-31", contract_paise: 9600000 }],
  checks: { collected_matches_ledger: true, fund_matches_ledger: true, ledger_balanced: true },
};
const en = createT("en");
const te = createT("te");

describe("buildReportView", () => {
  it("prints each figure from the database's paise, with its working", () => {
    const v = buildReportView(base, en, "en");
    const by = Object.fromEntries(v.stats.map((s) => [s.key, s]));
    expect(by.collected!.value).toBe("₹2,70,500");
    expect(by.spent!.value).toBe("₹1,52,000");
    expect(by.fund!.value).toBe("₹5,36,500");
    expect(by.fund!.note).toBe("₹4,18,000 at the start of the month");
    expect(by.owed!.value).toBe("₹89,500");
    expect(by.owed!.note).toBe("29 flats · ₹1,200 held in advance");
    expect(by.billed!.note).toBe("₹2,70,000 of ₹3,60,000 paid · 75%");
    expect(v.monthLabel).toBe("September 2026");
  });

  it("shares of spending always add to 100, and unknown categories read as Other", () => {
    const v = buildReportView(base, en, "en");
    expect(v.spend.reduce((a, s) => a + s.percent, 0)).toBe(100);
    expect(v.spend.map((s) => s.label)).toEqual(["Electricity", "Security", "Other"]);
  });

  it("says 'so far' for the month that isn't over", () => {
    expect(buildReportView({ ...base, is_current: true }, en, "en").monthLabel).toBe("September 2026 so far");
  });

  it("is checked only when all three ledger checks hold", () => {
    expect(buildReportView(base, en, "en").checked).toBe(true);
    for (const key of ["collected_matches_ledger", "fund_matches_ledger", "ledger_balanced"] as const) {
      expect(buildReportView({ ...base, checks: { ...base.checks, [key]: false } }, en, "en").checked, key).toBe(false);
    }
  });

  it("handles a quiet month: nothing billed, spent or reported", () => {
    const quiet: MonthlyReport = {
      ...base, billed_paise: 0, billed_paid_paise: 0, spent_paise: 0, spent_by_category: [], owed_paise: 0, flats_owing: 0, advance_paise: 0,
      complaints: { raised: 0, fixed: 0, on_time: 0, avg_rating: null }, contracts: [],
    };
    const v = buildReportView(quiet, en, "en");
    expect(v.stats.find((s) => s.key === "billed")!.note).toBe("No bills were sent for this month.");
    expect(v.stats.find((s) => s.key === "owed")!.value).toBe("Nothing owed");
    expect(v.spend).toEqual([]);
    expect(v.complaints).toBeNull();
    expect(v.contracts).toEqual([]);
  });

  it("only mentions a rating when there is one", () => {
    expect(buildReportView(base, en, "en").complaints).toEqual({ line: "14 reported · 11 fixed · 9 on time", rating: "Residents rate fixed complaints 4.3 out of 5." });
    expect(buildReportView({ ...base, complaints: { ...base.complaints, avg_rating: null } }, en, "en").complaints!.rating).toBeNull();
  });

  it("reads in Telugu: labels, month name and category names, with the same numbers", () => {
    const v = buildReportView(base, te, "te");
    expect(v.stats.find((s) => s.key === "collected")!.label).toBe("వసూలు");
    expect(v.stats.find((s) => s.key === "collected")!.value).toBe("₹2,70,500");
    expect(v.spend[0]!.label).toBe("విద్యుత్");
    expect(v.monthLabel).toMatch(/సెప్టెంబర్/);
  });
});
