// The Telugu reviewer's tools (milestone 7; docs/glossary-te.md).
//   node scripts/i18n-review.mjs export [file.csv]                           every string, English beside the Telugu draft
//   node scripts/i18n-review.mjs import file.csv --reviewer "Name" [--dry]   apply the reviewed sheet and record it
//   node scripts/i18n-review.mjs status                                      how many strings are draft and how many reviewed
import fs from "node:fs";
import { exportCsv, importCsv, statusOf, summary } from "./lib/i18n-catalog.mjs";

const [cmd, ...rest] = process.argv.slice(2);
const flag = (name) => {
  const i = rest.indexOf(`--${name}`);
  return i < 0 ? undefined : (rest[i + 1]?.startsWith("--") ? true : (rest[i + 1] ?? true));
};
const file = rest.find((a, i) => !a.startsWith("--") && !(rest[i - 1] ?? "").startsWith("--"));

if (cmd === "export") {
  const out = file ?? "telugu-review.csv";
  fs.writeFileSync(out, exportCsv());
  console.log(`Wrote ${out}. Open it in a spreadsheet: fix the "telugu" column, write ok in "review" for rows that were already right.`);
} else if (cmd === "import") {
  if (!file) throw new Error("Give the reviewed sheet: import file.csv --reviewer \"Name\"");
  const dry = flag("dry") === true;
  const r = importCsv(fs.readFileSync(file, "utf8"), { reviewer: String(flag("reviewer") ?? ""), date: new Date().toISOString().slice(0, 10), write: !dry });
  console.log(`${dry ? "Dry run: nothing written. " : ""}Telugu changed: ${r.changed.length}. Recorded as reviewed: ${r.reviewed.length}. Left as drafts: ${r.untouched}.`);
  for (const x of r.rejected) console.log(`  rejected ${x.key}: ${x.why}`);
  for (const k of r.unknown) console.log(`  unknown key ${k} (not in the English catalog)`);
  process.exit(r.rejected.length ? 1 : 0);
} else if (cmd === "status") {
  const s = summary(statusOf());
  console.log(`Telugu: ${s.total} strings in English. Reviewed ${s.reviewed}, draft ${s.draft}${s.changedSinceReview ? ` (${s.changedSinceReview} changed since review)` : ""}, missing ${s.missing}.`);
  for (const [g, c] of Object.entries(s.groups).sort()) console.log(`  ${g.padEnd(16)} ${String(c.total).padStart(4)}  reviewed ${String(c.reviewed).padStart(4)}  draft ${String(c.draft).padStart(4)}${c.missing ? `  missing ${c.missing}` : ""}`);
  process.exit(s.missing ? 1 : 0);
} else {
  console.log("Usage: i18n-review.mjs export [file.csv] | import file.csv --reviewer \"Name\" [--dry] | status");
  process.exit(cmd ? 1 : 0);
}
