// Reads the message catalogs (apps/web/messages) without running them, so the Telugu reviewer's tools work on the
// real files: every string with its key, a spreadsheet out and in, and a count of what has been reviewed.
// The catalogs are TypeScript object literals; this reads their syntax tree and edits strings in place.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

export const MESSAGES = path.resolve(import.meta.dirname, "../../apps/web/messages");

/** The files holding one language's strings: the core file and every part (`parts/<area>.<lang>.ts`). */
export function catalogFiles(lang, dir = MESSAGES) {
  const parts = path.join(dir, "parts");
  const found = fs.existsSync(parts) ? fs.readdirSync(parts).filter((f) => f.endsWith(`.${lang}.ts`)).sort().map((f) => path.join(parts, f)) : [];
  return [path.join(dir, `${lang}.ts`), ...found];
}

/** Every string in a file's top-level object literals, with where it sits: [{ key, value, file, start, end }]. */
export function leavesOfFile(file) {
  const text = fs.readFileSync(file, "utf8");
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const out = [];
  const nameOf = (n) => (ts.isIdentifier(n) || ts.isStringLiteral(n) || ts.isNumericLiteral(n) ? n.text : null);
  const unwrap = (n) => (n && (ts.isAsExpression(n) || ts.isSatisfiesExpression(n) || ts.isParenthesizedExpression(n)) ? unwrap(n.expression) : n);
  const walk = (obj, prefix) => {
    for (const p of obj.properties) {
      if (!ts.isPropertyAssignment(p)) continue; // spreads of other parts carry no strings of their own
      const name = nameOf(p.name);
      if (name === null) continue;
      const init = unwrap(p.initializer);
      if (ts.isObjectLiteralExpression(init)) walk(init, `${prefix}${name}.`);
      else if (ts.isStringLiteral(init) || ts.isNoSubstitutionTemplateLiteral(init)) {
        out.push({ key: `${prefix}${name}`, value: init.text, file, start: init.getStart(sf), end: init.getEnd() });
      }
    }
  };
  for (const st of sf.statements) {
    if (!ts.isVariableStatement(st)) continue;
    for (const d of st.declarationList.declarations) {
      const init = unwrap(d.initializer);
      if (init && ts.isObjectLiteralExpression(init)) walk(init, "");
    }
  }
  return out;
}

/** key → { value, file, start, end } for a whole language. Throws on a key defined twice. */
export function loadCatalog(lang, dir = MESSAGES) {
  const map = new Map();
  for (const file of catalogFiles(lang, dir)) {
    for (const leaf of leavesOfFile(file)) {
      if (map.has(leaf.key)) throw new Error(`The ${lang} catalog defines "${leaf.key}" twice (${path.basename(map.get(leaf.key).file)} and ${path.basename(file)}).`);
      map.set(leaf.key, leaf);
    }
  }
  return map;
}

export const holes = (s) => (s.match(/\{\w+\}/g) ?? []).sort().join(",");
export const hashOf = (telugu) => createHash("sha1").update(telugu).digest("hex").slice(0, 12);

// ---- review record -------------------------------------------------------------------------------------------------

export const reviewedFile = (dir = MESSAGES) => path.join(dir, "te.reviewed.json");

export const REVIEW_ABOUT =
  "Which Telugu strings a native reviewer has signed off, by whom and when. A string counts as reviewed only while its text is unchanged since then (the hash). Written by scripts/i18n-review.mjs import; do not edit by hand.";

export function loadReviewed(dir = MESSAGES) {
  const f = reviewedFile(dir);
  if (!fs.existsSync(f)) return { about: REVIEW_ABOUT, keys: {} };
  return JSON.parse(fs.readFileSync(f, "utf8"));
}

/** draft | reviewed | changed-since-review | missing, for each English key. */
export function statusOf(dir = MESSAGES) {
  const en = loadCatalog("en", dir);
  const te = loadCatalog("te", dir);
  const rec = loadReviewed(dir).keys;
  const rows = [];
  for (const [key, e] of en) {
    const t = te.get(key);
    let status = "missing";
    if (t) status = !rec[key] ? "draft" : rec[key].hash === hashOf(t.value) ? "reviewed" : "changed-since-review";
    rows.push({ key, english: e.value, telugu: t?.value ?? "", status, group: key.split(".")[0] });
  }
  return rows;
}

export function summary(rows) {
  const count = (s) => rows.filter((r) => r.status === s).length;
  const groups = {};
  for (const r of rows) {
    const g = (groups[r.group] ??= { total: 0, reviewed: 0, draft: 0, missing: 0 });
    g.total++;
    if (r.status === "reviewed") g.reviewed++;
    else if (r.status === "missing") g.missing++;
    else g.draft++;
  }
  return { total: rows.length, reviewed: count("reviewed"), draft: count("draft") + count("changed-since-review"), changedSinceReview: count("changed-since-review"), missing: count("missing"), groups };
}

// ---- spreadsheet ---------------------------------------------------------------------------------------------------

export const HEADER = ["key", "english", "telugu", "current", "review", "notes"];

const cell = (v) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** CSV the reviewer can open in a spreadsheet: edit "telugu", write ok in "review" where it was already right. */
export function exportCsv(dir = MESSAGES) {
  const rows = statusOf(dir).map((r) => [r.key, r.english, r.telugu, r.status, "", ""]);
  // A byte-order mark makes Excel read the file as UTF-8, so Telugu is not garbled.
  return "﻿" + [HEADER, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

/** Parses CSV (quotes, doubled quotes, newlines inside cells, a leading byte-order mark). */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((x) => x !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== "" || row.length) { row.push(field); if (row.some((x) => x !== "")) rows.push(row); }
  return rows;
}

const OK = new Set(["ok", "okay", "reviewed", "yes", "y", "✓", "correct", "fine"]);

/**
 * Applies a reviewed spreadsheet: new Telugu text goes into the catalog files, and every row the reviewer went through
 * (marked ok, or changed) is recorded as reviewed by `reviewer` on `date`. Rows left blank stay drafts. Returns what
 * happened; with `write: false` nothing is written. Rejects a row whose placeholders differ from the English.
 */
export function importCsv(csv, { reviewer, date, dir = MESSAGES, write = true }) {
  if (!reviewer) throw new Error('Say who reviewed it: --reviewer "Name".');
  const table = parseCsv(csv);
  const head = table[0]?.map((h) => h.trim().toLowerCase()) ?? [];
  const col = (n) => head.indexOf(n);
  if (col("key") < 0 || col("telugu") < 0) throw new Error("This doesn't look like the exported sheet: it needs key and telugu columns.");

  const en = loadCatalog("en", dir);
  const te = loadCatalog("te", dir);
  const record = loadReviewed(dir);
  const result = { changed: [], reviewed: [], untouched: 0, rejected: [], unknown: [] };
  const edits = new Map(); // file → [{ start, end, text }]

  for (const r of table.slice(1)) {
    const key = (r[col("key")] ?? "").trim();
    if (!key) continue;
    const english = en.get(key);
    const current = te.get(key);
    if (!english) { result.unknown.push(key); continue; }
    if (!current) { result.rejected.push({ key, why: "no Telugu string exists for this key yet; add the draft in the catalog first" }); continue; }
    const telugu = (r[col("telugu")] ?? "").replace(/\r?\n/g, " ").trim();
    const mark = col("review") >= 0 ? (r[col("review")] ?? "").trim().toLowerCase() : "";
    if (!telugu) { result.rejected.push({ key, why: "the Telugu cell is empty" }); continue; }
    if (holes(telugu) !== holes(english.value)) {
      result.rejected.push({ key, why: `placeholders differ: English has ${holes(english.value) || "none"}, Telugu has ${holes(telugu) || "none"}` });
      continue;
    }
    const changed = telugu !== current.value;
    if (changed) {
      if (!edits.has(current.file)) edits.set(current.file, []);
      edits.get(current.file).push({ start: current.start, end: current.end, text: JSON.stringify(telugu) });
      result.changed.push(key);
    }
    if (changed || OK.has(mark)) {
      record.keys[key] = { by: reviewer, at: date, hash: hashOf(telugu) };
      result.reviewed.push(key);
    } else result.untouched++;
  }

  if (write) {
    for (const [file, list] of edits) {
      let text = fs.readFileSync(file, "utf8");
      for (const e of list.sort((a, b) => b.start - a.start)) text = text.slice(0, e.start) + e.text + text.slice(e.end);
      fs.writeFileSync(file, text);
    }
    record.about = REVIEW_ABOUT;
    fs.writeFileSync(reviewedFile(dir), JSON.stringify(record, null, 2) + "\n");
  }
  return result;
}
