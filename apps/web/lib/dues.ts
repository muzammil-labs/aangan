import type { SupabaseClient } from "@supabase/supabase-js";
import { billState, flatLabel, type DuesStatement, type OpenInvoice } from "@aangan/core";
import { intlTag, type Locale, type Translate } from "@/lib/i18n";

// The dues statement (public.my_dues / dues_statement, migration 0017) and the words around it.

/** Statements for every flat the signed-in person belongs to in this society: one round trip. */
export async function getMyDues(supabase: SupabaseClient, societyId: string): Promise<DuesStatement[]> {
  const { data, error } = await supabase.rpc("my_dues", { p_society: societyId });
  if (error) throw new Error(`my_dues failed: ${error.message}`);
  return (data ?? []) as DuesStatement[];
}

/** "B-304" for a statement. */
export const statementFlat = (s: Pick<DuesStatement, "block" | "number">) => flatLabel({ number: s.number, block: s.block ? { name: s.block } : null });

/** India time today (YYYY-MM-DD), for pages that don't have a statement's `today`. */
export const todayIst = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

/** Dates in the person's language. Date-only values (YYYY-MM-DD) are read as calendar dates, whatever the server's zone. */
export function dateFormats(locale: Locale) {
  const tag = intlTag(locale);
  const f = (opts: Intl.DateTimeFormatOptions) => (iso: string) =>
    iso.length === 10
      ? new Date(`${iso}T00:00:00Z`).toLocaleDateString(tag, { ...opts, timeZone: "UTC" })
      : new Date(iso).toLocaleDateString(tag, { ...opts, timeZone: "Asia/Kolkata" });
  return {
    date: f({ day: "numeric", month: "short", year: "numeric" }),
    short: f({ day: "numeric", month: "short" }),
    month: f({ month: "long", year: "numeric" }),
  };
}

/** "October 2026 maintenance", or a one-off charge's own description. */
export function billName(t: Translate, locale: Locale, inv: Pick<OpenInvoice, "kind" | "period" | "label">): string {
  if (inv.kind === "maintenance" && inv.period) return t("dues.maintenanceFor", { month: dateFormats(locale).month(inv.period) });
  return inv.label || t("dues.oneOff");
}

export const lateText = (t: Translate, days: number) => (days === 1 ? t("dues.dayLate") : t("dues.daysLate", { days }));

/** The chip on a bill: Overdue / Due today / Due / Part paid / Paid / Cancelled. */
export function billStatus(status: string, dueDate: string, today: string): { key: "overdue" | "dueToday" | "due" | "partPaid" | "paid" | "cancelled"; style: string } {
  if (status === "paid") return { key: "paid", style: "bg-brand-soft text-brand-strong" };
  if (status === "void") return { key: "cancelled", style: "bg-muted text-muted-foreground" };
  const s = billState(dueDate, today).state;
  if (s === "overdue") return { key: "overdue", style: "bg-destructive/10 text-destructive" };
  if (s === "due_today") return { key: "dueToday", style: "bg-marigold-soft text-marigold-strong" };
  return { key: status === "partially_paid" ? "partPaid" : "due", style: "bg-marigold-soft text-marigold-strong" };
}
