"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isPlatformAdmin, requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export async function createSociety(formData: FormData) {
  const { user } = await requireUser();
  if (!isPlatformAdmin(user.email)) redirect("/home");

  const name = String(formData.get("name") ?? "").trim();
  const slug = String(formData.get("slug") ?? "").trim().toLowerCase();
  const upiId = String(formData.get("upi_id") ?? "").trim() || null;

  if (name.length < 2 || name.length > 120) redirect("/admin?error=name");
  if (!/^[a-z0-9-]{3,60}$/.test(slug)) redirect("/admin?error=slug");
  if (upiId && !/^[a-zA-Z0-9._-]{2,64}@[a-zA-Z]{2,64}$/.test(upiId)) redirect("/admin?error=upi");

  const admin = createAdminClient();
  const { error } = await admin.from("societies").insert({ name, slug, upi_id: upiId, upi_payee_name: upiId ? name : null });
  if (error) redirect(error.code === "23505" ? "/admin?error=taken" : "/admin?error=save");

  revalidatePath("/admin");
  redirect("/admin?created=1");
}

/** Grants the president role to an email. They become president when they next log in (or straight away on sign-up). */
export async function grantPresident(formData: FormData) {
  const { user } = await requireUser();
  if (!isPlatformAdmin(user.email)) redirect("/home");
  const society = String(formData.get("society") ?? "");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) redirect("/admin?error=email");

  const admin = createAdminClient();
  const { error } = await admin
    .from("pending_role_grants")
    .upsert({ society_id: society, email, role: "president" }, { onConflict: "society_id,email,role", ignoreDuplicates: true });
  if (error) redirect("/admin?error=save");
  revalidatePath("/admin");
  redirect("/admin?granted=1");
}
