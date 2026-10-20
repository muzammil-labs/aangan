"use server";

import sharp from "sharp";
import { classifyComplaintPhoto } from "@aangan/ai";
import { findSimilar, suggestTitle } from "@aangan/core";
import { CATEGORY_KEYS, COMPLAINT_CATEGORIES, aiPhotoEnabled, takeAiQuota } from "@/lib/complaints";
import { emailProfiles, profilesWithPermission } from "@/lib/notify";
import { PhotoError, storeTicketPhoto } from "@/lib/photos";
import { requireSociety } from "@/lib/society";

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
  if (description.length > 2000) return { ok: false, message: "Keep the description under 2,000 characters." };
  if (title.length < 3) return { ok: false, message: "Add a short title." };
  if (!CATEGORY_KEYS.includes(category)) return { ok: false, message: "Choose a category." };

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

export type PhotoSuggestion =
  | { ok: true; isIssue: boolean; category: string; title: string; description: string; confidence: number }
  | { ok: false };

const MOCK: PhotoSuggestion = {
  ok: true,
  isIssue: true,
  category: "plumbing",
  title: "Leaking pipe under the sink",
  description: "Water is dripping from a pipe joint under the sink.",
  confidence: 0.9,
};

/**
 * Reads a complaint photo with AI and suggests the category, title and description. Only for members
 * of a society; the photo is re-encoded small (dropping location data) before it leaves our server,
 * and nothing is stored. Any failure returns { ok: false } and the form keeps its keyword suggestion.
 */
export async function classifyPhoto(formData: FormData): Promise<PhotoSuggestion> {
  const { supabase, society } = await requireSociety();
  if (!society || !aiPhotoEnabled()) return { ok: false };

  const photo = formData.get("photo");
  if (!(photo instanceof File) || photo.size === 0 || photo.size > 8 * 1024 * 1024 || !photo.type.startsWith("image/")) {
    return { ok: false };
  }
  if (process.env.MOCK_AI === "true") return MOCK;
  if (!(await takeAiQuota(supabase, society.id, "complaint_photo"))) return { ok: false };

  let jpeg: Buffer;
  try {
    jpeg = await sharp(Buffer.from(await photo.arrayBuffer()), { limitInputPixels: 40_000_000 })
      .rotate()
      .resize({ width: 768, height: 768, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 75 })
      .toBuffer();
  } catch {
    return { ok: false };
  }

  const result = await classifyComplaintPhoto({ jpegBase64: jpeg.toString("base64"), categories: COMPLAINT_CATEGORIES });
  return result ? { ok: true, ...result } : { ok: false };
}

export type SimilarComplaint = { id: string; number: number; title: string; affected: number };

/** Open common-area complaints that look like the same problem, so the resident can add "me too" instead of a duplicate. */
export async function similarComplaints(text: string, category: string): Promise<SimilarComplaint[]> {
  const { supabase, society } = await requireSociety();
  if (!society || text.trim().length < 6) return [];
  const { data } = await supabase
    .from("tickets")
    .select("id, number, title, description, category_key, supporters:ticket_supporters(count)")
    .eq("society_id", society.id)
    .eq("area", "common")
    .in("status", ["open", "assigned", "in_progress"])
    .order("created_at", { ascending: false })
    .limit(100);
  const rows = (data ?? []) as unknown as { id: string; number: number; title: string; description: string | null; category_key: string; supporters: { count: number }[] }[];
  const ranked = findSimilar(text.slice(0, 500), CATEGORY_KEYS.includes(category) ? category : null,
    rows.map((r) => ({ id: r.id, text: `${r.title} ${r.description ?? ""}`, category: r.category_key })));
  return ranked.map((m) => {
    const r = rows.find((x) => x.id === m.id)!;
    return { id: r.id, number: r.number, title: r.title, affected: 1 + (r.supporters?.[0]?.count ?? 0) };
  });
}

const SUPPORT_ERRORS: Record<string, string> = {
  own_ticket: "That's your own complaint.",
  already_supported: "You've already added your flat to this one.",
  not_open: "That complaint is already fixed or closed.",
  not_common: "Only common-area complaints can be shared.",
};

/** Adds the resident's flat to an existing complaint ("me too"). */
export async function meToo(ticketId: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const { supabase } = await requireSociety();
  const { error } = await supabase.rpc("support_ticket", { p_ticket: ticketId });
  if (!error) return { ok: true };
  const key = Object.keys(SUPPORT_ERRORS).find((k) => error.message.includes(k));
  return { ok: false, message: key ? SUPPORT_ERRORS[key] : "Couldn't add your flat. Try again." };
}
