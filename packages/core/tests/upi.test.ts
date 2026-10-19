import { describe, expect, it } from "vitest";
import { isValidVpa, normaliseUtr, upiAmount, upiPayLink } from "../src/payments/upi";

describe("upiAmount", () => {
  it("formats paise with exactly two decimals", () => {
    expect(upiAmount(410000)).toBe("4100.00");
    expect(upiAmount(350050)).toBe("3500.50");
    expect(upiAmount(5)).toBe("0.05");
  });
  it("rejects zero, negatives and fractions", () => {
    expect(() => upiAmount(0)).toThrow();
    expect(() => upiAmount(-100)).toThrow();
    expect(() => upiAmount(10.5)).toThrow();
  });
});

describe("upiPayLink", () => {
  it("builds an intent link with payee, amount, currency and the invoice number", () => {
    const link = upiPayLink({ vpa: "lakeview@okaxis", payeeName: "Lakeview Residency", amountPaise: 410000, note: "INV-000001 A-101" });
    expect(link).toBe("upi://pay?pa=lakeview%40okaxis&pn=Lakeview%20Residency&am=4100.00&cu=INR&tn=INV-000001%20A-101");
  });
  it("refuses an invalid UPI ID", () => {
    expect(() => upiPayLink({ vpa: "not a vpa", payeeName: "x", amountPaise: 100, note: "x" })).toThrow();
  });
});

describe("isValidVpa / normaliseUtr", () => {
  it.each(["lakeview@okaxis", "society.assoc-1@hdfcbank", "abc_99@ybl"])("accepts %s", (v) => expect(isValidVpa(v)).toBe(true));
  it.each(["lakeview", "@okaxis", "a b@ok", "x@1"])("rejects %s", (v) => expect(isValidVpa(v)).toBe(false));
  it("normalises UTRs and rejects anything that isn't 12 digits", () => {
    expect(normaliseUtr("4321 1234 5678")).toBe("432112345678");
    expect(normaliseUtr("4321-1234-5678")).toBe("432112345678");
    expect(normaliseUtr("12345")).toBeNull();
    expect(normaliseUtr("43211234567A")).toBeNull();
  });
});
