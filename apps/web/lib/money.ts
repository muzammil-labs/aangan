import { formatRupees } from "@aangan/core";

export const INVOICE_STATUS: Record<string, { label: string; style: string }> = {
  issued: { label: "Due", style: "bg-marigold-soft text-marigold-strong" },
  partially_paid: { label: "Part paid", style: "bg-marigold-soft text-marigold-strong" },
  paid: { label: "Paid", style: "bg-brand-soft text-brand-strong" },
  void: { label: "Cancelled", style: "bg-muted text-muted-foreground" },
};

export const UTR_STATUS: Record<string, { label: string; style: string }> = {
  submitted: { label: "Waiting for treasurer", style: "bg-marigold-soft text-marigold-strong" },
  confirmed: { label: "Confirmed", style: "bg-brand-soft text-brand-strong" },
  rejected: { label: "Not found — contact treasurer", style: "bg-destructive/10 text-destructive" },
};

/** Balance in words: "₹4,100 due", "₹1,000 advance", "Nothing due". */
export function balanceText(paise: number): string {
  if (paise > 0) return `${formatRupees(paise)} due`;
  if (paise < 0) return `${formatRupees(-paise)} advance`;
  return "Nothing due";
}

export const monthLabel = (isoDate: string | null) =>
  isoDate ? new Date(`${isoDate}T00:00:00`).toLocaleDateString("en-IN", { month: "long", year: "numeric" }) : "One-off";
export const dateLabel = (iso: string) => new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString("en-IN", { dateStyle: "medium" });
