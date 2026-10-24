"use server";

import { revalidatePath } from "next/cache";
import { isValidVpa, parseRupeesToPaise } from "@aangan/core";
import { requireCommittee } from "@/lib/committee";
import { getT } from "@/lib/i18n-server";

export type BillingState = { ok?: string; message?: string };

function rupees(value: FormDataEntryValue | null): number | null {
  try {
    return parseRupeesToPaise(String(value ?? ""));
  } catch {
    return null;
  }
}

export async function saveUpi(_prev: BillingState, formData: FormData): Promise<BillingState> {
  const { supabase, society, can } = await requireCommittee();
  const t = await getT();
  if (!can("society.manage")) return { message: t("cm.billing.errUpiRole") };
  const upi = String(formData.get("upi_id") ?? "").trim();
  const payee = String(formData.get("upi_payee_name") ?? "").trim().slice(0, 100);
  if (!isValidVpa(upi)) return { message: t("cm.billing.errUpiBad") };
  const { error } = await supabase.from("societies").update({ upi_id: upi, upi_payee_name: payee || null }).eq("id", society.id);
  if (error) return { message: t("cm.billing.errSave") };
  revalidatePath("/committee/billing");
  return { ok: t("cm.billing.upiSaved") };
}

export async function addRule(_prev: BillingState, formData: FormData): Promise<BillingState> {
  const { supabase, user, society, can } = await requireCommittee();
  const t = await getT();
  if (!can("billing.manage")) return { message: t("cm.billing.errRuleRole") };
  const name = String(formData.get("name") ?? "").trim();
  const method = String(formData.get("method"));
  const amount = rupees(formData.get("amount"));
  const dueDay = Number(formData.get("due_day") ?? 10);
  if (name.length < 2) return { message: t("cm.billing.errRuleName") };
  if (!["flat", "per_sqft"].includes(method)) return { message: t("cm.billing.errRuleMethod") };
  if (!amount || amount <= 0) return { message: t("cm.billing.errAmount") };
  if (!(dueDay >= 1 && dueDay <= 28)) return { message: t("cm.billing.errDueDay") };
  const { error } = await supabase.from("billing_rules").insert({ society_id: society.id, name, method, amount_paise: amount, due_day: dueDay, created_by: user.id });
  if (error) return { message: t("cm.billing.errRuleSave") };
  revalidatePath("/committee/billing");
  return { ok: t("cm.billing.ruleAdded") };
}

export async function toggleRule(formData: FormData) {
  const { supabase, can } = await requireCommittee();
  if (!can("billing.manage")) return;
  await supabase.from("billing_rules").update({ active: formData.get("active") === "1" }).eq("id", String(formData.get("id")));
  revalidatePath("/committee/billing");
}

export async function runInvoices(_prev: BillingState, formData: FormData): Promise<BillingState> {
  const { supabase, society, can } = await requireCommittee();
  const t = await getT();
  if (!can("billing.manage")) return { message: t("cm.billing.errInvoiceRole") };
  const month = String(formData.get("month") ?? "");
  if (!/^\d{4}-\d{2}$/.test(month)) return { message: t("cm.billing.errMonth") };
  const { data, error } = await supabase.rpc("run_invoices", { p_society: society.id, p_period: `${month}-01` });
  if (error) return { message: error.message.includes("no_rules") ? t("cm.billing.errNoRules") : t("cm.billing.errInvoiceFail") };
  const r = data as { created: number; already_billed: number; missing_area: number; total_paise: number };
  revalidatePath("/committee/billing");
  const parts = [t("cm.billing.invIssued", { count: r.created })];
  if (r.already_billed) parts.push(t("cm.billing.invAlready", { count: r.already_billed }));
  if (r.missing_area) parts.push(t("cm.billing.invMissing", { count: r.missing_area }));
  return { ok: `${parts.join("; ")}.` };
}

export async function addCharge(_prev: BillingState, formData: FormData): Promise<BillingState> {
  const { supabase, can } = await requireCommittee();
  const t = await getT();
  if (!can("billing.manage")) return { message: t("cm.billing.errChargeRole") };
  const amount = rupees(formData.get("amount"));
  if (!amount || amount <= 0) return { message: t("cm.billing.errAmount") };
  const { error } = await supabase.rpc("add_charge", {
    p_unit: String(formData.get("unit")),
    p_description: String(formData.get("description") ?? ""),
    p_amount_paise: amount,
    p_due: String(formData.get("due") ?? "") || null,
  });
  if (error) return { message: t("cm.billing.errChargeSave") };
  revalidatePath("/committee/billing");
  return { ok: t("cm.billing.chargeAdded") };
}
