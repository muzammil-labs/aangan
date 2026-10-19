"use server";

import { suggestTitle } from "@aangan/core";
import { emailProfiles, profilesWithPermission } from "@/lib/notify";
import { PhotoError, storeTicketPhoto } from "@/lib/photos";
import { requireSociety } from "@/lib/society";

const CATEGORIES = ["plumbing", "electrical", "lift", "water_supply", "housekeeping", "security", "parking", "garden", "pest_control", "civil", "noise", "other"];

export type CreateTicketResult = { ok: true; id: string; photoError?: string } | { ok: false; message: string };

export async function createTicket(formData: FormData): Promise<CreateTicketResult> {
  const { supabase, user, society } = await requireSociety();
  if (!society) return { ok: false, message: "Join your society before reporting problems." };

  const description = String(formData.get("description") ?? "").trim();
  const title = (String(formData.get("title") ?? "").trim() || suggestTitle(description)).slice(0, 120);
  const category = String(formData.get("category") ?? "other");
  const unitId = String(formData.get("unit") ?? "");
  const area = unitId ? "unit" : "common";

  if (description.length < 3) return { ok: false, message: "Describe the problem in a few words." };
  if (description.length > 2000) return { ok: false, message: "Please keep the description under 2,000 characters." };
  if (title.length < 3) return { ok: false, message: "Add a short title." };
  if (!CATEGORIES.includes(category)) return { ok: false, message: "Choose a category." };

  const { data, error } = await supabase
    .from("tickets")
    .insert({ society_id: society.id, unit_id: unitId || null, raised_by: user.id, area, category_key: category, title, description })
    .select("id, number")
    .single();
  if (error || !data) return { ok: false, message: "We couldn't save that. Check the flat and try again." };

  let photoError: string | undefined;
  const photo = formData.get("photo");
  if (photo instanceof File && photo.size > 0) {
    try {
      await storeTicketPhoto({ societyId: society.id, ticketId: data.id, file: photo, createdBy: user.id });
    } catch (e) {
      photoError = e instanceof PhotoError ? e.message : "The photo didn't upload.";
    }
  }

  const managers = (await profilesWithPermission(society.id, "tickets.manage")).filter((id) => id !== user.id);
  await emailProfiles(managers, `New complaint #${data.number}: ${title}`, description, `/complaints/${data.id}`);
  return { ok: true, id: data.id, photoError };
}
