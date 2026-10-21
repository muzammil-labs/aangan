import type { SupabaseClient } from "@supabase/supabase-js";
import { flatLabel } from "@aangan/core";

// Complaint categories as residents see them. Keys match public.ticket_categories (migration 0003),
// which also holds each category's target fix time and default priority.
export const COMPLAINT_CATEGORIES = [
  { key: "plumbing", label: "Plumbing / leak" },
  { key: "electrical", label: "Electrical" },
  { key: "lift", label: "Lift" },
  { key: "water_supply", label: "Water supply" },
  { key: "housekeeping", label: "Cleaning / garbage" },
  { key: "security", label: "Security" },
  { key: "parking", label: "Parking" },
  { key: "garden", label: "Garden" },
  { key: "pest_control", label: "Pest control" },
  { key: "civil", label: "Civil / seepage / cracks" },
  { key: "noise", label: "Noise / neighbours" },
  { key: "other", label: "Something else" },
];

export const CATEGORY_KEYS: readonly string[] = COMPLAINT_CATEGORIES.map((c) => c.key);

/** AI photo reading is on when a Gemini key is set and AI_ENABLED isn't "false", or in MOCK_AI test runs. Server-only. */
export function aiPhotoEnabled(): boolean {
  if (process.env.MOCK_AI === "true") return true;
  return !!process.env.GEMINI_API_KEY && process.env.AI_ENABLED !== "false";
}

export type AiKind = "helpdesk" | "complaint_photo" | "bill_photo" | "notice_draft" | "complaint_triage" | "payment_screenshot";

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
