// Lists hard-coded sentences in resident screens (milestone 7). Usage: node scripts/i18n-scan.mjs [file ...]
// With no files it scans every resident screen. The rules live in apps/web/tests/helpers/scan-strings.ts.
import path from "node:path";
import { scanFile } from "../apps/web/tests/helpers/scan-strings.ts";

const web = path.resolve(import.meta.dirname, "../apps/web");
const files = process.argv.slice(2);
let total = 0;
for (const f of files) {
  const abs = path.isAbsolute(f) ? f : path.resolve(process.cwd(), f);
  const found = scanFile(abs);
  total += found.length;
  for (const x of found) console.log(`${path.relative(web, abs)}:${x.line}  ${x.text}`);
}
console.log(files.length ? `${total} hard-coded sentence(s) in ${files.length} file(s)` : "Give it files to scan.");
process.exit(total ? 1 : 0);
