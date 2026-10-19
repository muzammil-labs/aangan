import { NextResponse, type NextRequest } from "next/server";

/**
 * Redirect to a path on this site with a clean query string. Login links arrive with a one-time
 * ?token_hash= or ?code=; some hosts (Netlify) carry the incoming query onto the redirect, which would
 * leave the token in the address bar and browser history. `path` may carry its own query (e.g. /login?error=link).
 */
export function redirectTo(request: NextRequest, path: string): NextResponse {
  const url = request.nextUrl.clone();
  const [pathname, query = ""] = path.split("?");
  url.pathname = pathname;
  url.search = query ? `?${query}` : "";
  return NextResponse.redirect(url);
}
