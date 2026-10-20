import { formatRupees } from "@aangan/core";

/** Balance in words: "₹4,100 due", "₹1,000 advance", "Nothing due". */
export function balanceText(paise: number): string {
  if (paise > 0) return `${formatRupees(paise)} due`;
  if (paise < 0) return `${formatRupees(-paise)} advance`;
  return "Nothing due";
}

export const monthLabel = (isoDate: string | null) =>
  isoDate ? new Date(`${isoDate}T00:00:00`).toLocaleDateString("en-IN", { month: "long", year: "numeric" }) : "One-off";
export const dateLabel = (iso: string) => new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString("en-IN", { dateStyle: "medium" });
