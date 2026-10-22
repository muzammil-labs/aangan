"use server";

import sharp from "sharp";
import { revalidatePath } from "next/cache";
import { readExpenseBill } from "@aangan/ai";
import { istToday, parseRupeesToPaise } from "@aangan/core";
import { aiPhotoEnabled, takeAiQuota } from "@/lib/complaints";
import { requireCommittee } from "@/lib/committee";
import { EXPENSE_CATEGORIES, EXPENSE_KEYS } from "@/lib/expenses";
import { getT } from "@/lib/i18n-server";

export type ExpenseState = { ok?: string; message?: string };

export async function recordExpense(_prev: ExpenseState, formData: FormData): Promise<ExpenseState> {
  const { supabase, user, society, can } = await requireCommittee();
  const t = await getT();
  if (!can("billing.manage")) return { message: t("cm.expenses.errOnlyBilling") };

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

  if (!EXPENSE_KEYS.includes(category)) return { message: t("cm.expenses.errCategory") };
  if (description.length < 3 || description.length > 200) return { message: t("cm.expenses.errDescribe") };
  if (vendor.length > 120) return { message: t("cm.expenses.errVendor") };
  if (!amount || amount <= 0) return { message: t("cm.expenses.errAmount") };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(spentOn) || new Date(spentOn) > new Date(Date.now() + 86_400_000)) return { message: t("cm.expenses.errDate") };

  const { error } = await supabase.from("expenses").insert({
    society_id: society.id,
    spent_on: spentOn,
    category,
    description,
    vendor: vendor || null,
    amount_paise: amount,
    recorded_by: user.id,
  });
  if (error) return { message: t("cm.expenses.errSave") };
  revalidatePath("/committee/expenses");
  return { ok: t("cm.expenses.recorded") };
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

export type BillSuggestion =
  | { ok: true; isBill: boolean; vendor: string; amount: string; date: string; category: string; description: string }
  | { ok: false };

/**
 * Reads a photo of a bill with AI and suggests the expense details. Treasurer and president only; the photo is
 * re-encoded on the server (dropping location data) before it leaves, and is not stored. Any failure returns { ok: false }.
 */
export async function readBill(formData: FormData): Promise<BillSuggestion> {
  const { supabase, society, can } = await requireCommittee();
  if (!can("billing.manage") || !aiPhotoEnabled()) return { ok: false };
  const photo = formData.get("photo");
  if (!(photo instanceof File) || photo.size === 0 || photo.size > 8 * 1024 * 1024 || !photo.type.startsWith("image/")) return { ok: false };
  if (process.env.MOCK_AI === "true") {
    return { ok: true, isBill: true, vendor: "TSSPDCL", amount: "38500.00", date: istToday(), category: "electricity", description: "Power bill for common areas" }; // i18n-ok: test-only canned reading
  }
  if (!(await takeAiQuota(supabase, society.id, "bill_photo"))) return { ok: false };
  let jpeg: Buffer;
  try {
    // Bills need more detail than complaint photos to read small print.
    jpeg = await sharp(Buffer.from(await photo.arrayBuffer()), { limitInputPixels: 40_000_000 })
      .rotate()
      .resize({ width: 1280, height: 1280, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 80 })
      .toBuffer();
  } catch {
    return { ok: false };
  }
  const r = await readExpenseBill({ jpegBase64: jpeg.toString("base64"), categories: [...EXPENSE_CATEGORIES], today: istToday() });
  if (!r) return { ok: false };
  return {
    ok: true,
    isBill: r.isBill,
    vendor: r.vendor,
    amount: r.amountPaise === null ? "" : (r.amountPaise / 100).toFixed(2),
    date: r.date ?? "",
    category: r.category,
    description: r.description,
  };
}
