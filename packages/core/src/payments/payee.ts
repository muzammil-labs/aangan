// Did this UPI payment go to the society? Decided here, in code, from what the screenshot says (read by the model, see
// packages/ai/src/payment.ts) and the society's saved UPI ID. A UPI ID is exact, so a different one is a real warning.
// A name is not: banks show the account's registered name, which seldom equals the society's display name, so a
// name that doesn't match is only "couldn't confirm", never "wrong account".

export type PayeeCheck = "match" | "mismatch" | "unclear";

/** "  LakeView@OkAxis " → "lakeview@okaxis". */
export const normaliseVpa = (vpa: string) => vpa.replace(/\s+/g, "").toLowerCase();

// Words that appear in most societies' names and so say nothing about which society it is.
const GENERIC = new Set([
  "the", "and", "of", "co", "op", "cooperative", "housing", "society", "welfare", "association", "residents", "resident",
  "residency", "apartments", "apartment", "owners", "flat", "flats", "community", "colony", "gated", "heights", "towers", "tower",
]);

const words = (name: string) =>
  name
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !GENERIC.has(w));

/**
 * `read` is what the screenshot showed (null / empty when not shown); `society` is the saved UPI ID and the names the
 * society goes by (its name and its UPI payee name).
 *  - A UPI ID on the screenshot decides it: the same ID is a match, any other is a mismatch.
 *  - With no ID on the screenshot, a name that shares a distinctive word with the society's is a match, anything else
 *    is unclear. A name alone never causes a mismatch.
 *  - If the society has no UPI ID saved, an ID on the screenshot can't be checked: unclear.
 */
export function payeeCheck(read: { vpa: string | null; name: string }, society: { vpa: string | null; names: string[] }): PayeeCheck {
  if (read.vpa) {
    if (!society.vpa) return "unclear";
    return normaliseVpa(read.vpa) === normaliseVpa(society.vpa) ? "match" : "mismatch";
  }
  const seen = new Set(words(read.name));
  if (seen.size === 0) return "unclear";
  const shares = society.names.some((n) => words(n).some((w) => seen.has(w)));
  return shares ? "match" : "unclear";
}
