"use server";

import { revalidatePath } from "next/cache";
import { draftCommitteeNotice } from "@aangan/ai";
import { aiPhotoEnabled, takeAiQuota } from "@/lib/complaints";
import { after } from "next/server";
import { deliverNotifications } from "@/lib/outbox";
import { getT } from "@/lib/i18n-server";
import { requireSociety } from "@/lib/society";

export type NoticeState = { ok?: boolean; message?: string };

export async function postNotice(_prev: NoticeState, formData: FormData): Promise<NoticeState> {
  const { supabase, user, society, can } = await requireSociety();
  const t = await getT();
  if (!society || !can("notices.manage")) return { message: t("notices.errOnlyCommittee") };
  const title = String(formData.get("title") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  const important = formData.get("important") === "on";
  if (title.length < 3 || title.length > 140) return { message: t("notices.errTitle") };
  if (body.length < 1 || body.length > 5000) return { message: t("notices.errBody") };

  const { error } = await supabase.from("notices").insert({
    society_id: society.id,
    title,
    body,
    pinned: formData.get("pinned") === "on",
    important,
    created_by: user.id,
  });
  if (error) return { message: t("notices.errPost") };

  // Important notices are queued for email by the database (0021); send the first batch right after the response.
  if (important) after(() => deliverNotifications({ societyId: society.id }));
  revalidatePath("/notices");
  return { ok: true };
}

export async function deleteNotice(formData: FormData) {
  const { supabase, can } = await requireSociety();
  if (!can("notices.manage")) return;
  await supabase.from("notices").update({ deleted_at: new Date().toISOString() }).eq("id", String(formData.get("id")));
  revalidatePath("/notices");
}

export type DraftResult = { ok: true; title: string; body: string } | { ok: false; message: string };

/** Turns the committee's rough notes into a notice draft (optionally with Telugu below). Nothing is posted or stored. */
export async function draftNotice(notes: string, telugu: boolean): Promise<DraftResult> {
  const { supabase, society, can } = await requireSociety();
  const t = await getT();
  if (!society || !can("notices.manage")) return { ok: false, message: t("notices.errOnlyCommittee") };
  if (!aiPhotoEnabled()) return { ok: false, message: t("notices.errAiOff") };
  const text = String(notes ?? "").trim();
  if (text.length < 3) return { ok: false, message: t("notices.errNotesShort") };
  if (text.length > 1000) return { ok: false, message: t("notices.errNotesLong") };
  if (process.env.MOCK_AI === "true") {
    // i18n-ok: canned mock draft, only returned when MOCK_AI=true (tests and CI)
    return { ok: true, title: "Water supply off on Sunday, 10 am to 2 pm", body: "Water supply will be off on Sunday from 10 am to 2 pm for tank cleaning. Please store water.\n\nManaging Committee" };
  }
  if (!(await takeAiQuota(supabase, society.id, "notice_draft"))) return { ok: false, message: t("notices.errQuota") };
  const draft = await draftCommitteeNotice({ societyName: society.name, notes: text, telugu: !!telugu });
  return draft ? { ok: true, ...draft } : { ok: false, message: t("notices.errDraft") };
}
