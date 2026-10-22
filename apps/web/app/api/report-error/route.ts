import { reportError } from "@/lib/error-report";
import { allow, clientAddress, limitKey } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Browser errors, forwarded to error monitoring (lib/error-report.ts) from our own address so no third-party host
 * needs to be allowed by the security headers. Accepts a tiny JSON body (message, path), nothing else, at most 20 a
 * minute per network; does nothing without SENTRY_DSN. Always answers 204 so a failing page never fails twice.
 */
export async function POST(request: Request) {
  if (!process.env.SENTRY_DSN) return new Response(null, { status: 204 });
  try {
    const text = await request.text();
    if (text.length > 2000) return new Response(null, { status: 204 });
    if (!(await allow("client_error_ip", limitKey(await clientAddress()), 20, 60))) return new Response(null, { status: 204 });
    const body = JSON.parse(text) as { message?: unknown; path?: unknown };
    const message = typeof body.message === "string" ? body.message.slice(0, 300) : "Unknown browser error";
    const path = typeof body.path === "string" ? body.path.split("?")[0]!.slice(0, 120) : undefined;
    await reportError(new Error(message), { source: "browser", route: path, kind: "boundary" });
  } catch {
    // A malformed report is simply dropped.
  }
  return new Response(null, { status: 204 });
}
