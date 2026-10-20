"use server";

import { revalidatePath } from "next/cache";
import { normaliseUtr, parseRupeesToPaise } from "@aangan/core";
import { requireSociety } from "@/lib/society";

/** `error` is a key under utr.errors in the message catalog; the form shows it in the person's language. */
export type UtrState = { ok?: boolean; error?: "duplicate_utr" | "invalid_utr" | "invalid_date" | "invalid_amount" | "not_allowed" | "failed" };

const KNOWN = ["duplicate_utr", "invalid_utr", "invalid_date", "invalid_amount", "not_allowed"] as const;

/** The resident's "I've paid": against one bill (`invoice`) or the whole statement (`unit`). */
export async function submitUtr(_prev: UtrState, formData: FormData): Promise<UtrState> {
  const { supabase } = await requireSociety();
  const invoice = String(formData.get("invoice") ?? "");
  const unit = String(formData.get("unit") ?? "");
  const utr = normaliseUtr(String(formData.get("utr") ?? ""));
  if (!utr) return { error: "invalid_utr" };
  let amount: number | null;
  try {
    amount = parseRupeesToPaise(String(formData.get("amount") ?? ""));
  } catch {
    amount = null;
  }
  if (!amount || amount <= 0) return { error: "invalid_amount" };

  const common = { p_utr: utr, p_amount_paise: amount, p_paid_on: String(formData.get("paid_on") ?? "") };
  const { error } = invoice
    ? await supabase.rpc("submit_utr", { p_invoice: invoice, ...common })
    : await supabase.rpc("submit_flat_utr", { p_unit: unit, ...common });
  if (error) return { error: KNOWN.find((k) => error.message.includes(k)) ?? "failed" };
  if (invoice) revalidatePath(`/dues/${invoice}`);
  else revalidatePath(`/dues/pay/${unit}`);
  revalidatePath("/dues");
  return { ok: true };
}
