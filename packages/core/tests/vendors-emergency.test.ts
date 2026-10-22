import { describe, expect, it } from "vitest";
import { NATIONAL_NUMBERS, normalisePhone, telHref } from "../src/emergency/contacts";
import { amcState, byRenewal, isValidGstin, normaliseGstin } from "../src/vendors/amc";

describe("amcState", () => {
  const today = "2026-10-21";

  it("has nothing to track without an end date", () => {
    expect(amcState(null, today)).toEqual({ state: "none" });
  });

  it("flags contracts ending within 30 days, including the last day itself", () => {
    expect(amcState("2026-11-20", today)).toEqual({ state: "renew_soon", daysLeft: 30 });
    expect(amcState("2026-10-21", today)).toEqual({ state: "renew_soon", daysLeft: 0 });
    expect(amcState("2026-11-21", today)).toEqual({ state: "active", daysLeft: 31 });
  });

  it("expires the day after the end date", () => {
    expect(amcState("2026-10-20", today)).toEqual({ state: "expired", daysAgo: 1 });
  });

  it("counts across a month and a year boundary", () => {
    expect(amcState("2027-01-05", "2026-12-20")).toEqual({ state: "renew_soon", daysLeft: 16 });
  });
});

describe("byRenewal", () => {
  it("puts expired first, then soonest renewals, then running contracts, then vendors without one", () => {
    const vendors = [
      { name: "Garden Co", amc_end: null },
      { name: "Otis", amc_end: "2027-03-31" },
      { name: "Tank Clean", amc_end: "2026-10-01" },
      { name: "Kirloskar DG", amc_end: "2026-11-05" },
      { name: "Fire Safe", amc_end: "2026-10-30" },
      { name: "Alpha Pest", amc_end: null },
    ];
    expect(byRenewal(vendors, "2026-10-21").map((v) => v.name)).toEqual([
      "Tank Clean",
      "Fire Safe",
      "Kirloskar DG",
      "Otis",
      "Alpha Pest",
      "Garden Co",
    ]);
  });

  it("doesn't change the list it's given", () => {
    const vendors = [{ name: "B", amc_end: null }, { name: "A", amc_end: null }];
    byRenewal(vendors, "2026-10-21");
    expect(vendors[0]!.name).toBe("B");
  });
});

describe("GSTIN", () => {
  it("normalises what people type", () => {
    expect(normaliseGstin(" 27aapfu-0939 f1zv ")).toBe("27AAPFU0939F1ZV");
  });

  it("accepts GSTINs whose check character is right", () => {
    expect(isValidGstin("27AAPFU0939F1ZV")).toBe(true);
    expect(isValidGstin("29AAGCB7383J1Z4")).toBe(true);
  });

  it("rejects a wrong check character, a typo in the body, and the wrong shape", () => {
    expect(isValidGstin("27AAPFU0939F1ZW")).toBe(false);
    expect(isValidGstin("27AAPFU0938F1ZV")).toBe(false);
    expect(isValidGstin("27AAPFU0939F1V")).toBe(false);
    expect(isValidGstin("27aapfu0939f1zv")).toBe(false);
    expect(isValidGstin("")).toBe(false);
  });
});

describe("phones", () => {
  it("lists 112 first", () => {
    expect(NATIONAL_NUMBERS[0]).toEqual({ key: "all", phone: "112" });
  });

  it("keeps digits, single spaces and a leading plus", () => {
    expect(normalisePhone(" 040-2345  6789 ")).toBe("040 2345 6789");
    expect(normalisePhone("+91 (98765) 43210")).toBe("+91 98765 43210");
    expect(normalisePhone("108")).toBe("108");
  });

  it("builds a dialable tel: link", () => {
    expect(telHref("040 2345 6789")).toBe("tel:04023456789");
    expect(telHref("+91 98765 43210")).toBe("tel:+919876543210");
  });
});
