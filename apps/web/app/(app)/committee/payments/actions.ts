"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { flatLabel, matchSubmissions, parseRupeesToPaise, parseStatement } from "@aangan/core";
import { requireCommittee } from "@/lib/committee";
import { after } from "next/server";
import { deliverNotifications } from "@/lib/outbox";

export async function confirmPayment(formData: FormData) {
  const { supabase, society, can } = await requireCommittee();
  if (!can("payments.confirm")) return;
  const id = String(formData.get("submission"));
  let amount: number | null = null;
  try {
    amount = parseRupeesToPaise(String(formData.get("amount") ?? ""));
  } catch {
    amount = null;
  }
  // The resident's receipt notice (payment_confirmed) is written by the database; email it after the response.
  const { error } = await supabase.rpc("confirm_utr", { p_submission: id, p_amount_paise: amount, p_note: null });
  if (!error) after(() => deliverNotifications({ societyId: society.id }));
  revalidatePath("/committee/payments");
}

export async function rejectPayment(formData: FormData) {
  const { supabase, society, can } = await requireCommittee();
  if (!can("payments.confirm")) return;
  const id = String(formData.get("submission"));
  const reason = String(formData.get("reason") ?? "").trim() || "Not found in the society's bank statement";
  const { error } = await supabase.rpc("reject_utr", { p_submission: id, p_note: reason });
  if (!error) after(() => deliverNotifications({ societyId: society.id }));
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

export type AdjustmentState = { ok?: string; message?: string };

/** One member who manages billing records a correction to a flat's balance; another approves it before it posts. */
export async function recordAdjustment(_prev: AdjustmentState, formData: FormData): Promise<AdjustmentState> {
  const { supabase, user, society, can } = await requireCommittee();
  if (!can("billing.manage")) return { message: "Only the treasurer or president can correct a balance." };

  const unit = String(formData.get("unit") ?? "");
  const direction = String(formData.get("direction") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();
  let amount: number | null = null;
  try {
    amount = parseRupeesToPaise(String(formData.get("amount") ?? ""));
  } catch {
    amount = null;
  }

  if (!unit) return { message: "Choose the flat." };
  if (direction !== "charge" && direction !== "credit") return { message: "Choose whether the flat owes more or less." };
  if (!amount || amount <= 0) return { message: "Enter the amount in rupees." };
  if (reason.length < 3 || reason.length > 200) return { message: "Write the reason (3 to 200 characters). The flat's residents will see it." };

  const { error } = await supabase.from("money_adjustments").insert({
    society_id: society.id,
    unit_id: unit,
    direction,
    amount_paise: amount,
    reason,
    recorded_by: user.id,
  });
  if (error) return { message: "Couldn't save that. Check the flat and try again." };
  revalidatePath("/committee/payments");
  return { ok: "Recorded. Another committee member must approve it before the balance changes." };
}

export async function decideAdjustment(formData: FormData) {
  const { supabase, society } = await requireCommittee();
  const { error } = await supabase.rpc("decide_adjustment", {
    p_id: String(formData.get("id")),
    p_approve: formData.get("decision") === "approve",
    p_note: null,
  });
  if (error) console.error("[decideAdjustment]", error.message);
  else after(() => deliverNotifications({ societyId: society.id }));
  revalidatePath("/committee/payments");
  revalidatePath("/committee/dues");
}

export type StatementRow = {
  id: string;
  flat: string;
  person: string;
  utr: string;
  amountPaise: number;
  status: "match" | "amount_differs" | "not_found";
  statementAmountPaise?: number;
};
export type StatementState = { message?: string; rows?: StatementRow[]; credits?: number };

const MAX_STATEMENT_BYTES = 2 * 1024 * 1024;

/** Reads the bank statement a treasurer uploads and matches it to the pending UPI payments. Nothing is confirmed here. */
export async function matchStatement(_prev: StatementState, formData: FormData): Promise<StatementState> {
  const { supabase, society, can } = await requireCommittee();
  if (!can("payments.confirm")) return { message: "Only the treasurer can confirm payments." };

  const file = formData.get("statement");
  if (!(file instanceof File) || file.size === 0) return { message: "Choose your bank statement (a CSV file)." };
  if (file.size > MAX_STATEMENT_BYTES) return { message: "That file is over 2 MB. Download a shorter date range from your bank and try again." };

  const parsed = parseStatement(await file.text());
  if (!parsed.ok) return { message: parsed.error };

  const { data } = await supabase
    .from("utr_submissions")
    .select("id, utr, amount_paise, unit:units(number, block:blocks(name)), person:profiles!utr_submissions_submitted_by_fkey(full_name)")
    .eq("society_id", society.id)
    .eq("status", "submitted")
    .order("created_at")
    .limit(300);
  const pending = (data ?? []) as unknown as { id: string; utr: string; amount_paise: number; unit: { number: string; block: { name: string } | null } | null; person: { full_name: string } | null }[];
  if (pending.length === 0) return { message: "No UPI payments are waiting to be confirmed.", credits: parsed.entries.length };

  const matches = matchSubmissions(parsed.entries, pending.map((p) => ({ id: p.id, utr: p.utr, amountPaise: Number(p.amount_paise) })));
  const byId = new Map(pending.map((p) => [p.id, p]));
  const rows: StatementRow[] = matches.map((m) => {
    const p = byId.get(m.submissionId)!;
    return {
      id: p.id,
      flat: p.unit ? flatLabel(p.unit) : "—",
      person: p.person?.full_name ?? "Resident",
      utr: p.utr,
      amountPaise: Number(p.amount_paise),
      status: m.status,
      statementAmountPaise: m.statementAmountPaise,
    };
  });
  return { rows, credits: parsed.entries.length };
}

/** Confirms the ticked, matched payments one by one through the same database function as a manual confirmation. */
export async function confirmMatched(formData: FormData) {
  const { supabase, society, can } = await requireCommittee();
  if (!can("payments.confirm")) redirect("/committee/payments");
  const ids = formData.getAll("id").map(String).filter((id) => /^[0-9a-f-]{36}$/i.test(id)).slice(0, 200);
  let confirmed = 0;
  for (const id of ids) {
    const { error } = await supabase.rpc("confirm_utr", { p_submission: id, p_amount_paise: null, p_note: "Matched with the bank statement" });
    if (!error) confirmed++;
  }
  // One delivery run after the whole batch: each resident gets one email, however many receipts.
  if (confirmed > 0) after(() => deliverNotifications({ societyId: society.id }));
  revalidatePath("/committee/payments");
  revalidatePath("/committee");
  redirect(`/committee/payments?confirmed=${confirmed}&of=${ids.length}`);
}
