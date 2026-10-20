"use server";

import { answerResidentQuestion, type HelpdeskAction } from "@aangan/ai";
import { aiPhotoEnabled, takeAiQuota } from "@/lib/complaints";
import { requireSociety } from "@/lib/society";
import { societyFacts } from "@/lib/society-facts";

export type AskResult = { ok: true; answer: string; found: boolean; action: HelpdeskAction } | { ok: false; message: string };

/**
 * "Ask Aangan": answers a resident's routine question from their own society's information only, read with their own
 * permissions. The question and those facts go to Google's AI to write the answer; nothing is stored.
 */
export async function askAangan(question: string): Promise<AskResult> {
  const { supabase, user, society } = await requireSociety();
  if (!society) return { ok: false, message: "Join your society first." };
  if (!aiPhotoEnabled()) return { ok: false, message: "Ask Aangan isn't switched on for your society yet." };
  const q = String(question ?? "").replace(/\s+/g, " ").trim();
  if (q.length < 3) return { ok: false, message: "Type a question first." };
  if (q.length > 300) return { ok: false, message: "Keep the question under 300 characters." };

  if (process.env.MOCK_AI === "true") {
    return { ok: true, found: true, action: "pay_dues", answer: "Maintenance is due on the 10th of each month. Pay by UPI from the invoice under Dues, then enter the UTR." };
  }
  if (!(await takeAiQuota(supabase, society.id, "helpdesk"))) {
    return { ok: false, message: "You've asked a lot today. Try again tomorrow, or ask your committee." };
  }

  const facts = await societyFacts(supabase, user.id, society);
  const reply = await answerResidentQuestion({ societyName: society.name, facts, question: q });
  if (!reply) return { ok: false, message: "Couldn't answer right now. Try again in a minute." };
  return { ok: true, ...reply };
}
