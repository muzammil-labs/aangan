import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { crc32, zipFiles } from "../src/export/zip";

const has = (cmd: string) => {
  try {
    execFileSync("which", [cmd]);
    return true;
  } catch {
    return false;
  }
};

describe("crc32", () => {
  it("matches the standard check value", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array())).toBe(0);
  });
});

describe("zipFiles", () => {
  const files = [
    { name: "flats.csv", data: "Flat,Owner\r\nA-101,Ravi\r\n" },
    { name: "తెలుగు.csv", data: "నమస్కారం\r\n" },
    { name: "empty.csv", data: "" },
  ];

  it("writes the zip structure: local headers, a central directory and an end record counting every file", () => {
    const z = zipFiles(files, new Date("2026-10-22T10:00:00Z"));
    const v = new DataView(z.buffer);
    expect(v.getUint32(0, true)).toBe(0x04034b50);
    expect(v.getUint16(6, true) & 0x0800).toBe(0x0800); // names flagged as UTF-8
    const end = z.length - 22;
    expect(v.getUint32(end, true)).toBe(0x06054b50);
    expect(v.getUint16(end + 10, true)).toBe(3);
    expect(Buffer.from(z).includes(Buffer.from("తెలుగు.csv", "utf8"))).toBe(true);
  });

  it("is read back intact by the unzip tool (contents byte for byte)", () => {
    if (!has("unzip")) return;
    const dir = mkdtempSync(join(tmpdir(), "zip-test-"));
    const path = join(dir, "export.zip");
    writeFileSync(path, zipFiles(files));
    expect(execFileSync("unzip", ["-tq", path]).toString()).toContain("No errors");
    // How unzip spells non-ASCII names on disk depends on its build and the locale, so match files by content.
    execFileSync("unzip", ["-q", path, "-d", join(dir, "out")]);
    const out = readdirSync(join(dir, "out")).map((n) => readFileSync(join(dir, "out", n), "utf8"));
    expect(out.sort()).toEqual(files.map((f) => f.data).sort());
  });

  it("refuses unsafe or repeated names", () => {
    expect(() => zipFiles([{ name: "../x.csv", data: "" }])).toThrow();
    expect(() => zipFiles([{ name: "/x.csv", data: "" }])).toThrow();
    expect(() => zipFiles([{ name: "a.csv", data: "" }, { name: "a.csv", data: "" }])).toThrow();
  });
});
