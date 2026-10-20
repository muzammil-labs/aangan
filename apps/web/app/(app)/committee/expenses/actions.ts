"use server";

import { revalidatePath } from "next/cache";
import { parseRupeesToPaise } from "@aangan/core";
import { requireCommittee } from "@/lib/committee";
import { EXPENSE_KEYS } from "@/lib/expenses";

export type ExpenseState = { ok?: string; message?: string };

export async function recordExpense(_prev: ExpenseState, formData: FormData): Promise<ExpenseState> {
  const { supabase, user, society, can } = await requireCommittee();
  if (!can("billing.manage")) return { message: "Only the treasurer or president can record expenses." };

  const category = String(formData.get("category") ?? "");
  const description = String(formData.get("description") ?? "").trim();
  const vendor = String(formData.get("vendor") ?? "").trim();
  const spentOn = String(formData.get("spent_on") ?? "");
  let amount: number | null = null;
  try {
    amount = parseRupeesToPaise(String(formData.get("amount") ?? ""));
  } catch {
    amount = null;
  }

  if (!EXPENSE_KEYS.includes(category)) return { message: "Choose a category." };
  if (description.length < 3 || description.length > 200) return { message: "Describe what was paid for (3–200 characters)." };
  if (vendor.length > 120) return { message: "Keep the vendor name under 120 characters." };
  if (!amount || amount <= 0) return { message: "Enter the amount in rupees." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(spentOn) || new Date(spentOn) > new Date(Date.now() + 86_400_000)) return { message: "Pick the date it was paid (not in the future)." };

  const { error } = await supabase.from("expenses").insert({
    society_id: society.id,
    spent_on: spentOn,
    category,
    description,
    vendor: vendor || null,
    amount_paise: amount,
    recorded_by: user.id,
  });
  if (error) return { message: "Couldn't save that. Check the details and try again." };
  revalidatePath("/committee/expenses");
  return { ok: "Recorded. Another committee member needs to approve it before residents see it." };
}

export async function decideExpense(formData: FormData) {
  const { supabase } = await requireCommittee();
  const approve = formData.get("decision") === "approve";
  const { error } = await supabase.rpc("decide_expense", {
    p_expense: String(formData.get("id")),
    p_approve: approve,
    p_note: String(formData.get("note") ?? "") || null,
  });
  // A refused decision (own entry, already decided) leaves the list as it is; the page doesn't offer those buttons.
  if (error) console.error("[decideExpense]", error.message);
  revalidatePath("/committee/expenses");
  revalidatePath("/transparency");
}
