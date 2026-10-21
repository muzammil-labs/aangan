import { createHash, randomBytes } from "node:crypto";

// Staff job links (migration 0019). The token is 32 random bytes in the URL; only its sha256 is stored, so a
// database leak doesn't hand out working links.

export const newJobToken = (): string => randomBytes(32).toString("base64url");

export const hashJobToken = (token: string): string => createHash("sha256").update(token).digest("hex");

/** A token as newJobToken() makes it: 43 URL-safe characters. Anything else is rejected before touching the database. */
export const isJobToken = (token: string): boolean => /^[A-Za-z0-9_-]{43}$/.test(token);

/**
 * A WhatsApp link with the message filled in. With a phone number it opens that chat (Indian 10-digit numbers get +91);
 * without one, WhatsApp asks who to send it to.
 */
export function whatsappLink(phone: string | null | undefined, text: string): string {
  let digits = (phone ?? "").replace(/\D/g, "");
  if (digits.length === 10) digits = `91${digits}`;
  const to = digits.length >= 11 && digits.length <= 15 ? digits : "";
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}
