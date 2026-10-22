"use server";

import sharp from "sharp";
import { classifyComplaintPhoto, readVoiceComplaint, VOICE_MIME_TYPES } from "@aangan/ai";
import { findSimilar, suggestTitle } from "@aangan/core";
import { CATEGORY_KEYS, COMPLAINT_CATEGORIES, aiBudgetMs, aiPhotoEnabled, takeAiQuota } from "@/lib/complaints";
import { after } from "next/server";
import { deliverNotifications } from "@/lib/outbox";
import { PhotoError, storeTicketPhoto } from "@/lib/photos";
import { allow, limitKey } from "@/lib/rate-limit";
import { requireSociety } from "@/lib/society";
import { getT } from "@/lib/i18n-server";

export type CreateTicketResult = { ok: true; id: string; photoError?: string } | { ok: false; message: string };

export async function createTicket(formData: FormData): Promise<CreateTicketResult> {
  const { supabase, user, society } = await requireSociety();
  const t = await getT();
  if (!society) return { ok: false, message: t("ticket.err.join") };

  const description = String(formData.get("description") ?? "").trim();
  const title = (String(formData.get("title") ?? "").trim() || suggestTitle(description)).slice(0, 120);
  const category = String(formData.get("category") ?? "other");
  const unitId = String(formData.get("unit") ?? "");
  const area = unitId ? "unit" : "common";

  // A resident raises a handful of complaints a day, not dozens a minute.
  if (!(await allow("ticket_create", limitKey(user.id), 15, 3600))) return { ok: false, message: t("ticket.err.slowDown") };

  if (description.length < 3) return { ok: false, message: t("ticket.err.describe") };
  if (description.length > 2000) return { ok: false, message: t("ticket.err.tooLong") };
  if (title.length < 3) return { ok: false, message: t("ticket.err.titleShort") };
  if (!CATEGORY_KEYS.includes(category)) return { ok: false, message: t("ticket.err.chooseCategory") };

  const { data, error } = await supabase
    .from("tickets")
    .insert({ society_id: society.id, unit_id: unitId || null, raised_by: user.id, area, category_key: category, title, description })
    .select("id, number")
    .single();
  if (error || !data) return { ok: false, message: t("ticket.err.saveFailed") };

  let photoError: string | undefined;
  const photo = formData.get("photo");
  if (photo instanceof File && photo.size > 0) {
    try {
      await storeTicketPhoto({ societyId: society.id, ticketId: data.id, file: photo, createdBy: user.id });
    } catch (e) {
      photoError = e instanceof PhotoError ? e.message : t("ticket.err.photoFailed");
    }
  }

  // The committee's inbox item (ticket_new) is written by the database; email it right after the response.
  after(() => deliverNotifications({ societyId: society.id }));
  return { ok: true, id: data.id, photoError };
}

export type PhotoSuggestion =
  | { ok: true; isIssue: boolean; category: string; title: string; description: string; confidence: number }
  | { ok: false };

const MOCK: PhotoSuggestion = {
  ok: true,
  isIssue: true,
  category: "plumbing",
  title: "Leaking pipe under the sink", // i18n-ok: canned MOCK_AI value for tests, never produced by the real reader
  description: "Water is dripping from a pipe joint under the sink.", // i18n-ok: canned MOCK_AI value for tests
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

  const result = await classifyComplaintPhoto({ jpegBase64: jpeg.toString("base64"), categories: COMPLAINT_CATEGORIES, budgetMs: aiBudgetMs() });
  return result ? { ok: true, ...result } : { ok: false };
}

export type VoiceSuggestion =
  | { ok: true; transcript: string; language: string; category: string; title: string; description: string; confidence: number }
  | { ok: false; reason: "unavailable" | "too_long" | "no_complaint" | "failed" };

const MOCK_VOICE: VoiceSuggestion = {
  ok: true,
  transcript: "మా బ్లాక్ బి లిఫ్ట్ నిన్నటి నుంచి పని చేయడం లేదు", // i18n-ok: canned MOCK_AI value for tests
  language: "te",
  category: "lift",
  title: "Lift not working in Block B", // i18n-ok: canned MOCK_AI value for tests
  description: "The lift in Block B has not been working since yesterday.", // i18n-ok: canned MOCK_AI value for tests
  confidence: 0.9,
};

/** About 60 seconds of speech recorded by a phone browser stays under this; longer notes are refused, not cut. */
const MAX_VOICE_BYTES = 1_500_000;

/**
 * Listens to a voice note (Telugu, Hindi, English or mixed) and suggests the complaint's category, English title and
 * description, plus what was said. Members only. The recording goes to Gemini and is not stored. Any failure returns a
 * reason, and the form keeps working by typing.
 */
export async function classifyVoice(formData: FormData): Promise<VoiceSuggestion> {
  const { supabase, society } = await requireSociety();
  if (!society || !aiPhotoEnabled()) return { ok: false, reason: "unavailable" };

  const audio = formData.get("audio");
  const mimeType = audio instanceof File ? audio.type.split(";")[0]!.trim().toLowerCase() : "";
  if (!(audio instanceof File) || audio.size === 0 || !(VOICE_MIME_TYPES as readonly string[]).includes(mimeType)) return { ok: false, reason: "failed" };
  if (audio.size > MAX_VOICE_BYTES) return { ok: false, reason: "too_long" };
  if (process.env.MOCK_AI === "true") return MOCK_VOICE;
  if (!(await takeAiQuota(supabase, society.id, "complaint_voice"))) return { ok: false, reason: "unavailable" };

  const result = await readVoiceComplaint({ audioBase64: Buffer.from(await audio.arrayBuffer()).toString("base64"), mimeType, categories: COMPLAINT_CATEGORIES });
  if (!result) return { ok: false, reason: "failed" };
  if (!result.isComplaint || result.confidence < 0.4) return { ok: false, reason: "no_complaint" };
  const { transcript, language, category, title, description, confidence } = result;
  return { ok: true, transcript, language, category, title, description, confidence };
}

export type SimilarComplaint ={ id: string; number: number; title: string; affected: number };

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

const SUPPORT_ERRORS = {
  own_ticket: "ticket.err.ownTicket",
  already_supported: "ticket.err.alreadySupported",
  not_open: "ticket.err.notOpen",
  not_common: "ticket.err.notCommon",
} as const;

/** Adds the resident's flat to an existing complaint ("me too"). */
export async function meToo(ticketId: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const { supabase } = await requireSociety();
  const t = await getT();
  const { error } = await supabase.rpc("support_ticket", { p_ticket: ticketId });
  if (!error) return { ok: true };
  const key = (Object.keys(SUPPORT_ERRORS) as (keyof typeof SUPPORT_ERRORS)[]).find((k) => error.message.includes(k));
  return { ok: false, message: key ? t(SUPPORT_ERRORS[key]) : t("ticket.err.meTooFailed") };
}
