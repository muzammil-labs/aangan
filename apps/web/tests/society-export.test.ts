import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { zipStream } from "@aangan/core";
import { deflateStream } from "@/lib/export-deflate";
import { EXPORT_TABLES, societyExportEntries, tableCsv, type ExportSource } from "@/lib/society-export";

// The whole-society export (lib/society-export.ts): readable spreadsheets, rupees beside paise, nothing missing.

describe("tableCsv", () => {
  it("follows every paise column with rupees, and flattens nested values", () => {
    const csv = tableCsv([
      { id: "p1", amount_paise: 275050, note: "=cmd()", meta: { via: "upi" } },
      { id: "p2", amount_paise: null, note: null, meta: null },
    ]);
    const [header, first, second] = csv.replace(/^﻿/, "").trim().split("\r\n");
    expect(header).toBe("id,amount_paise,amount_inr,note,meta");
    expect(first).toBe(`p1,275050,2750.50,'=cmd(),"{""via"":""upi""}"`);
    expect(second).toBe("p2,,,,");
  });
});

/** Every export table as a source, from rows given per table (a table with no rows is empty). Rows may arrive in several pages. */
function sources(data: Record<string, Record<string, unknown>[][]>): ExportSource[] {
  return EXPORT_TABLES.map((t) => {
    const pages = data[t.table] ?? [];
    return {
      file: t.file,
      table: t.table,
      count: pages.reduce((n, p) => n + p.length, 0),
      pages: (async function* () { for (const p of pages) yield p; })(),
    };
  });
}

async function zipBytes(src: ExportSource[]): Promise<Buffer> {
  const parts: Buffer[] = [];
  for await (const c of zipStream(societyExportEntries("Lakeview Residency", "2026-10-22", src), { deflate: deflateStream })) parts.push(Buffer.from(c));
  return Buffer.concat(parts);
}

describe("societyExportEntries", () => {
  it("joins pages into one CSV with a single header and one byte-order mark", async () => {
    const zip = await zipBytes(sources({
      payments: [[{ id: "p1", amount_paise: 100 }], [{ id: "p2", amount_paise: 250 }]],
    }));
    const dir = mkdtempSync(join(tmpdir(), "society-export-"));
    writeFileSync(join(dir, "x.zip"), zip);
    execFileSync("unzip", ["-q", join(dir, "x.zip"), "-d", join(dir, "o")]);
    const csv = readFileSync(join(dir, "o", "payments.csv"), "utf8");
    expect(csv).toBe("﻿id,amount_paise,amount_inr\r\np1,100,1.00\r\np2,250,2.50\r\n");
  });

  it("has a README and one CSV per table, empty ones included, that unzip reads back", async () => {
    const zip = await zipBytes(sources({
      units: [[{ id: "u1", number: "101" }]],
      payments: [[{ id: "p1", unit_id: "u1", amount_paise: 100 }]],
      memberships: [[{ id: "m1", unit_id: "u1", profile: { full_name: "Ravi Kumar", email: "ravi@example.com" } }]],
    }));
    const dir = mkdtempSync(join(tmpdir(), "society-export-"));
    const path = join(dir, "x.zip");
    writeFileSync(path, zip);
    const list = execFileSync("unzip", ["-Z1", path]).toString().trim().split("\n");
    expect(list[0]).toBe("README.txt");
    expect(list).toHaveLength(EXPORT_TABLES.length + 1);
    execFileSync("unzip", ["-q", path, "-d", join(dir, "o")]);
    expect(readFileSync(join(dir, "o", "payments.csv"), "utf8")).toContain("p1,u1,100,1.00");
    expect(readFileSync(join(dir, "o", "members.csv"), "utf8")).toContain("m1,u1,Ravi Kumar,ravi@example.com");
    const readme = readFileSync(join(dir, "o", "README.txt"), "utf8");
    expect(readme).toContain("Lakeview Residency");
    expect(readme).toContain("flats.csv  1 row");
    expect(readme).toContain("expenses.csv  0 rows");
  });
});
