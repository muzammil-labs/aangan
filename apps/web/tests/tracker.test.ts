import { describe, expect, it } from "vitest";
import { trackerState } from "../lib/tracker";

const base = { staffName: "Suresh", etaAt: null, fixedByStaff: false };

describe("trackerState", () => {
  it("waits for the committee until someone is assigned", () => {
    expect(trackerState({ ...base, status: "open", staffName: null })).toMatchObject({ current: 1, line: "tracker.waiting" });
    expect(trackerState({ ...base, status: "assigned" })).toMatchObject({ current: 2, line: "tracker.assignedTo", vars: { name: "Suresh" } });
  });

  it("shows the arrival time, and says so plainly when it has passed", () => {
    const now = new Date("2026-10-21T12:00:00Z");
    const soon = trackerState({ ...base, status: "in_progress", etaAt: "2026-10-21T13:00:00Z", now }); // 6:30 pm in India
    expect(soon).toMatchObject({ current: 3, line: "tracker.arriving", vars: { name: "Suresh", time: "6:30 pm" } });
    const late = trackerState({ ...base, status: "in_progress", etaAt: "2026-10-21T11:30:00Z", now });
    expect(late.line).toBe("tracker.late");
  });

  it("asks the resident to confirm once fixed, naming the staff member when they closed it from their link", () => {
    expect(trackerState({ ...base, status: "resolved", fixedByStaff: true })).toMatchObject({ current: 4, line: "tracker.fixedBy" });
    expect(trackerState({ ...base, status: "resolved" })).toMatchObject({ current: 4, line: "tracker.fixedCommittee" });
    expect(trackerState({ ...base, status: "closed" })).toMatchObject({ current: 5, line: "tracker.closed" });
  });

  it("covers work started by the committee with nobody assigned", () => {
    expect(trackerState({ ...base, status: "in_progress", staffName: null })).toMatchObject({ current: 3, line: "tracker.inProgress" });
  });
});
