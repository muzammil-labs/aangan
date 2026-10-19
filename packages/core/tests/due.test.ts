import { describe, expect, it } from "vitest";
import { dueStatus } from "../src/complaints/due";

// 10:00 IST on Mon 19 Oct 2026
const now = new Date("2026-10-19T04:30:00Z");
const inHours = (h: number) => new Date(now.getTime() + h * 3_600_000);

describe("dueStatus", () => {
  it("says fixed or closed once the work is done, however late", () => {
    expect(dueStatus(inHours(-50), "resolved", now)).toEqual({ state: "done", label: "Fixed" });
    expect(dueStatus(inHours(-50), "closed", now)).toEqual({ state: "done", label: "Closed" });
  });

  it("counts how late an open complaint is", () => {
    expect(dueStatus(inHours(-3), "assigned", now)).toEqual({ state: "overdue", label: "Overdue by 3 hours" });
    expect(dueStatus(inHours(-1), "open", now).label).toBe("Overdue by 1 hour");
    expect(dueStatus(inHours(-72), "in_progress", now).label).toBe("Overdue by 3 days");
  });

  it("flags complaints due within six hours", () => {
    expect(dueStatus(inHours(4), "open", now)).toEqual({ state: "due_soon", label: "Due today, 2:00 pm" });
  });

  it("uses today, tomorrow and then a date, in India time", () => {
    expect(dueStatus(inHours(10), "open", now)).toEqual({ state: "on_track", label: "Due today, 8:00 pm" });
    expect(dueStatus(inHours(24), "open", now).label).toBe("Due tomorrow, 10:00 am");
    expect(dueStatus(inHours(72), "open", now).label).toBe("Expected by Thu, 22 Oct");
  });

  it("copes with no due date", () => {
    expect(dueStatus(null, "open", now)).toEqual({ state: "on_track", label: "" });
  });
});
