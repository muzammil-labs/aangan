import webpush from "web-push";
import { appUrl } from "@aangan/config";
import { createT, effectiveLocale } from "./i18n";
import { inboxText, type InboxMsg } from "./inbox-text";
import { createAdminClient } from "./supabase/admin";

// Web push (migration 0028; milestone 3, slice 3). Inbox items claimed by claim_push_batch become notifications on
// the person's phones and computers, worded in their language. Off until the VAPID keys are set.

export type PushItem = {
  id: string;
  profile_id: string;
  preferred_lang: string | null;
  kind: string;
  title: string;
  body: string | null;
  link: string | null;
  urgent: boolean;
  created_at: string;
  msg?: InboxMsg;
};

export type PushMessage = { profileId: string; ids: string[]; payload: { title: string; body: string; url: string; tag: string } };

/** More than this many at once for one person become one summary notification instead of a stack. */
const GROUP_AFTER = 3;

/** Only paths on our own site are opened from a notification. */
const safePath = (link: string | null) => (link && link.startsWith("/") && !link.startsWith("//") ? link : "/inbox");

/** One notification per item, or one summary per person when several arrive together. Pure, so it is unit-tested. */
export function buildPushes(items: PushItem[]): PushMessage[] {
  const byPerson = new Map<string, PushItem[]>();
  for (const item of items) byPerson.set(item.profile_id, [...(byPerson.get(item.profile_id) ?? []), item]);
  const out: PushMessage[] = [];
  for (const [profileId, list] of byPerson) {
    const locale = effectiveLocale(list[0]!.preferred_lang);
    const t = createT(locale);
    if (list.length > GROUP_AFTER) {
      out.push({ profileId, ids: list.map((i) => i.id), payload: { title: t("push.manyTitle", { count: list.length }), body: t("push.manyBody"), url: "/inbox", tag: "aangan-summary" } });
      continue;
    }
    for (const item of list) {
      const text = inboxText(item, t, locale);
      out.push({ profileId, ids: [item.id], payload: { title: text.title.slice(0, 120), body: (text.body ?? "").slice(0, 240), url: safePath(item.link), tag: item.id } });
    }
  }
  return out;
}

export function pushConfigured(): boolean {
  return !!(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

type Device = { id: string; profile_id: string; endpoint: string; p256dh: string; auth: string };

/**
 * Pushes what's waiting (claim_push_batch): safe to run from the hourly job and right after an action at the same
 * time, since each item is claimed once. Devices the push service says are gone (404/410) are removed. Never throws.
 */
export async function deliverPush(opts: { societyId?: string; limit?: number } = {}): Promise<{ sent: number; failed: number }> {
  if (!pushConfigured()) return { sent: 0, failed: 0 };
  try {
    webpush.setVapidDetails(process.env.VAPID_SUBJECT || appUrl(), process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("claim_push_batch", { p_limit: opts.limit ?? 200, p_society: opts.societyId ?? null });
    if (error) {
      console.error("[deliverPush] claim failed:", error.message);
      return { sent: 0, failed: 0 };
    }
    const messages = buildPushes((data ?? []) as PushItem[]);
    if (messages.length === 0) return { sent: 0, failed: 0 };

    const profiles = [...new Set(messages.map((m) => m.profileId))];
    const { data: rows } = await admin.from("push_subscriptions").select("id, profile_id, endpoint, p256dh, auth").in("profile_id", profiles);
    const devices = (rows ?? []) as Device[];
    const gone = new Set<string>();
    const ok = new Set<string>();
    const sent: string[] = [];
    const failed: string[] = [];

    for (const m of messages) {
      const mine = devices.filter((d) => d.profile_id === m.profileId && !gone.has(d.id));
      const results = await Promise.all(
        mine.map(async (d) => {
          try {
            await webpush.sendNotification({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } }, JSON.stringify(m.payload), { TTL: 6 * 3600 });
            ok.add(d.id);
            return true;
          } catch (e) {
            const status = (e as { statusCode?: number }).statusCode;
            if (status === 404 || status === 410) gone.add(d.id);
            else console.error("[deliverPush] send failed:", status ?? (e instanceof Error ? e.message : e));
            return false;
          }
        }),
      );
      (results.some(Boolean) ? sent : failed).push(...m.ids);
    }

    if (gone.size) await admin.from("push_subscriptions").delete().in("id", [...gone]);
    if (ok.size) await admin.from("push_subscriptions").update({ last_ok_at: new Date().toISOString() }).in("id", [...ok]);
    let { error: finishError } = await admin.rpc("finish_push_batch", { p_sent: sent, p_failed: failed });
    if (finishError) ({ error: finishError } = await admin.rpc("finish_push_batch", { p_sent: sent, p_failed: failed }));
    if (finishError) console.error("[deliverPush] could not record the outcome; these may be pushed again:", finishError.message);
    return { sent: sent.length, failed: failed.length };
  } catch (e) {
    console.error("[deliverPush]", e instanceof Error ? e.message : e);
    return { sent: 0, failed: 0 };
  }
}

/**
 * Sends one test notification to the person's own devices ("Send a test" on the account page). Returns how many
 * devices accepted it. Same keys and rules as real pushes; gone devices are removed. Never throws.
 */
export async function sendTestPush(profileId: string, lang: string | null): Promise<number> {
  if (!pushConfigured()) return 0;
  try {
    webpush.setVapidDetails(process.env.VAPID_SUBJECT || appUrl(), process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
    const t = createT(effectiveLocale(lang));
    const payload = JSON.stringify({ title: t("push.testTitle"), body: t("push.testBody"), url: "/account", tag: "aangan-test" });
    const admin = createAdminClient();
    const { data } = await admin.from("push_subscriptions").select("id, profile_id, endpoint, p256dh, auth").eq("profile_id", profileId);
    let ok = 0;
    const gone: string[] = [];
    for (const d of (data ?? []) as Device[]) {
      try {
        await webpush.sendNotification({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } }, payload, { TTL: 300 });
        ok += 1;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) gone.push(d.id);
      }
    }
    if (gone.length) await admin.from("push_subscriptions").delete().in("id", gone);
    return ok;
  } catch (e) {
    console.error("[sendTestPush]", e instanceof Error ? e.message : e);
    return 0;
  }
}
