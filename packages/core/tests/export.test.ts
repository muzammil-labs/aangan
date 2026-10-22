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
  it("keeps a negative amount written as text a number, but not anything that could be a formula", () => {
    expect(csvCell("-12.00")).toBe("-12.00");
    expect(csvCell("-1+2")).toBe("'-1+2");
    expect(csvCell("-12.00x")).toBe("'-12.00x");
    expect(csvCell("@SUM(A1)")).toBe("'@SUM(A1)");
  });
  it("writes empty for null and joins rows with CRLF behind a BOM", () => {
    expect(toCsv([["Flat", "Due"], ["A-101", null], ["B-2", 4125]])).toBe("﻿Flat,Due\r\nA-101,\r\nB-2,4125\r\n");
  });
});
