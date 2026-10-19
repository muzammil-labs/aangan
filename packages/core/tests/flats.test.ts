import { describe, expect, it } from "vitest";
import { FLAT_TEMPLATE_CSV, flatLabel, parseFlatImport } from "../src/import/flats";

describe("flatLabel", () => {
  it("joins block and number, and copes with no block or no flat", () => {
    expect(flatLabel({ number: "101", block: { name: "A" } })).toBe("A-101");
    expect(flatLabel({ number: "101", block: null })).toBe("101");
    expect(flatLabel({ number: "G2" })).toBe("G2");
    expect(flatLabel(null)).toBe("");
  });
});

describe("parseFlatImport", () => {
  it("parses the downloadable template without errors", () => {
    const result = parseFlatImport(FLAT_TEMPLATE_CSV);
    expect(result.errors).toEqual([]);
    expect(result.rows).toEqual([
      { block: "A", number: "101", floor: 1, area_sqft: 1200, bhk: 2, contact_name: "Ravi Kumar", contact_email: "ravi@example.com", contact_phone: "+919876543210", opening_paise: 350000, as_of: "2026-10-01" },
      { block: "A", number: "102", floor: 1, area_sqft: 1450, bhk: 3, opening_paise: -50000, as_of: "2026-10-01" },
      { block: "B", number: "201", floor: 2, area_sqft: 1100, bhk: 2, contact_name: "Ayesha Begum", contact_phone: "+919123456780", opening_paise: 0, as_of: "2026-10-01" },
    ]);
  });

  it("accepts a society's own column names", () => {
    const csv = "Tower,Flat No,Carpet Area,Owner Name,Mobile,Arrears,Balance Date\nT1,G-01,\"1,050 sqft\",Lakshmi,+91 98480 22338,\"₹12,000\",31/03/2026";
    const { rows, errors } = parseFlatImport(csv);
    expect(errors).toEqual([]);
    expect(rows[0]).toMatchObject({ block: "T1", number: "G-01", area_sqft: 1050, contact_phone: "+919848022338", opening_paise: 1200000, as_of: "2026-03-31" });
  });

  it("reports every problem on a line, with line numbers, and keeps the good rows", () => {
    const csv = "block,flat,area_sqft,owner_email,opening_due,as_of\nA,101,1200,ok@x.com,100,2026-10-01\n,102,ten,not-an-email,abc,31/02/2026\nA,101,900,,,";
    const { rows, errors } = parseFlatImport(csv);
    expect(rows).toHaveLength(1);
    expect(errors).toHaveLength(2);
    expect(errors[0].line).toBe(3);
    expect(errors[0].message).toMatch(/block is missing/);
    expect(errors[0].message).toMatch(/area/);
    expect(errors[0].message).toMatch(/isn't a valid email/);
    expect(errors[0].message).toMatch(/isn't an amount/);
    expect(errors[0].message).toMatch(/date/);
    expect(errors[1]).toEqual({ line: 4, message: "duplicate of line 2 (same block and flat)" });
  });

  it("needs block and flat columns", () => {
    expect(parseFlatImport("name,email\nA,b@c.com").errors[0].message).toMatch(/block\/tower column/);
  });

  it("warns when an opening due has no date", () => {
    const { rows, warnings } = parseFlatImport("block,flat,opening_due\nA,1,500");
    expect(rows).toHaveLength(1);
    expect(warnings[0].message).toMatch(/today's date/);
  });

  it("refuses files over the row limit", () => {
    const csv = "block,flat\n" + Array.from({ length: 11 }, (_, i) => `A,${i}`).join("\n");
    expect(parseFlatImport(csv, 10).errors[0].message).toMatch(/Too many rows/);
  });
});
