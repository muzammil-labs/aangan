// Renders Aangan's app icons from one SVG: `node apps/web/scripts/generate-icons.mjs`.
// Re-run after changing the mark; the PNGs are committed so builds don't depend on this script.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const web = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const TEAL = "#0F766E";
const MARIGOLD = "#F59E0B";
const CREAM = "#FAFAF7"; // --color-background

// A courtyard arch (the "aangan") with a marigold sun. `inset` shrinks the mark into the maskable safe zone.
function mark(inset, rounded) {
  const s = 512;
  const k = 1 - inset * 2;
  const t = (v) => (s * inset + v * k).toFixed(1);
  const d = (v) => (v * k).toFixed(1);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">
  <rect width="${s}" height="${s}" rx="${rounded ? 112 : 0}" fill="${TEAL}"/>
  <path d="M${t(136)} ${t(400)} V${t(240)} A${d(120)} ${d(120)} 0 0 1 ${t(376)} ${t(240)} V${t(400)} H${t(308)} V${t(244)} A${d(52)} ${d(52)} 0 0 0 ${t(204)} ${t(244)} V${t(400)} Z" fill="${CREAM}"/>
  <circle cx="${t(256)}" cy="${t(300)}" r="${d(30)}" fill="${MARIGOLD}"/>
  <rect x="${t(112)}" y="${t(400)}" width="${d(288)}" height="${d(28)}" rx="${d(14)}" fill="${CREAM}"/>
</svg>`;
}

const out = path.join(web, "public", "icons");
mkdirSync(out, { recursive: true });
writeFileSync(path.join(web, "app", "icon.svg"), mark(0, true));
const jobs = [
  ["icon-192.png", 192, mark(0, true)],
  ["icon-512.png", 512, mark(0, true)],
  ["maskable-512.png", 512, mark(0.12, false)],
];
for (const [name, size, svg] of jobs) {
  await sharp(Buffer.from(svg)).resize(size, size).png().toFile(path.join(out, name));
}
// iOS ignores the manifest icons and has no transparency: square, full-bleed.
await sharp(Buffer.from(mark(0.06, false))).resize(180, 180).png().toFile(path.join(web, "app", "apple-icon.png"));
console.log("icons written");
