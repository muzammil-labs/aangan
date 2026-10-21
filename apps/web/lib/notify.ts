import { absoluteUrl, emailFrom } from "@aangan/config";

// Sends one email through Resend (docs/specs/architecture.md §5.3). Notifications reach it through the outbox
// (lib/outbox.ts, migration 0021); it switches on when RESEND_API_KEY is set. Never throws.

export async function sendEmail(to: string, subject: string, text: string, link?: string): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: emailFrom(),
        to,
        subject,
        text: `${text}${link ? `\n\nOpen in Aangan: ${absoluteUrl(link)}` : ""}\n\n— Aangan`,
      }),
      signal: AbortSignal.timeout(8000),
    });
    return res.ok;
  } catch {
    console.error("email send failed");
    return false;
  }
}
