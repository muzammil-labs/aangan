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
