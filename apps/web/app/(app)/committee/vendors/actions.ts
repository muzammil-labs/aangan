"use server";

import { revalidatePath } from "next/cache";
import { isValidGstin, normaliseGstin, normalisePhone, parseRupeesToPaise } from "@aangan/core";
import { requireCommittee } from "@/lib/committee";
import { getT } from "@/lib/i18n-server";
import { VENDOR_CATEGORIES } from "@/lib/vendors";

export type VendorState = { ok?: string; message?: string };

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Adds a vendor, or saves changes to one (when the form carries its id). The database re-checks every rule (0022). */
export async function saveVendor(_prev: VendorState, formData: FormData): Promise<VendorState> {
  const { supabase, user, society, can } = await requireCommittee();
  const t = await getT();
  if (!can("billing.manage") && !can("society.manage")) return { message: t("vendors.readOnly") };

  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const category = String(formData.get("category") ?? "");
  const phone = normalisePhone(String(formData.get("phone") ?? ""));
  const gstin = normaliseGstin(String(formData.get("gstin") ?? ""));
  const start = String(formData.get("amc_start") ?? "");
  const end = String(formData.get("amc_end") ?? "");
  const amountText = String(formData.get("amount") ?? "").trim();
  const documentId = String(formData.get("document_id") ?? "");
  const notes = String(formData.get("notes") ?? "").trim();

  if (name.length < 2 || name.length > 120) return { message: t("vendors.errName") };
  if (!(VENDOR_CATEGORIES as readonly string[]).includes(category)) return { message: t("vendors.errCategory") };
  if (phone && !/^\+?[0-9 ]{8,16}$/.test(phone)) return { message: t("vendors.errPhone") };
  if (gstin && !isValidGstin(gstin)) return { message: t("vendors.errGstin") };
  if ((start && !DATE.test(start)) || (end && !DATE.test(end))) return { message: t("vendors.errDates") };
  if (start && end && end < start) return { message: t("vendors.errDates") };
  const amount = amountText ? parseRupeesToPaise(amountText) : null;
  if (amountText && (amount === null || amount < 0)) return { message: t("vendors.errAmount") };
  if (!end && (start || amount !== null)) return { message: t("vendors.errEndNeeded") };
  if (notes.length > 300) return { message: t("vendors.errNotes") };

  const row = {
    name,
    category,
    phone: phone || null,
    gstin: gstin || null,
    amc_start: start || null,
    amc_end: end || null,
    contract_paise: amount,
    document_id: documentId || null,
    notes: notes || null,
  };
  const { error } = id
    ? await supabase.from("vendors").update(row).eq("id", id).eq("society_id", society.id)
    : await supabase.from("vendors").insert({ ...row, society_id: society.id, created_by: user.id });
  if (error) return { message: t("vendors.errGeneric") };

  revalidatePath("/committee/vendors");
  revalidatePath("/transparency");
  return { ok: t("vendors.saved") };
}

/** Marks a vendor inactive (or active again). Vendors are never deleted, so the contract history stays. */
export async function toggleVendor(formData: FormData) {
  const { supabase, society, can } = await requireCommittee();
  if (!can("billing.manage") && !can("society.manage")) return;
  await supabase
    .from("vendors")
    .update({ active: formData.get("active") === "1" })
    .eq("id", String(formData.get("id")))
    .eq("society_id", society.id);
  revalidatePath("/committee/vendors");
  revalidatePath("/transparency");
}
