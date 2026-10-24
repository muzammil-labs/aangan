import { once } from "node:events";
import { createDeflateRaw } from "node:zlib";
import type { Deflater } from "@aangan/core";

/**
 * Compresses a stream of bytes (raw deflate, what a zip file stores) as it flows, so a large export is never held in
 * memory whole. An error from the source comes out of the compressed stream (so the download fails instead of hanging),
 * and stopping early releases the compressor. Server-only: it uses Node's zlib.
 */
export const deflateStream: Deflater = async function* (source) {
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
