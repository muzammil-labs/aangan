"use server";

import { revalidatePath } from "next/cache";
import { normaliseUtr, parseRupeesToPaise } from "@aangan/core";
import { requireSociety } from "@/lib/society";

export type UtrState = { ok?: boolean; message?: string };

const MESSAGES: Record<string, string> = {
  duplicate_utr: "That UTR has already been used. Check the number in your UPI app.",
  invalid_utr: "A UTR is the 12-digit reference in your UPI app's payment details.",
  invalid_date: "The payment date looks wrong.",
  invalid_amount: "Enter the amount you paid.",
  not_allowed: "You can only submit payments for your own flat.",
};

export async function submitUtr(_prev: UtrState, formData: FormData): Promise<UtrState> {
  const { supabase } = await requireSociety();
  const invoice = String(formData.get("invoice"));
  const utr = normaliseUtr(String(formData.get("utr") ?? ""));
  if (!utr) return { message: MESSAGES.invalid_utr };
  let amount: number | null;
  try {
    amount = parseRupeesToPaise(String(formData.get("amount") ?? ""));
  } catch {
    amount = null;
  }
  if (!amount || amount <= 0) return { message: MESSAGES.invalid_amount };

  const { error } = await supabase.rpc("submit_utr", {
    p_invoice: invoice,
    p_utr: utr,
    p_amount_paise: amount,
    p_paid_on: String(formData.get("paid_on") ?? ""),
  });
  if (error) {
    const key = Object.keys(MESSAGES).find((k) => error.message.includes(k));
    return { message: key ? MESSAGES[key] : "Couldn't save that. Try again." };
  }
  revalidatePath(`/dues/${invoice}`);
  revalidatePath("/dues");
  return { ok: true };
}
