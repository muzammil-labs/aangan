import { describe, expect, it } from "vitest";
import { parseCsv } from "../src/import/csv";

describe("parseCsv", () => {
  it("handles quotes, commas and newlines inside quotes, CRLF and a BOM", () => {
    const text = '﻿name,note\r\n"Kumar, Ravi","said ""hi""\nthere"\r\nAsha,\r\n\r\n';
    expect(parseCsv(text)).toEqual([
      ["name", "note"],
      ["Kumar, Ravi", 'said "hi"\nthere'],
      ["Asha", ""],
    ]);
  });

  it("returns nothing for an empty file", () => {
    expect(parseCsv("")).toEqual([]);
  });
});
