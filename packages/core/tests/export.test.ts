import { describe, expect, it } from "vitest";
import { csvCell, toCsv } from "../src/export/csv";

describe("csv export", () => {
  it("quotes commas, quotes and newlines", () => {
    expect(csvCell("Rao, K")).toBe('"Rao, K"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("a\nb")).toBe('"a\nb"');
  });
  it("defuses spreadsheet formulas in text but leaves numbers alone", () => {
    expect(csvCell("=HYPERLINK(\"x\")")).toBe('"\'=HYPERLINK(""x"")"');
    expect(csvCell("+91 98765")).toBe("'+91 98765");
    expect(csvCell(-250)).toBe("-250");
  });
  it("writes empty for null and joins rows with CRLF behind a BOM", () => {
    expect(toCsv([["Flat", "Due"], ["A-101", null], ["B-2", 4125]])).toBe("﻿Flat,Due\r\nA-101,\r\nB-2,4125\r\n");
  });
});
