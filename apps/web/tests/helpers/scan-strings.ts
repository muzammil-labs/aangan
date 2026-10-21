import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

// Finds sentences a person would read that are written straight into the code instead of the message catalogs
// (apps/web/messages). It reads the real syntax tree, so it is not fooled by class names, URLs or code identifiers.
// A line that is deliberately not translated can say so with a comment containing `i18n-ok`.

export type Found = { line: number; text: string };

/** Words that are names or standards, not language: left as they are in every language. */
const NAMES = new Set(["Aangan", "UPI", "UTR", "WhatsApp", "Gemini", "Google", "PDF", "QR", "OK", "GSTIN", "PNG", "SMS"]);

/** JSX attributes whose value a person reads or hears (a screen reader reads `aria-label`, `alt` and `title`). */
const TEXT_ATTRIBUTES = new Set(["title", "placeholder", "aria-label", "alt", "label", "description", "body", "pendingLabel", "linkLabel", "helper", "hint", "heading", "subtitle"]);

/** Object properties that hold something shown to a person (action results, list items, labels). */
const TEXT_PROPERTIES = new Set(["message", "title", "body", "description", "label", "placeholder", "text", "subject", "hint", "heading", "summary", "note", "reason"]);

const readable = (s: string) => {
  const t = s.replace(/\s+/g, " ").trim();
  if (!/[A-Za-z]{2,}/.test(t)) return false; // punctuation, numbers, symbols
  const words = t.split(" ").filter((w) => /[A-Za-z]{2,}/.test(w));
  if (words.length === 1 && NAMES.has(words[0]!.replace(/[^A-Za-z]/g, ""))) return false;
  if (words.length === 1 && /^[a-z0-9_\-./:#?=&%@]+$/.test(t)) return false; // a code or a path ("duplicate_utr", "/dues")
  if (/^(https?:|\/|#|[a-z]+:\/\/)/.test(t)) return false;
  return true;
};

export function scanFile(file: string): Found[] {
  const text = readFileSync(file, "utf8");
  return scanSource(file, text);
}

export function scanSource(file: string, text: string): Found[] {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const lines = text.split("\n");
  const found: Found[] = [];
  const add = (node: ts.Node, value: string) => {
    const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line;
    if (/i18n-ok/.test(lines[line] ?? "") || /i18n-ok/.test(lines[line - 1] ?? "")) return;
    found.push({ line: line + 1, text: value.replace(/\s+/g, " ").trim().slice(0, 70) });
  };
  const literal = (n: ts.Node | undefined): string | null =>
    n && (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n))
      ? n.text
      : n && ts.isTemplateExpression(n)
        ? n.head.text + n.templateSpans.map((s) => " " + s.literal.text).join("")
        : null;

  const visit = (node: ts.Node) => {
    if (ts.isJsxText(node)) {
      if (readable(node.text)) add(node, node.text);
    } else if (ts.isJsxAttribute(node) && ts.isIdentifier(node.name) && TEXT_ATTRIBUTES.has(node.name.text)) {
      const v =
        node.initializer && ts.isStringLiteral(node.initializer)
          ? node.initializer.text
          : node.initializer && ts.isJsxExpression(node.initializer)
            ? literal(node.initializer.expression)
            : null;
      if (v !== null && readable(v)) add(node, v);
    } else if (ts.isJsxExpression(node) && node.parent && (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent))) {
      const v = literal(node.expression);
      if (v !== null && readable(v)) add(node, v);
    } else if (ts.isPropertyAssignment(node) && (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name)) && TEXT_PROPERTIES.has(node.name.text)) {
      const v = literal(node.initializer);
      // A sentence has a space in it; "duplicate_utr" or "ok" is a code.
      if (v !== null && /\s/.test(v.trim()) && readable(v)) add(node, v);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return found;
}

/** Every .ts/.tsx file under `dir` (relative to `root`), skipping paths `skip` says to. */
export function walk(root: string, dir: string, skip: (rel: string) => boolean): string[] {
  const out: string[] = [];
  for (const name of readdirSync(path.join(root, dir))) {
    const rel = path.join(dir, name);
    if (skip(rel)) continue;
    const full = path.join(root, rel);
    if (statSync(full).isDirectory()) out.push(...walk(root, rel, skip));
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(rel);
  }
  return out;
}
