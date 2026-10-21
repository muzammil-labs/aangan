import { readFile } from "node:fs/promises";
import path from "node:path";

// Fonts for generated pictures (apps/web/assets/fonts/README.md): Telugu, English and the rupee sign, bundled so the
// renderer never has to download one at request time. Read once per server process.
//
// Every path below is a literal, so the bundler traces exactly these files into the server build and nothing else
// (a computed path makes it trace the whole project). The app runs from apps/web in dev and in the container; the
// second path covers hosts that start it from the repository root.

type Font = { name: string; data: ArrayBuffer; weight: 400 | 700; style: "normal" };

const SOURCES: { name: string; weight: 400 | 700; read: () => Promise<Buffer>; readFromRoot: () => Promise<Buffer> }[] = [
  {
    name: "Noto Sans", weight: 400,
    read: () => readFile(path.join(process.cwd(), "assets/fonts/NotoSans-latin-400.woff")),
    readFromRoot: () => readFile(path.join(process.cwd(), "apps/web/assets/fonts/NotoSans-latin-400.woff")),
  },
  {
    name: "Noto Sans", weight: 700,
    read: () => readFile(path.join(process.cwd(), "assets/fonts/NotoSans-latin-700.woff")),
    readFromRoot: () => readFile(path.join(process.cwd(), "apps/web/assets/fonts/NotoSans-latin-700.woff")),
  },
  {
    name: "Noto Sans Rupee", weight: 400,
    read: () => readFile(path.join(process.cwd(), "assets/fonts/NotoSans-rupee-400.woff")),
    readFromRoot: () => readFile(path.join(process.cwd(), "apps/web/assets/fonts/NotoSans-rupee-400.woff")),
  },
  {
    name: "Noto Sans Rupee", weight: 700,
    read: () => readFile(path.join(process.cwd(), "assets/fonts/NotoSans-rupee-700.woff")),
    readFromRoot: () => readFile(path.join(process.cwd(), "apps/web/assets/fonts/NotoSans-rupee-700.woff")),
  },
  {
    name: "Noto Sans Telugu", weight: 400,
    read: () => readFile(path.join(process.cwd(), "assets/fonts/NotoSansTelugu-400.woff")),
    readFromRoot: () => readFile(path.join(process.cwd(), "apps/web/assets/fonts/NotoSansTelugu-400.woff")),
  },
  {
    name: "Noto Sans Telugu", weight: 700,
    read: () => readFile(path.join(process.cwd(), "assets/fonts/NotoSansTelugu-700.woff")),
    readFromRoot: () => readFile(path.join(process.cwd(), "apps/web/assets/fonts/NotoSansTelugu-700.woff")),
  },
];

/** The font stack to use in a picture's styles: English first, then the rupee sign, then Telugu. */
export const REPORT_FONT_FAMILY = '"Noto Sans", "Noto Sans Rupee", "Noto Sans Telugu"';

let cached: Promise<Font[]> | null = null;

export function loadReportFonts(): Promise<Font[]> {
  cached ??= Promise.all(
    SOURCES.map(async ({ name, weight, read, readFromRoot }) => {
      const b = await read().catch(() => readFromRoot());
      return { name, weight, style: "normal" as const, data: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer };
    }),
  ).catch((e) => {
    cached = null;
    throw e;
  });
  return cached;
}
