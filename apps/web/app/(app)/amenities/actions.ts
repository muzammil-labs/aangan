"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSociety } from "@/lib/society";

export type AmenityState = { ok?: string; message?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const SLOTS = [30, 60, 90, 120, 180, 240];

export async function createAmenity(_prev: AmenityState, formData: FormData): Promise<AmenityState> {
  const { supabase, user, society, can } = await requireSociety();
  if (!society || !can("notices.manage")) return { message: "Only the committee can add amenities." };

  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const open = String(formData.get("open_time") ?? "");
  const close = String(formData.get("close_time") ?? "");
  const slot = Number(formData.get("slot_minutes"));
  const advance = Number(formData.get("advance_days"));

  if (name.length < 2 || name.length > 80) return { message: "Give the amenity a name (2–80 characters)." };
  if (description.length > 500) return { message: "Keep the description under 500 characters." };
  if (!TIME.test(open) || !TIME.test(close) || close <= open) return { message: "Closing time must be after opening time." };
  if (!SLOTS.includes(slot)) return { message: "Choose a slot length." };
  if (!(advance >= 1 && advance <= 60)) return { message: "Residents can book 1 to 60 days ahead." };
  // The last slot must end by closing time, and slots start from opening time.
  const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  if (mins(close) - mins(open) < slot) return { message: "The slot is longer than the opening hours." };

  const { error } = await supabase.from("amenities").insert({
    society_id: society.id,
    name,
    description: description || null,
    open_time: open,
    close_time: close,
    slot_minutes: slot,
    advance_days: advance,
    created_by: user.id,
  });
  if (error) return { message: "Couldn't save that. Try again." };
  revalidatePath("/amenities");
  return { ok: `${name} added. Residents can book it now.` };
}

export async function setAmenityActive(formData: FormData) {
  const { supabase, can } = await requireSociety();
  if (!can("notices.manage")) return;
  await supabase.from("amenities").update({ active: formData.get("active") === "true" }).eq("id", String(formData.get("id")));
  revalidatePath("/amenities");
}

// Database error → short code shown on the page (the page maps codes to sentences).
const RESULT: Record<string, string> = {
  slot_taken: "taken",
  in_the_past: "past",
  too_far_ahead: "far",
  outside_hours: "hours",
  limit_reached: "limit",
  not_allowed: "denied",
  already_cancelled: "gone",
  already_started: "started",
};
const codeOf = (message: string) => RESULT[Object.keys(RESULT).find((k) => message.includes(k)) ?? ""] ?? "failed";

export async function bookSlot(formData: FormData) {
  const { supabase } = await requireSociety();
  const amenity = String(formData.get("amenity"));
  const date = String(formData.get("date") ?? "");
  if (!UUID.test(amenity) || !DATE.test(date)) redirect("/amenities");
  const { error } = await supabase.rpc("book_amenity", {
    p_amenity: amenity,
    p_unit: String(formData.get("unit")),
    p_start: String(formData.get("start")),
    p_note: String(formData.get("note") ?? "") || null,
  });
  revalidatePath("/amenities");
  redirect(`/amenities/${amenity}?date=${encodeURIComponent(date)}&r=${error ? codeOf(error.message) : "booked"}`);
}

export async function cancelBooking(formData: FormData) {
  const { supabase } = await requireSociety();
  const amenity = String(formData.get("amenity"));
  const date = String(formData.get("date") ?? "");
  if (!UUID.test(amenity) || !DATE.test(date)) redirect("/amenities");
  const { error } = await supabase.rpc("cancel_booking", { p_booking: String(formData.get("id")) });
  revalidatePath("/amenities");
  redirect(`/amenities/${amenity}?date=${encodeURIComponent(date)}&r=${error ? codeOf(error.message) : "cancelled"}`);
}
