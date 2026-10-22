import type { SupabaseClient } from "@supabase/supabase-js";
import { flatLabel, type dueStatus } from "@aangan/core";
import { intlTag, type Locale, type Translate } from "./i18n";

// Complaint categories. Keys match public.ticket_categories (migration 0003), which also holds each category's target
// fix time and default priority. These English names are what the photo-reading model is told about each category;
// residents see `categoryLabel` (the catalog) instead.
const CATEGORY_NAMES: Record<string, string> = {
  plumbing: "Plumbing / leak",
  electrical: "Electrical",
  lift: "Lift",
  water_supply: "Water supply",
  housekeeping: "Cleaning / garbage",
  security: "Security",
  parking: "Parking",
  garden: "Garden",
  pest_control: "Pest control",
  civil: "Civil / seepage / cracks",
  noise: "Noise / neighbours",
  other: "Something else",
};
export const COMPLAINT_CATEGORIES = Object.entries(CATEGORY_NAMES).map(([key, label]) => ({ key, label }));

type CategoryKey = "plumbing" | "electrical" | "lift" | "water_supply" | "housekeeping" | "security" | "parking" | "garden" | "pest_control" | "civil" | "noise" | "other";

/** A category's name in the person's language. */
export const categoryLabel = (t: Translate, key: string) => (key in CATEGORY_NAMES ? t(`ticket.category.${key as CategoryKey}`) : t("ticket.category.other"));

/** "Common area" or "Flat B-304" in the person's language. */
export const placeLabel = (t: Translate, row: Pick<ComplaintRow, "area" | "unit">) =>
  row.area === "common" ? t("job.common") : row.unit ? t("job.flat", { flat: flatLabel(row.unit) }) : "";

/** The complaint's due wording ("Overdue by 3 hours", "Due tomorrow, 10:00 am", "Expected by Fri, 23 Oct") from the numbers in `dueStatus`. */
export function dueText(t: Translate, locale: Locale, due: ReturnType<typeof dueStatus>): string {
  const d = due.detail;
  switch (d.kind) {
    case "none":
      return "";
    case "done":
      return t(d.closed ? "complaints.due.closed" : "complaints.due.fixed");
    case "overdue":
      if (d.days > 0) return t("complaints.due.overdueDays", { n: d.days });
      if (d.hours === 0) return t("complaints.due.overdueLess");
      return d.hours === 1 ? t("complaints.due.overdueHour") : t("complaints.due.overdueHours", { n: d.hours });
    case "today":
      return t("complaints.due.today", { time: d.time });
    case "tomorrow":
      return t("complaints.due.tomorrow", { time: d.time });
    case "date":
      return t("complaints.due.expected", { date: d.at.toLocaleDateString(intlTag(locale), { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short" }) });
  }
}

export const CATEGORY_KEYS: readonly string[] = COMPLAINT_CATEGORIES.map((c) => c.key);

/** AI photo reading is on when a Gemini key is set and AI_ENABLED isn't "false", or in MOCK_AI test runs. Server-only. */
export function aiPhotoEnabled(): boolean {
  if (process.env.MOCK_AI === "true") return true;
  return !!process.env.GEMINI_API_KEY && process.env.AI_ENABLED !== "false";
}

/**
 * How long the AI may take to read a photo or screenshot before the form carries on without it. Unset means the
 * package default (8 s, which fits a serverless function). AI_BUDGET_MS (3000 to 60000) lets a host with longer
 * limits, or a film made on a free Gemini key, wait longer. Server-only.
 */
export function aiBudgetMs(): number | undefined {
  const n = Number(process.env.AI_BUDGET_MS);
  return Number.isFinite(n) && n >= 3000 && n <= 60_000 ? n : undefined;
}

export type AiKind ="helpdesk" | "complaint_photo" | "bill_photo" | "notice_draft" | "complaint_triage" | "payment_screenshot" | "complaint_voice";

/**
 * Takes one unit of the person's daily AI allowance (migration 0016) before a model is called. False when today's
 * allowance is used up, or the check itself fails (so a broken check never means unlimited AI). Server-only.
 */
export async function takeAiQuota(supabase: SupabaseClient, societyId: string, kind: AiKind): Promise<boolean> {
  const { data, error } = await supabase.rpc("take_ai_quota", { p_society: societyId, p_kind: kind });
  if (error) console.error("[takeAiQuota]", error.message);
  return data === true;
}

export type ComplaintRow = {
  id: string;
  number: number;
  title: string;
  status: string;
  area: string;
  created_at: string;
  sla_due_at: string | null;
  unit: { number: string; block: { name: string } | null } | null;
  /** "Common area" or "Flat B-304". */
  place: string;
};

/**
 * Complaints for the list and its CSV export: everyone's in the society for people who manage complaints
 * (unless they ask for their own), otherwise the person's own. RLS decides what can be read either way.
 */
export async function loadComplaints(supabase: SupabaseClient, opts: { userId: string; societyId: string; all: boolean }): Promise<ComplaintRow[]> {
  let query = supabase
    .from("tickets")
    .select("id, number, title, status, area, created_at, sla_due_at, unit:units(number, block:blocks(name))")
    .eq("society_id", opts.societyId)
    .order("created_at", { ascending: false })
    .limit(500);
  if (!opts.all) query = query.eq("raised_by", opts.userId);
  const { data } = await query;
  return ((data ?? []) as unknown as Omit<ComplaintRow, "place">[]).map((t) => ({
    ...t,
    place: t.area === "common" ? "Common area" : t.unit ? `Flat ${flatLabel(t.unit)}` : "",
  }));
}
