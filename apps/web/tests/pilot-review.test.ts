import { describe, expect, it } from "vitest";
import { buildMetrics, lastThirtyDays, periodFrom, type PilotReview } from "@/lib/pilot-review";

const base: PilotReview = {
  period: { from: "2026-11-01", to: "2026-11-30" },
  households: { flats: 100, joined: 70, active_7d: 55 },
  dues: { invoices: 100, paid: 90, paid_on_time: 75 },
  complaints: { raised: 20, fixed: 10, median_days_to_fix: 2.5, fixed_with_after_photo: 9 },
  baseline: { invoices_raised: 300, paid_by_due_date: 150, complaints_raised: 24, median_days_to_fix: 6, period_start: "2026-07-01", period_end: "2026-09-30", source: "committee sheet" },
};
const by = (r: PilotReview) => Object.fromEntries(buildMetrics(r).map((m) => [m.key, m]));

describe("buildMetrics", () => {
  it("compares each figure with its target and baseline", () => {
    const m = by(base);
    expect(m.joined).toMatchObject({ value: "70%", verdict: "met" });
    expect(m.active).toMatchObject({ value: "55%", verdict: "met" });
    expect(m.onTime).toMatchObject({ value: "75%", baseline: "50%", target: "70% (baseline + 20 points)", verdict: "met" });
    expect(m.median).toMatchObject({ value: "2.5 days", baseline: "6 days", target: "3 days (half the baseline)", verdict: "met" });
    expect(m.photo).toMatchObject({ value: "90%", verdict: "met" });
  });

  it("says short when a figure misses its target", () => {
    const m = by({ ...base, households: { flats: 100, joined: 40, active_7d: 10 }, dues: { invoices: 100, paid: 60, paid_on_time: 55 } });
    expect(m.joined.verdict).toBe("short");
    expect(m.active.verdict).toBe("short");
    expect(m.onTime.verdict).toBe("short");
  });

  it("says unknown, not zero, when there is nothing to measure or no baseline", () => {
    const m = by({ ...base, baseline: null, dues: { invoices: 0, paid: 0, paid_on_time: 0 }, complaints: { raised: 0, fixed: 0, median_days_to_fix: null, fixed_with_after_photo: 0 } });
    expect(m.onTime).toMatchObject({ value: "no data yet", baseline: null, verdict: "unknown" });
    expect(m.median).toMatchObject({ value: "no data yet", verdict: "unknown" });
    expect(m.photo.verdict).toBe("unknown");
    expect(by({ ...base, baseline: null }).median.verdict).toBe("unknown");
  });

  it("handles a society with no flats", () => {
    expect(by({ ...base, households: { flats: 0, joined: 0, active_7d: 0 } }).joined.value).toBe("no data yet");
  });
});

describe("periods", () => {
  it("defaults to the last 30 days, today included", () => {
    expect(lastThirtyDays("2026-11-30")).toEqual({ from: "2026-11-01", to: "2026-11-30" });
  });
  it("takes a period from the query, and ignores silly ones", () => {
    expect(periodFrom({ from: "2026-10-01", to: "2026-10-31" }, "2026-11-30")).toEqual({ from: "2026-10-01", to: "2026-10-31" });
    for (const q of [{}, { from: "x", to: "y" }, { from: "2026-11-01", to: "2026-10-01" }, { from: "2020-01-01", to: "2026-11-01" }]) {
      expect(periodFrom(q, "2026-11-30")).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    }
  });
});
