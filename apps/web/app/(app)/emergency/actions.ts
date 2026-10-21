"use server";

import { revalidatePath } from "next/cache";
import { normalisePhone } from "@aangan/core";
import { EMERGENCY_KINDS } from "@/lib/emergency";
import { getT } from "@/lib/i18n-server";
import { requireSociety } from "@/lib/society";

export type ContactState = { ok?: string; message?: string };

const canManage = (can: (p: string) => boolean) => can("society.manage") || can("tickets.manage");

/** Adds one of the society's emergency numbers (committee only; the database checks it again, 0022). */
export async function addContact(_prev: ContactState, formData: FormData): Promise<ContactState> {
  const { supabase, society, can } = await requireSociety();
  const t = await getT();
  if (!society || !canManage(can)) return { message: t("emergency.errGeneric") };

  const kind = String(formData.get("kind") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const phone = normalisePhone(String(formData.get("phone") ?? ""));
  const sort = Number(formData.get("sort") ?? 100);
  if (!(EMERGENCY_KINDS as readonly string[]).includes(kind)) return { message: t("emergency.errKind") };
  if (name.length < 2 || name.length > 80) return { message: t("emergency.errName") };
  if (!/^\+?[0-9 ]{3,16}$/.test(phone)) return { message: t("emergency.errPhone") };

  const { error } = await supabase.from("emergency_contacts").insert({
    society_id: society.id,
    kind,
    name,
    phone,
    available_24x7: formData.get("available_24x7") === "on",
    sort: Number.isInteger(sort) && sort >= 0 && sort <= 999 ? sort : 100,
  });
  if (error) return { message: t("emergency.errGeneric") };
  revalidatePath("/emergency");
  return { ok: t("emergency.added") };
}

export async function removeContact(formData: FormData) {
  const { supabase, society, can } = await requireSociety();
  if (!society || !canManage(can)) return;
  await supabase.from("emergency_contacts").delete().eq("id", String(formData.get("id"))).eq("society_id", society.id);
  revalidatePath("/emergency");
}
