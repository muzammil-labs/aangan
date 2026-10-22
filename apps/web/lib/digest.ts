import { createT, effectiveLocale } from "./i18n";
import { inboxText, type InboxMsg } from "./inbox-text";

// Turns claimed outbox items (claim_email_batch, migration 0021) into one plain-text email per person, so five
// updates arrive as one message instead of five. Pure, so it is unit-tested without a database or a mail service.

export type OutboxItem = {
  id: string;
  profile_id: string;
  email: string;
  full_name: string | null;
  preferred_lang: string | null;
  society_name: string | null;
  kind: string;
  title: string;
  body: string | null;
  link: string | null;
  urgent: boolean;
  created_at: string;
  msg?: InboxMsg;
};

export type DigestEmail = { to: string; subject: string; text: string; ids: string[] };

export function buildEmails(items: OutboxItem[], absolute: (path: string) => string): DigestEmail[] {
  const byPerson = new Map<string, OutboxItem[]>();
  for (const item of items) byPerson.set(item.profile_id, [...(byPerson.get(item.profile_id) ?? []), item]);

  return [...byPerson.values()].map((list) => {
    const sorted = [...list].sort((a, b) => Number(b.urgent) - Number(a.urgent) || a.created_at.localeCompare(b.created_at));
    const first = sorted[0]!;
    const t = createT(effectiveLocale(first.preferred_lang));
    const locale = effectiveLocale(first.preferred_lang);
    const society = first.society_name ?? "Aangan";
    const worded = new Map(sorted.map((item) => [item.id, inboxText(item, t, locale)]));
    const subject =
      sorted.length === 1 ? t("email.subjectOne", { society, title: worded.get(first.id)!.title }) : t("email.subjectMany", { count: sorted.length, society });
    const blocks = sorted.map((item) =>
      [sorted.length > 1 ? `• ${worded.get(item.id)!.title}` : null, worded.get(item.id)!.body, item.link ? t("email.open", { url: absolute(item.link) }) : null]
        .filter(Boolean)
        .join("\n"),
    );
    const text = [...blocks, `—\n${t("email.footer", { society, url: absolute("/account#email") })}`].join("\n\n");
    return { to: first.email, subject: subject.slice(0, 200), text, ids: sorted.map((i) => i.id) };
  });
}
