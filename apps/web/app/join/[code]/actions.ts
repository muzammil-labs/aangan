"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { INVITE_RE } from "@/lib/join-redirect";

const RELATIONS = ["owner", "tenant", "family", "caretaker"];

export async function requestJoin(formData: FormData) {
  const { supabase } = await requireUser();
  const code = String(formData.get("code") ?? "");
  const unit = String(formData.get("unit") ?? "");
  const relation = String(formData.get("relation") ?? "");
  if (!INVITE_RE.test(code)) redirect("/home");
  if (!unit || !RELATIONS.includes(relation)) redirect(`/join/${code}?error=missing`);

  const { error } = await supabase.rpc("request_join", { p_code: code, p_unit: unit, p_relation: relation });
  if (error) {
    const reason = /profile_required/.test(error.message) ? "profile" : /invalid_invite/.test(error.message) ? "invite" : "save";
    redirect(reason === "profile" ? `/welcome?next=/join/${code}` : `/join/${code}?error=${reason}`);
  }
  redirect("/home");
}
