/** One CSV cell. Quotes when needed, and neutralises spreadsheet formulas (=, +, -, @) so an export can't run code in Excel. */
export function csvCell(value: string | number | null | undefined): string {
  let s = value === null || value === undefined ? "" : String(value);
  // A plain negative number (an amount like -12.00) can't be a formula, so it stays a number; anything else that starts
  // with a formula character is neutralised, phone numbers starting with + included.
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(s) && !/^-\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Rows to CSV text (CRLF line ends, UTF-8 BOM so Excel shows ₹ and Indian names correctly). */
export function toCsv(rows: (string | number | null | undefined)[][]): string {
  return "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
