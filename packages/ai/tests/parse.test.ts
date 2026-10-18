import { describe, expect, it } from "vitest";
import { extractSources, parseModelJson } from "../src/parse";

describe("parseModelJson", () => {
  it("parses plain JSON", () => {
    expect(parseModelJson('{"category":"pothole","confidence":0.9}')).toEqual({ category: "pothole", confidence: 0.9 });
  });

  it("strips markdown code fences", () => {
    expect(parseModelJson('```json\n{"category":"streetlight"}\n```')).toEqual({ category: "streetlight" });
  });

  it("ignores prose around the object", () => {
    expect(parseModelJson('Here you go:\n{"a":{"b":1}}\nHope that helps!')).toEqual({ a: { b: 1 } });
  });

  it("throws on invalid JSON so callers can fall back", () => {
    expect(() => parseModelJson("not json at all")).toThrow();
  });
});

describe("extractSources", () => {
  it("keeps chunks with a URI and defaults the title to the URI", () => {
    expect(
      extractSources([
        { web: { uri: "https://a.gov.in", title: "A" } },
        { web: { uri: "https://b.gov.in" } },
        { web: { title: "no uri" } },
        {},
      ])
    ).toEqual([
      { uri: "https://a.gov.in", title: "A" },
      { uri: "https://b.gov.in", title: "https://b.gov.in" },
    ]);
  });
});
