import { formatRupees } from "@aangan/core";
import { dateFormats } from "./dues";
import type { Locale, MessageKey, Translate } from "./i18n";

// Inbox items the database writes as a key plus values (inbox_items.msg, migration 0026) are worded here, in the
// person's language. Anything it can't word (no msg, an unknown key, bad values) shows the English the database stored,
// so a reminder is never lost. Pure, so the inbox page, the email digest and the tests share one path.

export type InboxMsg = { key: string; vars?: Record<string, unknown> } | null | undefined;
export type InboxLike = { title: string; body: string | null; msg?: InboxMsg };

const isoDate = /^\d{4}-\d{2}-\d{2}$/;

/** Values arrive as plain numbers and ISO dates; they are formatted for the reader here, never in SQL. */
function format(vars: Record<string, unknown>, locale: Locale): Record<string, string> | null {
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(vars)) {
    if (name.endsWith("_paise")) {
      if (typeof value !== "number" || !Number.isInteger(value)) return null;
      out[name.slice(0, -"_paise".length)] = formatRupees(value);
    } else if (name === "date") {
      if (typeof value !== "string" || !isoDate.test(value)) return null;
      out.date = dateFormats(locale).short(value);
    } else if (typeof value === "string" || typeof value === "number") out[name] = String(value);
    else return null;
  }
  return out;
}

export function inboxText(item: InboxLike, t: Translate, locale: Locale): { title: string; body: string | null } {
  const fallback = { title: item.title, body: item.body };
  const msg = item.msg;
  if (!msg || typeof msg.key !== "string" || !msg.key.startsWith("inboxMsg.")) return fallback;
  const values = format(msg.vars ?? {}, locale);
  if (!values) return fallback;
  const titleKey = `${msg.key}Title` as MessageKey;
  const bodyKey = msg.key.replace(/\w+$/, "body") as MessageKey;
  const title = t(titleKey, values);
  // t() returns the key itself when nothing matches; treat that as "can't word it".
  if (title === titleKey) return fallback;
  const body = t(bodyKey, values);
  return { title, body: body === bodyKey ? item.body : body };
}
