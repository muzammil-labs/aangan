import { describe, expect, it } from "vitest";
import { isFutureMonth, monthSlug, parseReportMonth, recentMonths, shareOf } from "../src/report/months";

describe("parseReportMonth", () => {
  it("turns a YYYY-MM address into the first of the month", () => {
    expect(parseReportMonth("2026-10")).toBe("2026-10-01");
    expect(parseReportMonth("2026-01")).toBe("2026-01-01");
  });

  it("rejects anything that is not a real month", () => {
    for (const bad of ["2026-13", "2026-00", "2026-1", "2026-10-01", "26-10", "october", "", "2026-10 ", "2026/10"]) {
      expect(parseReportMonth(bad), bad).toBeNull();
    }
  });

  it("round-trips with monthSlug", () => {
    expect(monthSlug("2026-10-01")).toBe("2026-10");
    expect(parseReportMonth(monthSlug("2027-03-01"))).toBe("2027-03-01");
  });
});

describe("recentMonths", () => {
  it("lists the current month first, then back across a year boundary", () => {
    expect(recentMonths("2026-02-14", 4)).toEqual(["2026-02-01", "2026-01-01", "2025-12-01", "2025-11-01"]);
  });

  it("returns just the current month for a count of one", () => {
    expect(recentMonths("2026-10-21", 1)).toEqual(["2026-10-01"]);
  });
});

describe("isFutureMonth", () => {
  it("is true only for months after the one containing today", () => {
    expect(isFutureMonth("2026-11-01", "2026-10-31")).toBe(true);
    expect(isFutureMonth("2026-10-01", "2026-10-31")).toBe(false);
    expect(isFutureMonth("2026-09-01", "2026-10-01")).toBe(false);
    expect(isFutureMonth("2027-01-01", "2026-12-31")).toBe(true);
  });
});

describe("shareOf", () => {
  it("always adds up to 100", () => {
    for (const parts of [[1, 1, 1], [1, 1, 1, 1, 1, 1, 1], [333, 333, 334], [5, 3, 2], [1, 2, 4, 8, 16], [99, 1]]) {
      expect(shareOf(parts).reduce((a, b) => a + b, 0), parts.join(",")).toBe(100);
    }
  });

  it("gives the bigger remainder the extra point", () => {
    expect(shareOf([1, 1, 1])).toEqual([34, 33, 33]);
    expect(shareOf([50, 30, 20])).toEqual([50, 30, 20]);
  });

  it("keeps order and handles nothing to share", () => {
    expect(shareOf([])).toEqual([]);
    expect(shareOf([0, 0])).toEqual([0, 0]);
    expect(shareOf([0, 10])).toEqual([0, 100]);
  });
});
