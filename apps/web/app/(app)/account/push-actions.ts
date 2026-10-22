"use server";

import { getProfile, requireUser } from "@/lib/auth";
import { allow, limitKey } from "@/lib/rate-limit";
import { sendTestPush } from "@/lib/push";

// Saves or removes this device for web push (migration 0028). The browser's push service address is checked here
// and again by the database, so the server only ever posts to the browsers' own push services.

const PUSH_HOSTS = /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)\//;
const B64URL = /^[A-Za-z0-9_-]+=*$/;

export type PushDevice = { endpoint: string; keys: { p256dh: string; auth: string } };

function valid(d: unknown): d is PushDevice {
  if (!d || typeof d !== "object") return false;
  const { endpoint, keys } = d as Partial<PushDevice>;
  return (
    typeof endpoint === "string" && endpoint.length <= 1000 && PUSH_HOSTS.test(endpoint) &&
    !!keys && typeof keys.p256dh === "string" && typeof keys.auth === "string" &&
    keys.p256dh.length >= 40 && keys.p256dh.length <= 200 && B64URL.test(keys.p256dh) &&
    keys.auth.length >= 10 && keys.auth.length <= 100 && B64URL.test(keys.auth)
  );
}

export async function savePushDevice(device: unknown): Promise<{ ok: boolean }> {
  if (!valid(device)) return { ok: false };
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("save_push_subscription", { p_endpoint: device.endpoint, p_p256dh: device.keys.p256dh, p_auth: device.keys.auth });
  if (error) console.error("[savePushDevice]", error.message);
  return { ok: !error };
}

export async function removePushDevice(endpoint: unknown): Promise<{ ok: boolean }> {
  if (typeof endpoint !== "string" || endpoint.length > 1000) return { ok: false };
  const { supabase } = await requireUser();
  // Row-level security limits this to the person's own devices.
  const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  return { ok: !error };
}

/** "Send a test": one notification to this person's own devices, at most 5 in ten minutes. */
export async function sendTestNotification(): Promise<{ ok: boolean; sent: number; tooMany?: boolean }> {
  const { user } = await requireUser();
  if (!(await allow("push_test", limitKey(user.id), 5, 600))) return { ok: false, sent: 0, tooMany: true };
  const profile = await getProfile(user.id);
  const sent = await sendTestPush(user.id, profile?.preferred_lang ?? null);
  return { ok: sent > 0, sent };
}
