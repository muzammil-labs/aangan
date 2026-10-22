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
    } else if (name === "date" || name === "month") {
      if (typeof value !== "string" || !isoDate.test(value)) return null;
      out[name] = name === "date" ? dateFormats(locale).short(value) : dateFormats(locale).month(value);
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
  const title = t(titleKey, values);
  // t() returns the key itself when nothing matches, and leaves {name} in place when a value is missing: either way
  // this item can't be worded here.
  const unworded = (text: string, key: string) => text === key || /\{\w+\}/.test(text);
  if (unworded(title, titleKey)) return fallback;
  // The body is the message's own (dueSoonBody), else its group's (dues.body), else the words stored with the item.
  for (const key of [`${msg.key}Body`, msg.key.replace(/\w+$/, "body")] as MessageKey[]) {
    const body = t(key, values);
    if (!unworded(body, key)) return { title, body };
  }
  return { title, body: item.body };
}
