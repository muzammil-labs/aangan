"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n-server";
import { createAdminClient } from "@/lib/supabase/admin";

export type AccountState = { ok?: string; message?: string };

const LANGS = ["en", "te", "hi", "ur"];

/** Correct your own details (DPDP right to correction). */
export async function updateProfile(_prev: AccountState, formData: FormData): Promise<AccountState> {
  const { supabase, user } = await requireUser();
  const fullName = String(formData.get("full_name") ?? "").trim();
  const lang = String(formData.get("preferred_lang") ?? "en");
  if (fullName.length < 1 || fullName.length > 120) return { message: "Enter your name (up to 120 characters)." };
  if (!LANGS.includes(lang)) return { message: "Choose a language." };
  const { error } = await supabase.from("profiles").update({ full_name: fullName, preferred_lang: lang }).eq("id", user.id);
  if (error) return { message: "Couldn't save that. Try again." };
  revalidatePath("/", "layout");
  return { ok: "Saved." };
}

/** Which notifications reach the person by email (migration 0021). Everything still lands in the in-app inbox. */
export async function saveEmailPrefs(_prev: AccountState, formData: FormData): Promise<AccountState> {
  const { supabase, user } = await requireUser();
  const t = await getT();
  const { error } = await supabase.from("notification_prefs").upsert({
    profile_id: user.id,
    email_money: formData.get("email_money") === "on",
    email_complaints: formData.get("email_complaints") === "on",
    email_notices: formData.get("email_notices") === "on",
  });
  if (error) return { message: t("notifications.errSave") };
  revalidatePath("/account");
  return { ok: t("notifications.saved") };
}

/** Switches the interface language from the account menu. */
export async function setLanguage(lang: string): Promise<void> {
  if (!LANGS.includes(lang)) return;
  const { supabase, user } = await requireUser();
  await supabase.from("profiles").update({ preferred_lang: lang }).eq("id", user.id);
  revalidatePath("/", "layout");
}

/** Deletes the account: personal data goes (database function), then the login itself, then the session. */
export async function deleteAccount(_prev: AccountState, formData: FormData): Promise<AccountState> {
  const { supabase, user } = await requireUser();
  if (formData.get("confirm") !== "on") return { message: "Tick the box to confirm." };

  const { error } = await supabase.rpc("delete_my_account");
  if (error) {
    if (error.message.includes("committee_role")) {
      return { message: "You're the president, secretary or treasurer. Hand that role to someone else in Committee, Members first, then delete your account." };
    }
    return { message: "Couldn't delete your account. Try again, or ask your committee." };
  }
  // Soft delete keeps the user id (so the society's records still point somewhere) but removes the login and email.
  await createAdminClient().auth.admin.deleteUser(user.id, true);
  await supabase.auth.signOut();
  redirect("/account/delete?done=1");
}
