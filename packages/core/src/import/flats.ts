import { parseCsv } from "./csv";
import { parseRupeesToPaise } from "../money";

// Committee's flat list → rows for public.import_units (packages/db/migrations/0002_society_setup.sql).
// Column names are matched loosely so a society's own spreadsheet usually works as-is.

export type FlatRow = {
  block: string;
  number: string;
  floor?: number;
  area_sqft?: number;
  bhk?: number;
  contact_name?: string;
  contact_email?: string;
  contact_phone?: string;
  relation?: "owner" | "tenant";
  opening_paise?: number;
  as_of?: string;
};

export type ImportIssue = { line: number; message: string };
export type FlatImportResult = { rows: FlatRow[]; errors: ImportIssue[]; warnings: ImportIssue[] };

export const FLAT_TEMPLATE_CSV = [
  "block,flat,floor,area_sqft,bhk,owner_name,owner_email,owner_phone,opening_due,as_of",
  "A,101,1,1200,2,Ravi Kumar,ravi@example.com,9876543210,3500,2026-10-01",
  "A,102,1,1450,3,,,,-500,2026-10-01",
  "B,201,2,1100,2,Ayesha Begum,,9123456780,0,2026-10-01",
].join("\n");

const HEADERS: Record<keyof Omit<FlatRow, "relation">, string[]> = {
  block: ["block", "tower", "wing", "building"],
  number: ["flat", "flat no", "flat number", "unit", "unit no", "door no", "number"],
  floor: ["floor"],
  area_sqft: ["area", "area sqft", "area_sqft", "sqft", "sq ft", "carpet area", "super built up area"],
  bhk: ["bhk", "type", "bedrooms"],
  contact_name: ["owner", "owner name", "owner_name", "name", "resident name"],
  contact_email: ["email", "owner email", "owner_email", "e-mail"],
  contact_phone: ["phone", "mobile", "owner phone", "owner_phone", "contact", "whatsapp"],
  opening_paise: ["opening_due", "opening due", "opening balance", "balance", "dues", "outstanding", "arrears"],
  as_of: ["as_of", "as of", "balance date", "date"],
};

const norm = (s: string) => s.trim().toLowerCase().replace(/[_\-.]+/g, " ").replace(/\s+/g, " ");

function mapHeaders(header: string[]): Partial<Record<keyof typeof HEADERS, number>> {
  const map: Partial<Record<keyof typeof HEADERS, number>> = {};
  header.forEach((h, i) => {
    const n = norm(h);
    for (const [key, names] of Object.entries(HEADERS) as [keyof typeof HEADERS, string[]][]) {
      if (map[key] === undefined && names.some((name) => norm(name) === n)) map[key] = i;
    }
  });
  return map;
}

function parseDate(s: string): string | null {
  const t = s.trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  let y: number, mo: number, d: number;
  if (m) [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  else if ((m = t.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/))) [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  else return null;
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function parseIntInRange(s: string, min: number, max: number): number | null | "bad" {
  const t = s.trim().replace(/,/g, "").replace(/\s*(sq\.?\s*ft|sqft|bhk)$/i, "");
  if (t === "") return null;
  if (!/^-?\d+$/.test(t)) return "bad";
  const n = Number(t);
  return n < min || n > max ? "bad" : n;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function parseFlatImport(csvText: string, maxRows = 5000): FlatImportResult {
  const errors: ImportIssue[] = [];
  const warnings: ImportIssue[] = [];
  const table = parseCsv(csvText);
  if (table.length === 0) return { rows: [], errors: [{ line: 1, message: "The file is empty." }], warnings };

  const cols = mapHeaders(table[0]);
  if (cols.block === undefined || cols.number === undefined) {
    return {
      rows: [],
      errors: [{ line: 1, message: "The first row must have column names, including a block/tower column and a flat number column." }],
      warnings,
    };
  }
  if (table.length - 1 > maxRows) {
    return { rows: [], errors: [{ line: 1, message: `Too many rows (${table.length - 1}); the limit is ${maxRows}.` }], warnings };
  }

  const rows: FlatRow[] = [];
  const seen = new Map<string, number>();
  const cell = (r: string[], key: keyof typeof HEADERS) => (cols[key] === undefined ? "" : (r[cols[key]!] ?? "").trim());

  table.slice(1).forEach((r, i) => {
    const line = i + 2;
    const problems: string[] = [];
    const block = cell(r, "block");
    const number = cell(r, "number");
    if (!block) problems.push("block is missing");
    else if (block.length > 40) problems.push("block name is longer than 40 characters");
    if (!number) problems.push("flat number is missing");
    else if (number.length > 20) problems.push("flat number is longer than 20 characters");

    const row: FlatRow = { block, number };

    const floor = parseIntInRange(cell(r, "floor"), -5, 200);
    if (floor === "bad") problems.push("floor must be a whole number");
    else if (floor !== null) row.floor = floor;

    const area = parseIntInRange(cell(r, "area_sqft"), 50, 50000);
    if (area === "bad") problems.push("area must be a number of square feet between 50 and 50,000");
    else if (area !== null) row.area_sqft = area;

    const bhk = parseIntInRange(cell(r, "bhk"), 0, 10);
    if (bhk === "bad") problems.push("BHK must be a number from 0 to 10");
    else if (bhk !== null) row.bhk = bhk;

    const name = cell(r, "contact_name");
    if (name) row.contact_name = name.slice(0, 120);

    const email = cell(r, "contact_email").toLowerCase();
    if (email) {
      if (EMAIL_RE.test(email) && email.length <= 254) row.contact_email = email;
      else problems.push(`"${email}" isn't a valid email`);
    }

    const phone = cell(r, "contact_phone").replace(/[\s-]/g, "");
    if (phone) {
      const digits = phone.replace(/^\+?91(?=\d{10}$)/, "");
      if (/^\d{10}$/.test(digits)) row.contact_phone = `+91${digits}`;
      else if (/^\+\d{8,15}$/.test(phone)) row.contact_phone = phone;
      else problems.push(`"${cell(r, "contact_phone")}" isn't a valid phone number`);
    }

    const due = cell(r, "opening_paise");
    if (due) {
      try {
        row.opening_paise = parseRupeesToPaise(due) ?? undefined;
      } catch {
        problems.push(`opening due "${due}" isn't an amount (use 3500, or -500 for an advance)`);
      }
    }

    const asOf = cell(r, "as_of");
    if (asOf) {
      const d = parseDate(asOf);
      if (d) row.as_of = d;
      else problems.push(`date "${asOf}" must look like 2026-10-01 or 01/10/2026`);
    } else if (row.opening_paise !== undefined) {
      warnings.push({ line, message: "no date for the opening due; today's date will be used" });
    }

    const key = `${block.toLowerCase()}|${number.toLowerCase()}`;
    if (block && number) {
      if (seen.has(key)) problems.push(`duplicate of line ${seen.get(key)} (same block and flat)`);
      else seen.set(key, line);
    }

    if (problems.length) errors.push({ line, message: problems.join("; ") });
    else rows.push(row);
  });

  if (rows.length === 0 && errors.length === 0) errors.push({ line: 2, message: "No flats found below the header row." });
  return { rows, errors, warnings };
}

type FlatRef = { number: string; block?: { name: string } | null } | null | undefined;

/** How a flat is shown everywhere: "A-101", or just "101" when the society has no blocks. */
export function flatLabel(unit: FlatRef): string {
  if (!unit) return "";
  return unit.block?.name ? `${unit.block.name}-${unit.number}` : unit.number;
}
