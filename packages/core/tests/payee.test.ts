import { describe, expect, it } from "vitest";
import { normaliseVpa, payeeCheck } from "../src/payments/payee";

const society = { vpa: "lakeview@okaxis", names: ["Lakeview Residency", "Lakeview Residency Welfare Association"] };

describe("payeeCheck: with a UPI ID on the screenshot", () => {
  it("matches the society's own ID, ignoring case and stray spaces", () => {
    expect(payeeCheck({ vpa: "lakeview@okaxis", name: "" }, society)).toBe("match");
    expect(payeeCheck({ vpa: "LakeView@OkAxis", name: "" }, society)).toBe("match");
    expect(payeeCheck({ vpa: " lakeview @okaxis ", name: "" }, society)).toBe("match");
  });

  it("warns on any other ID, even one that looks nearly the same", () => {
    expect(payeeCheck({ vpa: "someone@ybl", name: "" }, society)).toBe("mismatch");
    expect(payeeCheck({ vpa: "lakeview@okhdfcbank", name: "" }, society)).toBe("mismatch");
    expect(payeeCheck({ vpa: "lakeview1@okaxis", name: "" }, society)).toBe("mismatch");
    expect(payeeCheck({ vpa: "lakeviews@okaxis", name: "" }, society)).toBe("mismatch");
  });

  it("goes by the ID even when the name matches the society (the ID is what the money went to)", () => {
    expect(payeeCheck({ vpa: "scammer@ybl", name: "LAKEVIEW RESIDENCY" }, society)).toBe("mismatch");
  });

  it("goes by the ID even when the name looks different (banks show registered names)", () => {
    expect(payeeCheck({ vpa: "lakeview@okaxis", name: "SREE HARI ENTERPRISES" }, society)).toBe("match");
  });

  it("can't judge it when the society hasn't saved a UPI ID", () => {
    expect(payeeCheck({ vpa: "lakeview@okaxis", name: "" }, { vpa: null, names: society.names })).toBe("unclear");
  });
});

describe("payeeCheck: with only a name", () => {
  it("matches when the name shares a distinctive word with the society's", () => {
    expect(payeeCheck({ vpa: null, name: "LAKEVIEW RESIDENCY WELFARE ASSOCIATION" }, society)).toBe("match");
    expect(payeeCheck({ vpa: null, name: "Lakeview Apartments Owners Assn" }, society)).toBe("match");
  });

  it("is unclear, never a mismatch, when the name differs", () => {
    expect(payeeCheck({ vpa: null, name: "SREE HARI ENTERPRISES" }, society)).toBe("unclear");
    expect(payeeCheck({ vpa: null, name: "Ravi Kumar" }, society)).toBe("unclear");
  });

  it("doesn't match on words every society shares", () => {
    expect(payeeCheck({ vpa: null, name: "Green Valley Residency Welfare Association" }, society)).toBe("unclear");
  });

  it("is unclear when the screenshot shows no payee at all", () => {
    expect(payeeCheck({ vpa: null, name: "" }, society)).toBe("unclear");
    expect(payeeCheck({ vpa: null, name: "  " }, society)).toBe("unclear");
  });

  it("is unclear when the society's own names have nothing distinctive to compare", () => {
    expect(payeeCheck({ vpa: null, name: "Residency Welfare" }, { vpa: "x@y", names: ["Residency Welfare Association"] })).toBe("unclear");
  });
});

describe("normaliseVpa", () => {
  it("lowercases and removes spaces", () => {
    expect(normaliseVpa("  Lake View@OkAxis ")).toBe("lakeview@okaxis");
  });
});
