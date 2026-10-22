"use server";

import sharp from "sharp";
import { revalidatePath } from "next/cache";
import { readPaymentScreenshot, type PaymentStatus } from "@aangan/ai";
import { istToday, normaliseUtr, parseRupeesToPaise, payeeCheck, type PayeeCheck } from "@aangan/core";
import { aiBudgetMs, aiPhotoEnabled, takeAiQuota } from "@/lib/complaints";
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

export type ScreenshotReading =
  | {
      ok: true;
      utr: string;
      /** Rupees as "2750.00", or "" when the screenshot didn't show it. */
      amount: string;
      /** YYYY-MM-DD, or "". */
      date: string;
      status: PaymentStatus | null;
      /** Who the screenshot says was paid. */
      payee: { vpa: string | null; name: string };
      /** Whether that is the society's UPI ID (decided in code, not by the model). */
      check: PayeeCheck;
      society: string;
    }
  | { ok: false; reason: "off" | "limit" | "unreadable" | "not_payment" };

/**
 * Reads a UPI payment screenshot with AI and suggests the UTR, amount and date, and says whether the money went to the
 * society's UPI ID. For any member of the society. The picture is re-encoded on the server (dropping metadata) before it
 * leaves, and is not stored. It fills a form the resident still checks and sends; the treasurer still confirms the payment
 * against the bank, so a screenshot never confirms anything (docs/specs/security.md §3).
 */
export async function readScreenshot(formData: FormData): Promise<ScreenshotReading> {
  const { supabase, society } = await requireSociety();
  if (!society || !aiPhotoEnabled()) return { ok: false, reason: "off" };
  const photo = formData.get("photo");
  if (!(photo instanceof File) || photo.size === 0 || photo.size > 8 * 1024 * 1024 || !photo.type.startsWith("image/")) return { ok: false, reason: "unreadable" };

  const { data: soc } = await supabase.from("societies").select("name, upi_id, upi_payee_name").eq("id", society.id).single();
  const mine = { vpa: (soc?.upi_id as string | null) ?? null, names: [soc?.name, soc?.upi_payee_name].filter((n): n is string => !!n) };

  if (process.env.MOCK_AI === "true") {
    const payee = { vpa: mine.vpa, name: mine.names[0] ?? "" };
    return { ok: true, utr: "432112345678", amount: "2750.00", date: istToday(), status: "success", payee, check: payeeCheck(payee, mine), society: society.name };
  }
  if (!(await takeAiQuota(supabase, society.id, "payment_screenshot"))) return { ok: false, reason: "limit" };

  let jpeg: Buffer;
  try {
    // Small print on a payment screen needs some detail; metadata (location, device) is dropped by the re-encode.
    jpeg = await sharp(Buffer.from(await photo.arrayBuffer()), { limitInputPixels: 40_000_000 })
      .rotate()
      .resize({ width: 1280, height: 1600, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 80 })
      .toBuffer();
  } catch {
    return { ok: false, reason: "unreadable" };
  }
  const r = await readPaymentScreenshot({ jpegBase64: jpeg.toString("base64"), today: istToday(), budgetMs: aiBudgetMs() });
  if (!r) return { ok: false, reason: "unreadable" };
  if (!r.isPayment) return { ok: false, reason: "not_payment" };
  const payee = { vpa: r.payeeVpa, name: r.payeeName };
  return {
    ok: true,
    utr: r.utr ?? "",
    amount: r.amountPaise === null ? "" : (r.amountPaise / 100).toFixed(2),
    date: r.date ?? "",
    status: r.status,
    payee,
    check: payeeCheck(payee, mine),
    society: society.name,
  };
}
