import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as catalogModule from "../../../scripts/lib/i18n-catalog.mjs";

// The toolkit is plain JavaScript (scripts/lib), shared with the command line, so its results are untyped here.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { exportCsv, hashOf, importCsv, loadCatalog, parseCsv, statusOf, summary } = catalogModule as any;

// The Telugu reviewer's toolkit (milestone 7): the catalogs read as they are, a spreadsheet out and in, and an honest
// count of what has been reviewed. Everything here runs on a temporary copy of two small catalogs.

let dir: string;
const write = (name: string, text: string) => {
  fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
  fs.writeFileSync(path.join(dir, name), text);
};
const read = (name: string) => fs.readFileSync(path.join(dir, name), "utf8");

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "aangan-i18n-"));
  write("en.ts", `import { partEn } from "./parts/part.en";
const core = {
  nav: { home: "Home", complaints: "Complaints" },
  dues: { toPay: "To pay {amount}", note: "Say \\"hello\\", then go" },
};
export const en = { ...core, ...partEn };
export type Messages = typeof en;
`);
  write("te.ts", `import { partTe } from "./parts/part.te";
const core: Catalog = {
  nav: { home: "హోమ్", complaints: "ఫిర్యాదులు" },
  dues: { toPay: "{amount} చెల్లించాలి" },
};
export const te: Catalog = { ...core, ...partTe };
`);
  write("parts/part.en.ts", `export const partEn = { poll: { vote: "Vote", closes: "Closes {date}" } };\n`);
  write("parts/part.te.ts", `export const partTe = { poll: { vote: "ఓటు వేయండి", closes: "{date}న ముగుస్తుంది" } };\n`);
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

describe("reading the catalogs", () => {
  it("finds every string with its dotted key, across the core file and the part files", () => {
    const en = loadCatalog("en", dir);
    expect([...en.keys()].sort()).toEqual(["dues.note", "dues.toPay", "nav.complaints", "nav.home", "poll.closes", "poll.vote"]);
    expect(en.get("dues.note").value).toBe('Say "hello", then go');
    expect(loadCatalog("te", dir).get("poll.vote").value).toBe("ఓటు వేయండి");
  });

  it("refuses a key defined in two files, which would hide one of them", () => {
    write("parts/part.te.ts", `export const partTe = { nav: { home: "హోమ్ 2" } };\n`);
    expect(() => loadCatalog("te", dir)).toThrow(/defines "nav.home" twice/);
  });

  it("reads the real catalogs the app ships (no duplicates, English and Telugu in step)", () => {
    const real = path.resolve(__dirname, "../messages");
    const en = loadCatalog("en", real);
    const te = loadCatalog("te", real);
    expect(en.size).toBeGreaterThan(500);
    expect([...en.keys()].filter((k) => !te.has(k))).toEqual([]);
  });
});

describe("status", () => {
  it("counts a string as draft until it is reviewed, and as missing when Telugu has none", () => {
    const rows = statusOf(dir);
    expect(rows.find((r: { key: string }) => r.key === "dues.note").status).toBe("missing");
    expect(rows.find((r: { key: string }) => r.key === "nav.home").status).toBe("draft");
    const s = summary(rows);
    expect(s).toMatchObject({ total: 6, reviewed: 0, draft: 5, missing: 1 });
    expect(s.groups.nav).toEqual({ total: 2, reviewed: 0, draft: 2, missing: 0 });
  });
});

describe("the spreadsheet", () => {
  it("round-trips with a byte-order mark, commas, quotes and Telugu intact", () => {
    const csv = exportCsv(dir);
    expect(csv.startsWith("﻿")).toBe(true);
    const table = parseCsv(csv);
    expect(table[0]).toEqual(["key", "english", "telugu", "current", "review", "notes"]);
    const note = table.find((r: string[]) => r[0] === "dues.note");
    expect(note[1]).toBe('Say "hello", then go');
    expect(table.find((r: string[]) => r[0] === "poll.vote")[2]).toBe("ఓటు వేయండి");
  });

  it("parses newlines inside quoted cells and blank lines", () => {
    expect(parseCsv('a,b\r\n"x\ny","he said ""hi"""\r\n\r\n')).toEqual([["a", "b"], ["x\ny", 'he said "hi"']]);
  });
});

describe("import", () => {
  const sheet = (rows: string[][]) => "key,english,telugu,current,review,notes\n" + rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");

  it("writes the reviewer's Telugu into the right file and records who reviewed it and when", () => {
    const r = importCsv(sheet([["poll.vote", "Vote", "ఓటు వేయండి సర్", "draft", "", ""], ["nav.home", "Home", "హోమ్", "draft", "ok", ""]]), { reviewer: "Lakshmi Rao", date: "2026-10-25", dir });
    expect(r.changed).toEqual(["poll.vote"]);
    expect(r.reviewed.sort()).toEqual(["nav.home", "poll.vote"]);
    expect(read("parts/part.te.ts")).toContain('vote: "ఓటు వేయండి సర్"');
    expect(read("te.ts")).toContain('home: "హోమ్"'); // untouched text, untouched file contents
    const rec = JSON.parse(read("te.reviewed.json"));
    expect(rec.keys["nav.home"]).toEqual({ by: "Lakshmi Rao", at: "2026-10-25", hash: hashOf("హోమ్") });
    expect(summary(statusOf(dir)).reviewed).toBe(2);
  });

  it("leaves rows the reviewer didn't mark as drafts", () => {
    const r = importCsv(sheet([["nav.complaints", "Complaints", "ఫిర్యాదులు", "draft", "", ""]]), { reviewer: "A", date: "2026-10-25", dir });
    expect(r.untouched).toBe(1);
    expect(r.reviewed).toEqual([]);
    expect(summary(statusOf(dir)).reviewed).toBe(0);
  });

  it("rejects a row that changes the placeholders, and a row with no Telugu", () => {
    const r = importCsv(sheet([["dues.toPay", "To pay {amount}", "{sum} చెల్లించాలి", "draft", "ok", ""], ["nav.home", "Home", "", "draft", "ok", ""]]), { reviewer: "A", date: "2026-10-25", dir });
    expect(r.rejected.map((x: { key: string }) => x.key).sort()).toEqual(["dues.toPay", "nav.home"]);
    expect(r.reviewed).toEqual([]);
    expect(read("te.ts")).toContain('toPay: "{amount} చెల్లించాలి"');
  });

  it("rejects a key that has no Telugu string to replace, and reports keys it doesn't know", () => {
    const r = importCsv(sheet([["dues.note", "x", "కొత్తది", "missing", "ok", ""], ["no.such", "x", "y", "", "ok", ""]]), { reviewer: "A", date: "2026-10-25", dir });
    expect(r.rejected[0].key).toBe("dues.note");
    expect(r.unknown).toEqual(["no.such"]);
  });

  it("needs a reviewer's name and the exported columns", () => {
    expect(() => importCsv(sheet([]), { reviewer: "", date: "2026-10-25", dir })).toThrow(/who reviewed/);
    expect(() => importCsv("a,b\n1,2", { reviewer: "A", date: "2026-10-25", dir })).toThrow(/key and telugu/);
  });

  it("writes nothing on a dry run", () => {
    const before = read("parts/part.te.ts");
    const r = importCsv(sheet([["poll.vote", "Vote", "మార్చినది", "draft", "", ""]]), { reviewer: "A", date: "2026-10-25", dir, write: false });
    expect(r.changed).toEqual(["poll.vote"]);
    expect(read("parts/part.te.ts")).toBe(before);
    expect(fs.existsSync(path.join(dir, "te.reviewed.json"))).toBe(false);
  });

  it("stops counting a string as reviewed once its Telugu is edited afterwards", () => {
    importCsv(sheet([["nav.home", "Home", "హోమ్", "draft", "ok", ""]]), { reviewer: "A", date: "2026-10-25", dir });
    expect(statusOf(dir).find((r: { key: string }) => r.key === "nav.home").status).toBe("reviewed");
    write("te.ts", read("te.ts").replace('home: "హోమ్"', 'home: "ఇల్లు"'));
    const row = statusOf(dir).find((r: { key: string }) => r.key === "nav.home");
    expect(row.status).toBe("changed-since-review");
    expect(summary(statusOf(dir))).toMatchObject({ reviewed: 0, changedSinceReview: 1 });
  });
});
