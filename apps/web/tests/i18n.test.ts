import { describe, expect, it } from "vitest";
import { createT, dirOf, effectiveLocale, type MessageKey } from "../lib/i18n";
import { en } from "../messages/en";
import { te } from "../messages/te";

const keys = (tree: object, prefix = ""): string[] =>
  Object.entries(tree).flatMap(([k, v]) => (typeof v === "string" ? [`${prefix}${k}`] : keys(v as object, `${prefix}${k}.`)));
const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();

describe("translation", () => {
  it("uses the language's string, falls back to English, and fills placeholders", () => {
    expect(createT("te")("nav.complaints")).toBe("ఫిర్యాదులు");
    expect(createT("te")("language.names.en")).toBe("English");
    expect(createT("en")("shell.inboxUnread", { count: 3 })).toBe("Inbox, 3 unread");
    expect(createT("te")("shell.flat", { flat: "B-304" })).toBe("ఫ్లాట్ B-304");
  });

  it("shows English until a language's catalog exists, and Urdu right to left", () => {
    expect(effectiveLocale("te")).toBe("te");
    expect(effectiveLocale("ur")).toBe("en");
    expect(effectiveLocale("xx")).toBe("en");
    expect(dirOf("ur")).toBe("rtl");
    expect(dirOf("te")).toBe("ltr");
  });

  it("has no Telugu keys that English lacks, and keeps every placeholder", () => {
    const enKeys = new Set(keys(en));
    const t = createT("te");
    const e = createT("en");
    for (const key of keys(te) as MessageKey[]) {
      expect(enKeys.has(key), key).toBe(true);
      expect(holes(t(key)), key).toEqual(holes(e(key)));
    }
  });
});
