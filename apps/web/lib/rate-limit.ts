import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";

// Burst limiter (migration 0032): "no more than N of these per window for this person, address or link".
// It fails OPEN: if the check itself can't run (no service key, database hiccup) the request goes ahead and the
// problem is logged, because locking everyone out of login is worse than skipping a limit for a moment.

/** A hashed key, so addresses, emails and tokens are never stored in clear. */
export const limitKey = (...parts: string[]) => createHash("sha256").update(parts.join("\u0001")).digest("hex").slice(0, 32);

/** The caller's address as the host reports it (Netlify, then the standard forwarding header); null if there is none. */
export async function clientAddress(): Promise<string | null> {
  const h = await headers();
  return (h.get("x-nf-client-connection-ip") ?? h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "").trim() || null;
}

/**
 * Like `allow`, but per network address. With no address to count against it lets the request through, so visitors
 * the host can't tell apart never share one counter and lock each other out.
 */
export async function allowAddress(bucket: string, limit: number, windowSeconds: number): Promise<boolean> {
  const ip = await clientAddress();
  return ip ? allow(bucket, limitKey(ip), limit, windowSeconds) : true;
}

/** True when the hit is allowed. `windowSeconds` is how long the count lasts. */
export async function allow(bucket: string, key: string, limit: number, windowSeconds: number): Promise<boolean> {
  try {
    const { data, error } = await createAdminClient().rpc("take_rate_limit", { p_bucket: bucket, p_key: key, p_limit: limit, p_window_seconds: windowSeconds });
    if (error) {
      console.error("[rate-limit]", bucket, error.message);
      return true;
    }
    return data !== false;
  } catch (e) {
    console.error("[rate-limit]", bucket, e instanceof Error ? e.message : e);
    return true;
  }
}
