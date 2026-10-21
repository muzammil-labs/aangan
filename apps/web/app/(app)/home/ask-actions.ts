"use server";

import { answerResidentQuestion, type HelpdeskAction } from "@aangan/ai";
import { aiPhotoEnabled, takeAiQuota } from "@/lib/complaints";
import { getT } from "@/lib/i18n-server";
import { requireSociety } from "@/lib/society";
import { societyFacts } from "@/lib/society-facts";

export type AskResult = { ok: true; answer: string; found: boolean; action: HelpdeskAction } | { ok: false; message: string };

/**
 * "Ask Aangan": answers a resident's routine question from their own society's information only, read with their own
 * permissions. The question and those facts go to Google's AI to write the answer; nothing is stored.
 */
export async function askAangan(question: string): Promise<AskResult> {
  const { supabase, user, society } = await requireSociety();
  const t = await getT();
  if (!society) return { ok: false, message: t("ask.errJoin") };
  if (!aiPhotoEnabled()) return { ok: false, message: t("ask.errOff") };
  const q = String(question ?? "").replace(/\s+/g, " ").trim();
  if (q.length < 3) return { ok: false, message: t("ask.errEmpty") };
  if (q.length > 300) return { ok: false, message: t("ask.errLong") };

  if (process.env.MOCK_AI === "true") {
    return { ok: true, found: true, action: "pay_dues", answer: "Maintenance is due on the 10th of each month. Pay by UPI from the invoice under Dues, then enter the UTR." };
  }
  if (!(await takeAiQuota(supabase, society.id, "helpdesk"))) {
    return { ok: false, message: t("ask.errQuota") };
  }

  const facts = await societyFacts(supabase, user.id, society);
  const reply = await answerResidentQuestion({ societyName: society.name, facts, question: q });
  if (!reply) return { ok: false, message: t("ask.errFailed") };
  return { ok: true, ...reply };
}
