import { describe, expect, it } from "vitest";
import { amcState } from "@aangan/core";
import { EMERGENCY_KINDS, emergencyKindLabel } from "../lib/emergency";
import { createT } from "../lib/i18n";
import { amcText, VENDOR_CATEGORIES, vendorCategoryLabel } from "../lib/vendors";

const en = createT("en");
const te = createT("te");

describe("contract status text", () => {
  const today = "2026-10-21";

  it("says how long is left, when it ends today, and how long ago it ended", () => {
    expect(amcText(en, amcState("2026-11-01", today), "1 Nov 2026")).toBe("Ends in 11 days");
    expect(amcText(en, amcState("2026-10-21", today), "21 Oct 2026")).toBe("Ends today");
    expect(amcText(en, amcState("2026-10-18", today), "18 Oct 2026")).toBe("Ended 3 days ago");
    expect(amcText(en, amcState("2027-03-31", today), "31 Mar 2027")).toBe("Runs until 31 Mar 2027");
    expect(amcText(en, amcState(null, today), "")).toBe("No contract");
  });

  it("has Telugu for the states", () => {
    expect(amcText(te, amcState("2026-11-01", today), "")).toBe("11 రోజుల్లో ముగుస్తుంది");
    expect(amcText(te, amcState(null, today), "")).toBe("కాంట్రాక్టు లేదు");
  });
});

describe("labels", () => {
  // Names that are the same in both languages.
  const SAME = new Set(["CCTV"]);

  it("names every vendor service and emergency kind in English and Telugu, never as a raw key", () => {
    for (const c of VENDOR_CATEGORIES) {
      const label = vendorCategoryLabel(en, c);
      expect(label).not.toMatch(/^vendors\./);
      if (!SAME.has(label)) expect(vendorCategoryLabel(te, c), c).not.toBe(label);
    }
    for (const k of EMERGENCY_KINDS) {
      expect(emergencyKindLabel(en, k)).not.toMatch(/^emergency\./);
      expect(emergencyKindLabel(te, k), k).not.toBe(emergencyKindLabel(en, k));
    }
  });

  it("shows an unknown value as it is rather than failing", () => {
    expect(vendorCategoryLabel(en, "boats")).toBe("boats");
    expect(emergencyKindLabel(en, "boats")).toBe("boats");
  });
});
