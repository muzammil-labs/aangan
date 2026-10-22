import { describe, expect, it } from "vitest";
import { pickPublicLocale } from "../lib/i18n-pick";

describe("pickPublicLocale", () => {
  it("prefers a ready language in the cookie", () => {
    expect(pickPublicLocale("te", "en-IN")).toBe("te");
    expect(pickPublicLocale("en", "te-IN,te;q=0.9")).toBe("en");
  });
  it("ignores a cookie for a language without a catalog or junk", () => {
    expect(pickPublicLocale("hi", "te")).toBe("te");
    expect(pickPublicLocale("xx", null)).toBe("en");
  });
  it("reads Accept-Language by quality then order", () => {
    expect(pickPublicLocale(undefined, "te-IN,te;q=0.9,en;q=0.8")).toBe("te");
    expect(pickPublicLocale(undefined, "en-IN,te;q=0.5")).toBe("en");
    expect(pickPublicLocale(undefined, "hi,te;q=0.7")).toBe("te");
    expect(pickPublicLocale(undefined, "te;q=0,en")).toBe("en");
  });
  it("falls back to English", () => {
    expect(pickPublicLocale(undefined, undefined)).toBe("en");
    expect(pickPublicLocale("", "fr-FR,de;q=0.8")).toBe("en");
  });
});
