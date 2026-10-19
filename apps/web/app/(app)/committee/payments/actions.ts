"use server";

import { revalidatePath } from "next/cache";
import { parseRupeesToPaise } from "@aangan/core";
import { requireCommittee } from "@/lib/committee";
import { emailProfiles } from "@/lib/notify";

export async function confirmPayment(formData: FormData) {
  const { supabase, can } = await requireCommittee();
  if (!can("payments.confirm")) return;
  const id = String(formData.get("submission"));
  let amount: number | null = null;
  try {
    amount = parseRupeesToPaise(String(formData.get("amount") ?? ""));
  } catch {
    amount = null;
  }
  const { data: sub } = await supabase.from("utr_submissions").select("submitted_by").eq("id", id).single();
  const { data, error } = await supabase.rpc("confirm_utr", { p_submission: id, p_amount_paise: amount, p_note: null });
  if (!error && sub) {
    await emailProfiles([sub.submitted_by as string], "Payment received", "Your society has confirmed your payment. Your receipt is in Aangan.", `/dues/receipts/${data}`);
  }
  revalidatePath("/committee/payments");
}

export async function rejectPayment(formData: FormData) {
  const { supabase, can } = await requireCommittee();
  if (!can("payments.confirm")) return;
  const id = String(formData.get("submission"));
  const reason = String(formData.get("reason") ?? "").trim() || "Not found in the society's bank statement";
  const { data: sub } = await supabase.from("utr_submissions").select("submitted_by, utr").eq("id", id).single();
  const { error } = await supabase.rpc("reject_utr", { p_submission: id, p_note: reason });
  if (!error && sub) {
    await emailProfiles([sub.submitted_by as string], `Payment not found (UTR ${sub.utr})`, `${reason}. Please check the UTR or contact your treasurer.`, "/dues");
  }
  revalidatePath("/committee/payments");
}
