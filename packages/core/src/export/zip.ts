// A minimal ZIP writer (stored, no compression) for exports: a handful of CSV files a committee downloads in one go.
// CSV compresses well, but these files are small and "stored" keeps this short, dependency-free and easy to test.
// Format: PKWARE APPNOTE 6.3 (local headers, central directory, end record). UTF-8 names (flag bit 11).

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

/** Adds bytes to a running CRC. Start from `0xffffffff` and finish with `(crc ^ 0xffffffff) >>> 0`; used to stream. */
function crcUpdate(crc: number, bytes: Uint8Array): number {
  let c = crc;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]!) & 0xff]! ^ (c >>> 8);
  return c;
}

export function crc32(bytes: Uint8Array): number {
  return (crcUpdate(0xffffffff, bytes) ^ 0xffffffff) >>> 0;
}

/** DOS date and time for the file entries. */
function dosDateTime(d: Date): { time: number; date: number } {
  const year = Math.max(1980, d.getUTCFullYear());
  return {
    time: (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | Math.floor(d.getUTCSeconds() / 2),
    date: ((year - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate(),
  };
}

export type ZipEntry = { name: string; data: string | Uint8Array };

/** Builds a .zip from files. Names must be unique, relative and without "..". */
export function zipFiles(entries: ZipEntry[], now = new Date()): Uint8Array {
  const enc = new TextEncoder();
  const { time, date } = dosDateTime(now);
  const seen = new Set<string>();
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;

  for (const e of entries) {
    if (!e.name || e.name.startsWith("/") || e.name.includes("..") || seen.has(e.name)) throw new Error(`bad zip entry name: ${e.name}`);
    seen.add(e.name);
    const name = enc.encode(e.name);
    const data = typeof e.data === "string" ? enc.encode(e.data) : e.data;
    const crc = crc32(data);

    const local = new Uint8Array(30 + name.length + data.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 names
    lv.setUint16(8, 0, true); // stored
    lv.setUint16(10, time, true);
    lv.setUint16(12, date, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, name.length, true);
    lv.setUint16(28, 0, true);
    local.set(name, 30);
    local.set(data, 30 + name.length);

    const central = new Uint8Array(46 + name.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true); // made by
    cv.setUint16(6, 20, true); // needed
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, time, true);
    cv.setUint16(14, date, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    central.set(name, 46);

    locals.push(local);
    centrals.push(central);
    offset += local.length;
  }

  const centralSize = centrals.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const out = new Uint8Array(offset + centralSize + 22);
  let at = 0;
  for (const part of [...locals, ...centrals, end]) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Streaming: for exports too big to hold in memory. Each file is written as it is produced, with its size and checksum
// in a "data descriptor" after the data (general-purpose flag bit 3), so nothing has to be known up front. Optionally
// deflated by a function the caller supplies (Node's zlib on the server), which keeps this file free of Node imports.
// No ZIP64: a file or the whole archive over 4 GB, or more than 65,535 files, is refused.
// ---------------------------------------------------------------------------

export type ZipStreamEntry = { name: string; chunks: AsyncIterable<Uint8Array> | Iterable<Uint8Array> };
/** Turns a stream of bytes into the raw-deflate (RFC 1951) bytes of the same stream. */
export type Deflater = (source: AsyncIterable<Uint8Array>) => AsyncIterable<Uint8Array>;

const MAX_U32 = 0xffffffff;

async function* asAsync<T>(it: AsyncIterable<T> | Iterable<T>): AsyncGenerator<T> {
  for await (const v of it) yield v;
}

/** The zip as a sequence of byte chunks, in order. Pass `deflate` to compress each file; without it files are stored. */
export async function* zipStream(entries: Iterable<ZipStreamEntry>, opts: { deflate?: Deflater; now?: Date } = {}): AsyncGenerator<Uint8Array> {
  const enc = new TextEncoder();
  const { time, date } = dosDateTime(opts.now ?? new Date());
  const method = opts.deflate ? 8 : 0;
  const seen = new Set<string>();
  const centrals: Uint8Array[] = [];
  let offset = 0;

  for (const e of entries) {
    if (!e.name || e.name.startsWith("/") || e.name.includes("..") || seen.has(e.name)) throw new Error(`bad zip entry name: ${e.name}`);
    if (seen.size >= 0xffff) throw new Error("zip has too many files");
    seen.add(e.name);
    const name = enc.encode(e.name);

    const local = new Uint8Array(30 + name.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0808, true); // UTF-8 names + sizes and checksum follow the data
    lv.setUint16(8, method, true);
    lv.setUint16(10, time, true);
    lv.setUint16(12, date, true);
    // checksum and sizes stay 0 here; the data descriptor carries the real ones
    lv.setUint16(26, name.length, true);
    local.set(name, 30);
    const headerOffset = offset;
    offset += local.length;
    yield local;

    let crc = 0xffffffff;
    let size = 0;
    async function* tap(): AsyncGenerator<Uint8Array> {
      for await (const chunk of asAsync(e.chunks)) {
        crc = crcUpdate(crc, chunk);
        size += chunk.length;
        yield chunk;
      }
    }
    let packed = 0;
    for await (const chunk of opts.deflate ? opts.deflate(tap()) : tap()) {
      packed += chunk.length;
      offset += chunk.length;
      yield chunk;
    }
    const sum = (crc ^ 0xffffffff) >>> 0;
    if (size > MAX_U32 || packed > MAX_U32 || offset > MAX_U32) throw new Error("zip is too large (over 4 GB)");

    const descriptor = new Uint8Array(16);
    const dv = new DataView(descriptor.buffer);
    dv.setUint32(0, 0x08074b50, true);
    dv.setUint32(4, sum, true);
    dv.setUint32(8, packed, true);
    dv.setUint32(12, size, true);
    offset += descriptor.length;
    yield descriptor;

    const central = new Uint8Array(46 + name.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true); // made by
    cv.setUint16(6, 20, true); // needed
    cv.setUint16(8, 0x0808, true);
    cv.setUint16(10, method, true);
    cv.setUint16(12, time, true);
    cv.setUint16(14, date, true);
    cv.setUint32(16, sum, true);
    cv.setUint32(20, packed, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, headerOffset, true);
    central.set(name, 46);
    centrals.push(central);
  }

  const centralSize = centrals.reduce((n, c) => n + c.length, 0);
  for (const c of centrals) yield c;
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, centrals.length, true);
  ev.setUint16(10, centrals.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  yield end;
}
