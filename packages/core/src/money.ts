// Money is always integer paise (docs/specs/database.md §1). These helpers never use floating point.

/**
 * "3,500" | "₹3,500.50" | "-1200" | "(1,200)" → paise as a bigint-safe number.
 * Returns null for empty input, throws for anything that isn't a plain rupee amount.
 */
export function parseRupeesToPaise(input: string): number | null {
  let s = input.trim();
  if (s === "") return null;
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1).trim();
  }
  s = s.replace(/^(₹|rs\.?|inr)\s*/i, "");
  if (s.startsWith("-")) {
    negative = !negative;
    s = s.slice(1).trim();
  }
  s = s.replace(/^(₹|rs\.?|inr)\s*/i, "").replace(/,/g, "");
  const m = s.match(/^(\d{1,12})(?:\.(\d{1,2}))?$/);
  if (!m) throw new Error(`"${input}" isn't a rupee amount`);
  const paise = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return negative ? -paise : paise;
}

/** 350000 → "₹3,500"; 350050 → "₹3,500.50"; Indian digit grouping. */
export function formatRupees(paise: number): string {
  const sign = paise < 0 ? "-" : "";
  const abs = Math.abs(paise);
  const rupees = Math.floor(abs / 100);
  const rest = abs % 100;
  const grouped = new Intl.NumberFormat("en-IN").format(rupees);
  return `${sign}₹${grouped}${rest ? `.${String(rest).padStart(2, "0")}` : ""}`;
}
