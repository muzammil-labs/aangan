import { siteOrigin } from "@aangan/config";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Redirect to a path on this site with a clean query string. Login links arrive with a one-time
 * ?token_hash= or ?code=; some hosts (Netlify) carry the incoming query onto the redirect, which would
 * leave the token in the address bar and browser history. `path` may carry its own query (e.g. /login?error=link).
 */
export function redirectTo(request: NextRequest, path: string): NextResponse {
  // Built from APP_URL when set: behind Netlify the request can carry an internal host that would lose the session cookie.
  const url = new URL(path, siteOrigin(request.nextUrl.origin));
  return NextResponse.redirect(url);
}
