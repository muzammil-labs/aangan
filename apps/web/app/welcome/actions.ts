"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { safeNext } from "@/lib/join-redirect";

const NOTICE_VERSION = "2026-10-draft";

export async function createProfile(formData: FormData) {
  const { supabase, user } = await requireUser();
  const fullName = String(formData.get("full_name") ?? "").trim();
  const lang = String(formData.get("lang") ?? "en");
  const consent = formData.get("consent") === "on";

  if (fullName.length < 1 || fullName.length > 120) redirect("/welcome?error=name");
  if (!consent) redirect("/welcome?error=consent");

  const { error } = await supabase.from("profiles").insert({
    id: user.id,
    full_name: fullName,
    email: user.email ?? null,
    preferred_lang: ["en", "te", "hi", "ur"].includes(lang) ? lang : "en",
  });
  if (error && error.code !== "23505") redirect("/welcome?error=save");

  await supabase.from("consents").insert({ profile_id: user.id, purpose: "privacy_notice", notice_version: NOTICE_VERSION });
  // If the platform admin granted this email a role (e.g. the first president), join that society now.
  await supabase.rpc("claim_role_grants");
  redirect(safeNext(String(formData.get("next") ?? "")));
}
