import type { SupabaseClient } from "@supabase/supabase-js";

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

export type AiKind = "helpdesk" | "complaint_photo" | "bill_photo" | "notice_draft";

/**
 * Takes one unit of the person's daily AI allowance (migration 0016) before a model is called. False when today's
 * allowance is used up, or the check itself fails (so a broken check never means unlimited AI). Server-only.
 */
export async function takeAiQuota(supabase: SupabaseClient, societyId: string, kind: AiKind): Promise<boolean> {
  const { data, error } = await supabase.rpc("take_ai_quota", { p_society: societyId, p_kind: kind });
  if (error) console.error("[takeAiQuota]", error.message);
  return data === true;
}
