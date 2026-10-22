#!/usr/bin/env node
// Prints the investor film's report.json as a markdown table (for the run's summary page): node summary.mjs <report.json>
import { readFileSync } from "node:fs";

const r = JSON.parse(readFileSync(process.argv[2], "utf8"));
let md = "## Investor demo: scene by scene\n\n| Scene | Result |\n|---|---|\n";
for (const s of r.scenes) md += `| ${s.name} | ${s.ok ? `ok, ${s.seconds} s` : `FAILED: ${String(s.error).replace(/\|/g, "/")}`} |\n`;
md += "\nThe video and screenshots are in the **investor-demo** artifact at the bottom of this page.\n";
console.log(md);
