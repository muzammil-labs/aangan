// Exports every .banner in a campaign's banners.html to an exact-size PNG beside it.
// Usage (repo root): node assets/banners/export.mjs aangan-launch
import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";

const here = path.dirname(fileURLToPath(import.meta.url));
const campaign = process.argv[2] ?? "aangan-launch";
const dir = path.join(here, campaign);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 1200 }, deviceScaleFactor: 1 });
await page.goto(pathToFileURL(path.join(dir, "banners.html")).href, { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);
// The on-page labels are for reviewing the HTML only.
await page.addStyleTag({ content: ".label { display: none !important; }" });

for (const id of await page.$$eval(".banner", (els) => els.map((e) => e.id))) {
  await page.locator(`#${id}`).screenshot({ path: path.join(dir, `${id}.png`) });
}
await browser.close();
console.log(readdirSync(dir).filter((f) => f.endsWith(".png")).join("\n"));
