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

export type OfflineState = { ok?: string; message?: string };

const OFFLINE_METHODS = ["cash", "cheque", "bank_transfer"];

/** One committee member records a cash, cheque or bank-transfer receipt; another confirms it before it posts. */
export async function recordOfflinePayment(_prev: OfflineState, formData: FormData): Promise<OfflineState> {
  const { supabase, user, society, can } = await requireCommittee();
  if (!can("payments.confirm") && !can("billing.manage")) return { message: "Only the treasurer or president can record payments." };

  const unit = String(formData.get("unit") ?? "");
  const method = String(formData.get("method") ?? "");
  const receivedOn = String(formData.get("received_on") ?? "");
  const reference = String(formData.get("reference") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();
  let amount: number | null = null;
  try {
    amount = parseRupeesToPaise(String(formData.get("amount") ?? ""));
  } catch {
    amount = null;
  }

  if (!unit) return { message: "Choose the flat." };
  if (!OFFLINE_METHODS.includes(method)) return { message: "Choose how it was paid." };
  if (!amount || amount <= 0) return { message: "Enter the amount in rupees." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(receivedOn) || new Date(receivedOn) > new Date(Date.now() + 86_400_000)) return { message: "Pick the date it was received (not in the future)." };
  if (method === "cheque" && reference.length < 3) return { message: "Enter the cheque number." };
  if (reference.length > 60 || note.length > 300) return { message: "Keep the reference under 60 and the note under 300 characters." };

  const { error } = await supabase.from("offline_payments").insert({
    society_id: society.id,
    unit_id: unit,
    method,
    amount_paise: amount,
    received_on: receivedOn,
    reference: reference || null,
    note: note || null,
    recorded_by: user.id,
  });
  if (error) return { message: "Couldn't save that. Check the flat and try again." };
  revalidatePath("/committee/payments");
  return { ok: "Recorded. Another committee member must confirm it before it counts." };
}

export async function decideOfflinePayment(formData: FormData) {
  const { supabase } = await requireCommittee();
  const approve = formData.get("decision") === "confirm";
  const { error } = await supabase.rpc("decide_offline_payment", {
    p_id: String(formData.get("id")),
    p_approve: approve,
    p_note: String(formData.get("note") ?? "") || null,
  });
  if (error) console.error("[decideOfflinePayment]", error.message);
  revalidatePath("/committee/payments");
  revalidatePath("/committee");
}
