import { describe, expect, it } from "vitest";
import { dueStatus } from "../src/complaints/due";

// 10:00 IST on Mon 19 Oct 2026
const now = new Date("2026-10-19T04:30:00Z");
const inHours = (h: number) => new Date(now.getTime() + h * 3_600_000);

describe("dueStatus", () => {
  it("says fixed or closed once the work is done, however late", () => {
    expect(dueStatus(inHours(-50), "resolved", now)).toMatchObject({ state: "done", label: "Fixed", detail: { kind: "done", closed: false } });
    expect(dueStatus(inHours(-50), "closed", now)).toMatchObject({ state: "done", label: "Closed", detail: { kind: "done", closed: true } });
  });

  it("counts how late an open complaint is", () => {
    expect(dueStatus(inHours(-3), "assigned", now)).toMatchObject({ state: "overdue", label: "Overdue by 3 hours", detail: { kind: "overdue", hours: 3, days: 0 } });
    expect(dueStatus(inHours(-1), "open", now).label).toBe("Overdue by 1 hour");
    expect(dueStatus(inHours(-72), "in_progress", now).label).toBe("Overdue by 3 days");
  });

  it("flags complaints due within six hours", () => {
    expect(dueStatus(inHours(4), "open", now)).toMatchObject({ state: "due_soon", label: "Due today, 2:00 pm", detail: { kind: "today", time: "2:00 pm" } });
  });

  it("uses today, tomorrow and then a date, in India time", () => {
    expect(dueStatus(inHours(10), "open", now)).toMatchObject({ state: "on_track", label: "Due today, 8:00 pm", detail: { kind: "today", time: "8:00 pm" } });
    expect(dueStatus(inHours(24), "open", now).label).toBe("Due tomorrow, 10:00 am");
    expect(dueStatus(inHours(72), "open", now).label).toBe("Expected by Thu, 22 Oct");
  });

  it("also returns the numbers, so a screen can write the sentence in any language", () => {
    expect(dueStatus(inHours(-1), "open", now).detail).toEqual({ kind: "overdue", hours: 1, days: 0 });
    expect(dueStatus(inHours(-0.2), "open", now).detail).toEqual({ kind: "overdue", hours: 0, days: 0 });
    expect(dueStatus(inHours(-72), "in_progress", now).detail).toEqual({ kind: "overdue", hours: 0, days: 3 });
    expect(dueStatus(inHours(24), "open", now).detail).toEqual({ kind: "tomorrow", time: "10:00 am" });
    const d = dueStatus(inHours(72), "open", now).detail;
    expect(d.kind).toBe("date");
    if (d.kind === "date") expect(d.at.getTime()).toBe(inHours(72).getTime());
  });

  it("copes with no due date", () => {
    expect(dueStatus(null, "open", now)).toMatchObject({ state: "on_track", label: "", detail: { kind: "none" } });
  });
});
