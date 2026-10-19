"use server";

import { revalidatePath } from "next/cache";
import { isValidVpa, parseRupeesToPaise } from "@aangan/core";
import { requireCommittee } from "@/lib/committee";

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
  if (!can("society.manage")) return { message: "Only the president or secretary can change the UPI ID." };
  const upi = String(formData.get("upi_id") ?? "").trim();
  const payee = String(formData.get("upi_payee_name") ?? "").trim().slice(0, 100);
  if (!isValidVpa(upi)) return { message: "That doesn't look like a UPI ID (example: lakeview@okaxis)." };
  const { error } = await supabase.from("societies").update({ upi_id: upi, upi_payee_name: payee || null }).eq("id", society.id);
  if (error) return { message: "Couldn't save. Try again." };
  revalidatePath("/committee/billing");
  return { ok: "UPI ID saved. Do a ₹1 test payment from GPay, PhonePe and Paytm before the first invoice." };
}

export async function addRule(_prev: BillingState, formData: FormData): Promise<BillingState> {
  const { supabase, user, society, can } = await requireCommittee();
  if (!can("billing.manage")) return { message: "Only the treasurer or president can change billing." };
  const name = String(formData.get("name") ?? "").trim();
  const method = String(formData.get("method"));
  const amount = rupees(formData.get("amount"));
  const dueDay = Number(formData.get("due_day") ?? 10);
  if (name.length < 2) return { message: "Give the charge a name, e.g. Maintenance." };
  if (!["flat", "per_sqft"].includes(method)) return { message: "Choose how it's charged." };
  if (!amount || amount <= 0) return { message: "Enter the amount in rupees." };
  if (!(dueDay >= 1 && dueDay <= 28)) return { message: "Due day must be between 1 and 28." };
  const { error } = await supabase.from("billing_rules").insert({ society_id: society.id, name, method, amount_paise: amount, due_day: dueDay, created_by: user.id });
  if (error) return { message: "Couldn't save the rule." };
  revalidatePath("/committee/billing");
  return { ok: "Rule added." };
}

export async function toggleRule(formData: FormData) {
  const { supabase, can } = await requireCommittee();
  if (!can("billing.manage")) return;
  await supabase.from("billing_rules").update({ active: formData.get("active") === "1" }).eq("id", String(formData.get("id")));
  revalidatePath("/committee/billing");
}

export async function runInvoices(_prev: BillingState, formData: FormData): Promise<BillingState> {
  const { supabase, society, can } = await requireCommittee();
  if (!can("billing.manage")) return { message: "Only the treasurer or president can issue invoices." };
  const month = String(formData.get("month") ?? "");
  if (!/^\d{4}-\d{2}$/.test(month)) return { message: "Choose a month." };
  const { data, error } = await supabase.rpc("run_invoices", { p_society: society.id, p_period: `${month}-01` });
  if (error) return { message: error.message.includes("no_rules") ? "Add a billing rule first." : "Couldn't issue invoices. Nothing was changed." };
  const r = data as { created: number; already_billed: number; missing_area: number; total_paise: number };
  revalidatePath("/committee/billing");
  const parts = [`${r.created} invoices issued`];
  if (r.already_billed) parts.push(`${r.already_billed} flats were already billed for that month`);
  if (r.missing_area) parts.push(`${r.missing_area} flats skipped because their area is missing (add it in Flats)`);
  return { ok: `${parts.join("; ")}.` };
}

export async function addCharge(_prev: BillingState, formData: FormData): Promise<BillingState> {
  const { supabase, can } = await requireCommittee();
  if (!can("billing.manage")) return { message: "Only the treasurer or president can add charges." };
  const amount = rupees(formData.get("amount"));
  if (!amount || amount <= 0) return { message: "Enter the amount in rupees." };
  const { error } = await supabase.rpc("add_charge", {
    p_unit: String(formData.get("unit")),
    p_description: String(formData.get("description") ?? ""),
    p_amount_paise: amount,
    p_due: String(formData.get("due") ?? "") || null,
  });
  if (error) return { message: "Couldn't add the charge. Check the flat, description and amount." };
  revalidatePath("/committee/billing");
  return { ok: "Charge added and the resident can see it." };
}
