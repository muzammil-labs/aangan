import { describe, expect, it } from "vitest";
import { categorise, suggestTitle } from "../src/complaints/categorise";

describe("categorise", () => {
  it.each([
    ["Kitchen tap is leaking since morning", "plumbing"],
    ["Toilet flush not working", "plumbing"],
    ["Lift in Tower B stuck on 4th floor", "lift"],
    ["No water in our flat since 6am", "water_supply"],
    ["Pani nahi aa raha", "water_supply"],
    ["Corridor light not working", "electrical"],
    ["Bijli nahi hai", "electrical"],
    ["Garbage not collected for 2 days, bad smell", "housekeeping"],
    ["Stranger roaming near gate at night", "security"],
    ["Someone parked in my slot again", "parking"],
    ["Cockroaches everywhere in the basement", "pest_control"],
    ["Big crack in the bedroom wall", "civil"],
    ["Loud music from 302 after midnight", "noise"],
    ["Lawn grass not cut", "garden"],
    ["Please call me", "other"],
  ])("%s → %s", (text, key) => {
    expect(categorise(text)).toBe(key);
  });
});

describe("suggestTitle", () => {
  it("keeps short first lines and trims long ones at a word", () => {
    expect(suggestTitle("Tap leaking\nsince morning")).toBe("Tap leaking");
    const long = suggestTitle("The water pipe in the common bathroom on the third floor is leaking badly and flooding");
    expect(long.length).toBeLessThanOrEqual(61);
    expect(long.endsWith("…")).toBe(true);
  });
});
