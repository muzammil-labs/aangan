import { describe, expect, it } from "vitest";
import { amenitySlots, dateRange, istInstant, istToday } from "../src/amenities/slots";

describe("amenity slots (India time)", () => {
  it("converts India time to UTC instants", () => {
    expect(istInstant("2026-10-21", "06:00")).toBe("2026-10-21T00:30:00.000Z");
    expect(istInstant("2026-10-21", "00:00")).toBe("2026-10-20T18:30:00.000Z");
  });

  it("builds hourly slots from opening until the last one that fits", () => {
    const s = amenitySlots("2026-10-21", "06:00", "22:00", 60);
    expect(s).toHaveLength(16);
    expect(s[0]).toMatchObject({ label: "6:00 am – 7:00 am", startsAt: "2026-10-21T00:30:00.000Z" });
    expect(s.at(-1)!.label).toBe("9:00 pm – 10:00 pm");
  });

  it("drops a final slot that would overrun closing time, and labels noon and midnight correctly", () => {
    const s = amenitySlots("2026-10-21", "10:00", "13:00", 90);
    expect(s.map((x) => x.label)).toEqual(["10:00 am – 11:30 am", "11:30 am – 1:00 pm"]);
    expect(amenitySlots("2026-10-21", "11:00", "12:00", 60)[0]!.label).toBe("11:00 am – 12:00 pm");
  });

  it("knows today's date in India even when UTC is still the previous day", () => {
    expect(istToday(new Date("2026-10-20T20:00:00Z"))).toBe("2026-10-21");
    expect(istToday(new Date("2026-10-20T10:00:00Z"))).toBe("2026-10-20");
  });

  it("lists consecutive dates across a month end", () => {
    expect(dateRange("2026-10-30", 4)).toEqual(["2026-10-30", "2026-10-31", "2026-11-01", "2026-11-02"]);
  });
});
