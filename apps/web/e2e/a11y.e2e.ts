import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

// Accessibility on every page that needs no sign-in, in both languages and both colour schemes (WCAG 2.2 A and AA, by
// axe-core). Reduced motion is on so the landing page's scroll-reveal fades don't make axe measure half-faded text.
// Pages behind sign-in are covered by the journeys and by `aangan-quality-bar`'s manual checks.
// npm hoists axe-core to the repo root; the tests run with apps/web as the working directory.
const axePath = ["node_modules", "../../node_modules"].map((d) => path.resolve(process.cwd(), d, "axe-core/axe.min.js")).find((f) => existsSync(f));
const axeSource = readFileSync(axePath!, "utf8");
const PATHS = ["/", "/login", "/privacy", "/cookies", "/terms"];

test.use({ contextOptions: { reducedMotion: "reduce" } });

for (const scheme of ["light", "dark"] as const) {
  for (const lang of ["en", "te"]) {
    for (const route of PATHS) {
      test(`no accessibility violations on ${route} (${lang}, ${scheme})`, async ({ page, context, baseURL }) => {
        await page.emulateMedia({ colorScheme: scheme });
        await context.addCookies([{ name: "aangan-lang", value: lang, url: baseURL! }]);
        await page.goto(route);
        await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
        expect(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)).toBe(true);
        await page.addScriptTag({ content: axeSource });
        const violations = await page.evaluate(async () => {
          // @ts-expect-error axe is injected above
          const r = await axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] } });
          return r.violations.map((v: { id: string; impact: string; nodes: { target: string[] }[] }) => `${v.impact} ${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`);
        });
        expect(violations).toEqual([]);
      });
    }
  }
}
