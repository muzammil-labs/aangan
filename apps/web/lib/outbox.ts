import { absoluteUrl } from "@aangan/config";
import { buildEmails, type OutboxItem } from "@/lib/digest";
import { sendEmail } from "@/lib/notify";
import { deliverPush } from "@/lib/push";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Emails what's waiting in the outbox (migration 0021): claims a batch, sends one email per person, and records the
 * outcome. Safe to run from the hourly job and right after an action at the same time: each item is claimed once.
 * Does nothing until RESEND_API_KEY is set (items wait; ones older than two days are later skipped, never sent late).
 * Never throws. Server-only.
 */
export async function deliverEmails(opts: { societyId?: string; limit?: number } = {}): Promise<{ sent: number; failed: number }> {
  if (!process.env.RESEND_API_KEY) return { sent: 0, failed: 0 };
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("claim_email_batch", { p_limit: opts.limit ?? 200, p_society: opts.societyId ?? null });
    if (error) {
      console.error("[deliverEmails] claim failed:", error.message);
      return { sent: 0, failed: 0 };
    }
    const emails = buildEmails((data ?? []) as OutboxItem[], absoluteUrl);
    const sent: string[] = [];
    const failed: string[] = [];
    for (const e of emails) {
      // One at a time keeps us inside the email provider's per-second limit.
      ((await sendEmail(e.to, e.subject, e.text)) ? sent : failed).push(...e.ids);
    }
    // If recording the outcome fails, the items stay "sending" and are claimed again after 30 minutes, which would
    // email people twice. Try once more, and say so loudly if it still fails.
    let { error: finishError } = await admin.rpc("finish_email_batch", { p_sent: sent, p_failed: failed });
    if (finishError) ({ error: finishError } = await admin.rpc("finish_email_batch", { p_sent: sent, p_failed: failed }));
    if (finishError) console.error("[deliverEmails] could not record the outcome; these may be sent again:", finishError.message);
    return { sent: sent.length, failed: failed.length };
  } catch (e) {
    console.error("[deliverEmails]", e instanceof Error ? e.message : e);
    return { sent: 0, failed: 0 };
  }
}

/** Email and web push together, for after an action and the hourly job. Never throws. */
export async function deliverNotifications(opts: { societyId?: string; limit?: number } = {}) {
  const [email, push] = await Promise.all([deliverEmails(opts), deliverPush(opts)]);
  return { email, push };
}
