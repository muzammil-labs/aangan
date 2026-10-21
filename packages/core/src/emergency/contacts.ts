/**
 * National emergency numbers, shown above the society's own contacts. 112 is India's single emergency number
 * (police, fire, ambulance), and Telangana routes all three through it; 100, 101 and 108 are the older numbers,
 * kept as a fallback because many people still know them. Not stored per society: nobody should be able to edit
 * them away.
 */
export const NATIONAL_NUMBERS = [
  { key: "all", phone: "112" },
  { key: "ambulance", phone: "108" },
  { key: "fire", phone: "101" },
  { key: "police", phone: "100" },
] as const;

export type NationalNumberKey = (typeof NATIONAL_NUMBERS)[number]["key"];

/** Keeps only digits, single spaces and a leading "+", the shape the database accepts: " 040-2345 6789 " → "040 2345 6789". */
export function normalisePhone(input: string): string {
  const trimmed = input.trim();
  const plus = trimmed.startsWith("+") ? "+" : "";
  return plus + trimmed.replace(/[^\d ]/g, " ").replace(/\s+/g, " ").trim();
}

/** A `tel:` link a phone can dial: telHref("040 2345 6789") → "tel:04023456789". */
export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}
