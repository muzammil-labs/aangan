"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailProfiles } from "@/lib/notify";
import { requireSociety } from "@/lib/society";

export type NoticeState = { ok?: boolean; message?: string };

export async function postNotice(_prev: NoticeState, formData: FormData): Promise<NoticeState> {
  const { supabase, user, society, can } = await requireSociety();
  if (!society || !can("notices.manage")) return { message: "Only the committee can post notices." };
  const title = String(formData.get("title") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  const important = formData.get("important") === "on";
  if (title.length < 3 || title.length > 140) return { message: "Give the notice a title (3–140 characters)." };
  if (body.length < 1 || body.length > 5000) return { message: "Write the notice (up to 5,000 characters)." };

  const { error } = await supabase.from("notices").insert({
    society_id: society.id,
    title,
    body,
    pinned: formData.get("pinned") === "on",
    important,
    created_by: user.id,
  });
  if (error) return { message: "Couldn't post the notice. Try again." };

  if (important) {
    const { data } = await createAdminClient().from("memberships").select("profile_id").eq("society_id", society.id).eq("status", "active");
    const ids = [...new Set((data ?? []).map((m) => m.profile_id as string))].filter((id) => id !== user.id);
    await emailProfiles(ids, `${society.name}: ${title}`, body, "/notices", 500);
  }
  revalidatePath("/notices");
  return { ok: true };
}

export async function deleteNotice(formData: FormData) {
  const { supabase, can } = await requireSociety();
  if (!can("notices.manage")) return;
  await supabase.from("notices").update({ deleted_at: new Date().toISOString() }).eq("id", String(formData.get("id")));
  revalidatePath("/notices");
}
