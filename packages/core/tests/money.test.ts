import { describe, expect, it } from "vitest";
import { formatRupees, parseRupeesToPaise } from "../src/money";

describe("parseRupeesToPaise", () => {
  it.each([
    ["3500", 350000],
    ["3,500", 350000],
    ["₹3,500.50", 350050],
    ["Rs. 1,25,000", 12500000],
    ["-500", -50000],
    ["(1,200)", -120000],
    ["0", 0],
    ["10.5", 1050],
  ])("%s → %d paise", (input, paise) => {
    expect(parseRupeesToPaise(input)).toBe(paise);
  });

  it("returns null for empty input", () => {
    expect(parseRupeesToPaise("  ")).toBeNull();
  });

  it.each(["abc", "1.234", "12,34,56,78,90,12,345", "₹", "--5"])("rejects %s", (input) => {
    expect(() => parseRupeesToPaise(input)).toThrow();
  });

  it("never loses paise to floating point", () => {
    expect(parseRupeesToPaise("0.29")).toBe(29);
    expect(parseRupeesToPaise("1.10")).toBe(110);
  });
});

describe("formatRupees", () => {
  it("uses Indian grouping and shows paise only when needed", () => {
    expect(formatRupees(12500000)).toBe("₹1,25,000");
    expect(formatRupees(350050)).toBe("₹3,500.50");
    expect(formatRupees(-50000)).toBe("-₹500");
  });
});
