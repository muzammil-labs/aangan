import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDeflateRaw, inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { crc32, zipStream, type Deflater } from "../src/export/zip";

// The streaming zip writer (used by the society export): files written as they are produced, with their checksums and
// sizes after the data. It must read back with a hand-written parser AND with the real `unzip` tool.

// Same shape as the server's deflater (apps/web/lib/export-deflate.ts): a source error must come out of the compressed
// stream (`.pipe()` would drop it and leave the output hanging), and stopping early must release the compressor.
const deflate: Deflater = async function* (source) {
  const out = createDeflateRaw();
  const feed = (async () => {
    try {
      for await (const chunk of source) if (!out.write(chunk)) await once(out, "drain");
      out.end();
    } catch (e) {
      out.destroy(e as Error);
    }
  })();
  try {
    for await (const chunk of out) yield chunk as Uint8Array;
  } finally {
    out.destroy();
  }
  await feed;
};
const enc = new TextEncoder();

async function collect(it: AsyncIterable<Uint8Array>): Promise<Buffer> {
  const parts: Buffer[] = [];
  for await (const c of it) parts.push(Buffer.from(c));
  return Buffer.concat(parts);
}

type Parsed = { name: string; method: number; flags: number; crc: number; packed: number; size: number; data: Buffer }[];

/** Reads a zip the way an extractor does: from the central directory at the end, then each local entry's data. */
function parse(zip: Buffer): Parsed {
  const eocd = zip.length - 22;
  expect(zip.readUInt32LE(eocd)).toBe(0x06054b50);
  const count = zip.readUInt16LE(eocd + 10);
  let at = zip.readUInt32LE(eocd + 16);
  const out: Parsed = [];
  for (let i = 0; i < count; i++) {
    expect(zip.readUInt32LE(at)).toBe(0x02014b50);
    const flags = zip.readUInt16LE(at + 8);
    const method = zip.readUInt16LE(at + 10);
    const crc = zip.readUInt32LE(at + 16);
    const packed = zip.readUInt32LE(at + 20);
    const size = zip.readUInt32LE(at + 24);
    const nameLen = zip.readUInt16LE(at + 28);
    const local = zip.readUInt32LE(at + 42);
    const name = zip.subarray(at + 46, at + 46 + nameLen).toString("utf8");
    expect(zip.readUInt32LE(local)).toBe(0x04034b50);
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const raw = zip.subarray(start, start + packed);
    // The data descriptor right after the data repeats the checksum and sizes.
    expect(zip.readUInt32LE(start + packed)).toBe(0x08074b50);
    expect(zip.readUInt32LE(start + packed + 4)).toBe(crc);
    expect(zip.readUInt32LE(start + packed + 8)).toBe(packed);
    expect(zip.readUInt32LE(start + packed + 12)).toBe(size);
    out.push({ name, method, flags, crc, packed, size, data: method === 8 ? inflateRawSync(raw) : Buffer.from(raw) });
    at += 46 + nameLen;
  }
  return out;
}

async function* pieces(...parts: string[]): AsyncGenerator<Uint8Array> {
  for (const p of parts) yield enc.encode(p);
}

describe("zipStream", () => {
  it("stores files written in several chunks, and records the right size and checksum for each", async () => {
    const zip = await collect(zipStream([
      { name: "a.csv", chunks: pieces("id,n\r\n", "1,one\r\n", "2,two\r\n") },
      { name: "b.txt", chunks: [enc.encode("hello")] },
    ]));
    const files = parse(zip);
    expect(files.map((f) => f.name)).toEqual(["a.csv", "b.txt"]);
    expect(files[0]!.data.toString()).toBe("id,n\r\n1,one\r\n2,two\r\n");
    expect(files[1]!.data.toString()).toBe("hello");
    expect(files[0]!.method).toBe(0);
    expect(files[0]!.flags & 0x0008).toBe(0x0008); // sizes follow the data
    expect(files[0]!.flags & 0x0800).toBe(0x0800); // UTF-8 names
    expect(files[1]!.crc).toBe(crc32(enc.encode("hello")));
    expect(files[1]!.packed).toBe(files[1]!.size);
  });

  it("compresses with the deflater it is given, and the data comes back identical and smaller", async () => {
    const row = "p1,u1,275050,2750.50,upi,2026-10-22\r\n";
    const text = "payment_id,unit_id,amount_paise,amount_inr,method,received_on\r\n" + row.repeat(5000);
    const zip = await collect(zipStream([{ name: "payments.csv", chunks: pieces(text.slice(0, 40_000), text.slice(40_000)) }], { deflate }));
    const [file] = parse(zip);
    expect(file!.method).toBe(8);
    expect(file!.data.toString()).toBe(text);
    expect(file!.size).toBe(Buffer.byteLength(text));
    expect(file!.packed).toBeLessThan(file!.size / 10);
    expect(file!.crc).toBe(crc32(enc.encode(text)));
  });

  it("writes an empty file, and a Telugu file name as UTF-8", async () => {
    const zip = await collect(zipStream([{ name: "empty.csv", chunks: [] }, { name: "తెలుగు.txt", chunks: [enc.encode("x")] }], { deflate }));
    const files = parse(zip);
    expect(files.map((f) => f.name)).toEqual(["empty.csv", "తెలుగు.txt"]);
    expect(files[0]!.size).toBe(0);
    expect(files[0]!.data.length).toBe(0);
  });

  it("is read back by the real unzip tool, stored and deflated", async () => {
    for (const opts of [{}, { deflate }]) {
      const body = "id,name\r\n" + "1,Ravi Kumar\r\n".repeat(3000);
      const zip = await collect(zipStream([{ name: "README.txt", chunks: pieces("hi") }, { name: "members.csv", chunks: pieces(body) }], opts));
      const dir = mkdtempSync(join(tmpdir(), "zip-stream-"));
      const path = join(dir, "x.zip");
      writeFileSync(path, zip);
      expect(execFileSync("unzip", ["-tq", path]).toString()).toMatch(/No errors detected/);
      execFileSync("unzip", ["-q", path, "-d", join(dir, "o")]);
      expect(readFileSync(join(dir, "o", "members.csv"), "utf8")).toBe(body);
    }
  });

  it("refuses bad or repeated names", async () => {
    await expect(collect(zipStream([{ name: "../x", chunks: [] }]))).rejects.toThrow(/bad zip entry name/);
    await expect(collect(zipStream([{ name: "/x", chunks: [] }]))).rejects.toThrow(/bad zip entry name/);
    await expect(collect(zipStream([{ name: "a", chunks: [] }, { name: "a", chunks: [] }]))).rejects.toThrow(/bad zip entry name/);
  });

  it("stops with the error when a file's data fails mid-way, so no complete-looking archive is produced", async () => {
    async function* broken(): AsyncGenerator<Uint8Array> {
      yield enc.encode("some rows\r\n");
      throw new Error("row count changed while reading");
    }
    for (const opts of [{}, { deflate }]) {
      const out: Uint8Array[] = [];
      await expect((async () => { for await (const c of zipStream([{ name: "a.csv", chunks: broken() }], opts)) out.push(c); })()).rejects.toThrow(/row count changed/);
      // No central directory or end record was written.
      const all = Buffer.concat(out.map((c) => Buffer.from(c)));
      expect(all.includes(Buffer.from([0x50, 0x4b, 0x05, 0x06]))).toBe(false);
    }
  });
});
