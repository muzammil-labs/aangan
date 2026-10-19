import { cookies } from "next/headers";

// When a signed-out person opens an invite link, proxy.ts remembers the code in this cookie,
// sends them to log in, and the login handlers bring them back to /join/<code>.
export const JOIN_COOKIE = "aangan_join";
export const INVITE_RE = /^[0-9a-f]{12}$/;

/** Path to continue to after login: the pending invite (consumed) or /home. Route handlers and Server Actions only. */
export async function afterLoginPath(): Promise<string> {
  const store = await cookies();
  const code = store.get(JOIN_COOKIE)?.value;
  if (code) store.delete(JOIN_COOKIE);
  return code && INVITE_RE.test(code) ? `/join/${code}` : "/home";
}

/** Only allow redirects back into the join flow (prevents open redirects via ?next=). */
export function safeNext(next: string | undefined | null): string {
  return next && /^\/join\/[0-9a-f]{12}$/.test(next) ? next : "/home";
}
