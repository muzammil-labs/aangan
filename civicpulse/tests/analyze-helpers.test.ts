import { describe, expect, it } from "vitest";
import {
  type ExistingReport,
  dedupeUrgency,
  departmentFor,
  extractSources,
  findDuplicates,
  haversine,
  officialUrlFor,
  parseAssessment,
  parseModelJson,
  parseUrgency,
} from "../lib/analyze-helpers";

// Banjara Hills, Hyderabad
const LAT = 17.4126;
const LON = 78.4482;
// One degree of latitude with R = 6371 km
const METERS_PER_DEG_LAT = 111194.93;

function report(overrides: Partial<ExistingReport>): ExistingReport {
  return { id: "r1", lat: LAT, lon: LON, category: "pothole", createdAt: "2026-01-01T00:00:00.000Z", ...overrides };
}

describe("haversine", () => {
  it("is zero for the same point", () => {
    expect(haversine(LAT, LON, LAT, LON)).toBe(0);
  });

  it("measures one degree of latitude", () => {
    expect(haversine(0, 0, 1, 0)).toBeCloseTo(METERS_PER_DEG_LAT, 0);
  });

  it("is symmetric", () => {
    expect(haversine(LAT, LON, 19.076, 72.8777)).toBeCloseTo(haversine(19.076, 72.8777, LAT, LON), 6);
  });
});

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

describe("findDuplicates", () => {
  it("returns same-category reports within 100 m with rounded distance", () => {
    const near = report({ id: "near", lat: LAT + 50 / METERS_PER_DEG_LAT });
    const [dup] = findDuplicates([near], LAT, LON, "pothole");
    expect(dup.id).toBe("near");
    expect(dup.distanceMeters).toBe(50);
  });

  it("excludes reports just beyond 100 m", () => {
    const far = report({ lat: LAT + 101 / METERS_PER_DEG_LAT });
    expect(findDuplicates([far], LAT, LON, "pothole")).toEqual([]);
  });

  it("excludes nearby reports of a different category", () => {
    expect(findDuplicates([report({ category: "streetlight" })], LAT, LON, "pothole")).toEqual([]);
  });

  it("finds nothing when the reporter has no location", () => {
    expect(findDuplicates([report({})], undefined as unknown as number, undefined as unknown as number, "pothole")).toEqual([]);
  });
});

describe("department routing", () => {
  it.each([
    ["pothole", "Municipal Roads Department", "https://morth.nic.in/"],
    ["water_leakage", "State Water Board", "https://jalshakti-ddws.gov.in/"],
    ["streetlight", "Local Electrical Department", "https://powermin.gov.in/"],
    ["waste_management", "Municipal Sanitation", "https://sbm.gov.in/"],
    ["other", "General Municipal Corporation", "https://mohua.gov.in/"],
  ])("routes %s to %s", (category, department, url) => {
    expect(departmentFor(category)).toBe(department);
    expect(officialUrlFor(department)).toBe(url);
  });

  it("falls back for unknown categories", () => {
    expect(departmentFor("graffiti")).toBe("Municipal Corporation");
    expect(officialUrlFor("Municipal Corporation")).toBe("https://www.india.gov.in");
  });
});

describe("dedupeUrgency", () => {
  it("leaves a single assessment untouched", () => {
    const text = "Urgency: 4/5\n\nAssessment: Deep pothole.";
    expect(dedupeUrgency(text)).toBe(text);
  });

  it("keeps only the first block when the model repeats itself", () => {
    const text = "Urgency: 4/5\nAssessment: Deep pothole.\n\nUrgency: 4/5\nAssessment: Deep pothole.";
    expect(dedupeUrgency(text)).toBe("Urgency: 4/5\nAssessment: Deep pothole.");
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

describe("parseAssessment", () => {
  it("extracts resolution time and policy context and cleans the prose", () => {
    const text = [
      "Urgency: 4/5",
      "",
      "Assessment: Severe pothole on an arterial road.",
      "Policy context: GHMC commits to 48-hour pothole repair.",
      "ResolutionTime: 3–5 business days",
    ].join("\n");
    expect(parseAssessment(text)).toEqual({
      assessment: "Urgency: 4/5\n\nSevere pothole on an arterial road.",
      resolutionTimeEstimate: "3–5 business days",
      policyContext: "GHMC commits to 48-hour pothole repair.",
    });
  });

  it("returns nulls when the optional lines are missing", () => {
    expect(parseAssessment("Urgency: 2/5\nMinor issue.")).toEqual({
      assessment: "Urgency: 2/5\nMinor issue.",
      resolutionTimeEstimate: null,
      policyContext: null,
    });
  });
});

describe("parseUrgency", () => {
  it.each([
    ["Urgency: 5/5", 5, "URGENT: Immediate action required."],
    ["Urgency: 4/5", 4, "High priority — action needed within 48 hours."],
    ["Urgency: 3/5", 3, "Moderate priority — schedule within one week."],
    ["Urgency: 1/5", 1, "Routine — address in next maintenance cycle."],
  ])("reads %s", (line, score, tone) => {
    expect(parseUrgency(`${line}\nSome assessment.`)).toEqual({ line, score, tone });
  });

  it("defaults to 3 when no score is present", () => {
    expect(parseUrgency("No score here").score).toBe(3);
    expect(parseUrgency(undefined)).toEqual({
      line: "Urgency: 3/5",
      score: 3,
      tone: "Moderate priority — schedule within one week.",
    });
  });
});
