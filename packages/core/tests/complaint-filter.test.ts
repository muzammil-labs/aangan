import { describe, expect, it } from "vitest";
import { filterComplaints, matchesSearch, parseFilter } from "../src/complaints/filter";

const now = new Date("2026-10-20T12:00:00Z");
const rows = [
  { number: 1, title: "Kitchen sink pipe leaking", status: "in_progress", sla_due_at: "2026-10-21T00:00:00Z", place: "Flat B-304" },
  { number: 2, title: "Block B lift stuck", status: "assigned", sla_due_at: "2026-10-19T00:00:00Z", place: "Common area" },
  { number: 6, title: "Garbage not cleared", status: "resolved", sla_due_at: "2026-10-19T00:00:00Z", place: "Common area" },
  { number: 12, title: "Low water pressure", status: "closed", sla_due_at: null, place: "Flat B-304" },
];

describe("complaint filters", () => {
  it("counts each filter and returns the chosen one", () => {
    const { rows: out, counts } = filterComplaints(rows, { filter: "overdue", now });
    expect(out.map((r) => r.number)).toEqual([2]);
    expect(counts).toEqual({ all: 4, open: 2, overdue: 1, fixed: 1, closed: 1 });
  });

  it("searches by number, title and place, and counts within the search", () => {
    expect(matchesSearch(rows[3]!, "#12")).toBe(true);
    expect(matchesSearch(rows[0]!, "1")).toBe(true);
    expect(matchesSearch(rows[3]!, "1")).toBe(false);
    const { rows: out, counts } = filterComplaints(rows, { q: "common", now });
    expect(out.map((r) => r.number)).toEqual([2, 6]);
    expect(counts.closed).toBe(0);
  });

  it("treats anything unknown as all", () => {
    expect(parseFilter("overdue")).toBe("overdue");
    expect(parseFilter("drop table")).toBe("all");
    expect(parseFilter(undefined)).toBe("all");
  });
});
