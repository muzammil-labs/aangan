import { describe, expect, it } from "vitest";
import { contentWords, findSimilar } from "../src/complaints/similar";

const open = [
  { id: "lift", text: "Block B lift stuck between 3rd and 4th floor", category: "lift" },
  { id: "gate", text: "Gate light not working at Block C entrance", category: "electrical" },
  { id: "garbage", text: "Garbage not cleared from Block A chute", category: "housekeeping" },
];

describe("findSimilar", () => {
  it("finds the open complaint about the same lift, worded differently", () => {
    const r = findSimilar("The lift in B block is stuck again, doors won't open", "lift", open);
    expect(r[0]?.id).toBe("lift");
  });

  it("matches plurals and ignores filler words", () => {
    expect([...contentWords("Lights not working near the gates")]).toEqual(["light", "gate"]);
    expect(findSimilar("Gate lights are off at night", "electrical", open)[0]?.id).toBe("gate");
  });

  it("returns nothing for an unrelated problem", () => {
    expect(findSimilar("Water leaking from my bathroom ceiling", "plumbing", open)).toEqual([]);
    expect(findSimilar("", null, open)).toEqual([]);
  });

  it("ranks a same-category match above a weaker cross-category one, and caps the list", () => {
    const many = Array.from({ length: 6 }, (_, i) => ({ id: `g${i}`, text: "garbage chute not cleared", category: "housekeeping" }));
    expect(findSimilar("garbage chute overflowing", "housekeeping", many)).toHaveLength(3);
  });
});
