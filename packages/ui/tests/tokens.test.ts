import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { palette } from "../src/palette";

// Checks the design tokens in styles/theme.css: three layers wired up, and every text/background
// pair the app uses passing WCAG 2.2 AA in light and dark mode.
const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "src", "styles", "theme.css"), "utf8");

function block(start: string): string {
  const i = css.indexOf(start);
  if (i < 0) throw new Error(`missing ${start}`);
  let depth = 0;
  for (let j = css.indexOf("{", i); j < css.length; j++) {
    if (css[j] === "{") depth++;
    if (css[j] === "}" && --depth === 0) return css.slice(i, j + 1);
  }
  throw new Error(`unclosed ${start}`);
}

function vars(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of text.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}

const primitives = vars(block(":root {"));
const light = vars(block("@theme {"));
const dark = { ...light, ...vars(block("@media (prefers-color-scheme: dark)")) };

function resolve(theme: Record<string, string>, name: string): string {
  let v = theme[name] ?? primitives[name];
  for (let i = 0; v?.startsWith("var("); i++) {
    if (i > 5) throw new Error(`var loop at ${name}`);
    const ref = v.slice(4, -1).trim();
    v = theme[ref] ?? primitives[ref];
  }
  if (!v || !/^#[0-9a-f]{6}$/i.test(v)) throw new Error(`${name} does not resolve to a hex colour (got ${v})`);
  return v;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// [foreground, background, minimum]: 4.5 for text, 3 for borders and focus rings.
const PAIRS: Array<[string, string, number]> = [
  ["--color-foreground", "--color-background", 4.5],
  ["--color-muted-foreground", "--color-background", 4.5],
  ["--color-muted-foreground", "--color-card", 4.5],
  ["--color-card-foreground", "--color-card", 4.5],
  ["--color-primary-foreground", "--color-primary", 4.5],
  ["--color-secondary-foreground", "--color-secondary", 4.5],
  ["--color-on-brand-surface", "--color-brand-surface", 4.5],
  ["--color-brand", "--color-card", 4.5],
  ["--color-brand", "--color-background", 4.5],
  ["--color-brand-strong", "--color-brand-soft", 4.5],
  ["--color-marigold-strong", "--color-marigold-soft", 4.5],
  ["--color-destructive", "--color-card", 4.5],
  ["--color-destructive", "--color-background", 4.5],
  ["--color-success", "--color-card", 4.5],
  ["--color-warning", "--color-card", 4.5],
  ["--color-input", "--color-card", 3],
  ["--color-input", "--color-background", 3],
  ["--color-ring", "--color-background", 3],
];

describe.each([
  ["light", light],
  ["dark", dark],
] as const)("%s theme", (_, theme) => {
  it.each(PAIRS)("%s on %s meets %s:1", (fg, bg, min) => {
    const ratio = contrast(resolve(theme, fg), resolve(theme, bg));
    expect(ratio, `${fg} on ${bg} = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(min);
  });

  it("semantic colours point at primitives, never raw hex", () => {
    const raw = Object.entries(theme).filter(([k, v]) => k.startsWith("--color-") && /^#/.test(v));
    expect(raw).toEqual([]);
  });
});

describe("palette.ts", () => {
  it("matches the CSS primitives", () => {
    const css = (name: string) => primitives[`--palette-${name}`]?.toUpperCase();
    expect(palette.white).toBe(css("stone-0"));
    expect(palette.teal700).toBe(css("teal-700"));
    expect(palette.teal900).toBe(css("teal-900"));
    expect(palette.marigold500).toBe(css("marigold-500"));
    expect(palette.stone900).toBe(css("stone-900"));
  });
});
