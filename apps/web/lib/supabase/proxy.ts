import { siteOrigin } from "@aangan/config";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseEnv } from "./env";

// Signed-in areas. Everything else (landing page, login, legal pages, APIs) is public.
const PROTECTED = ["/home", "/complaints", "/dues", "/notices", "/committee", "/admin", "/welcome", "/join", "/inbox"];
const JOIN_COOKIE = "aangan_join";

/** Refreshes the Supabase session cookie on every request and sends signed-out visitors to /login. */
export async function updateSession(request: NextRequest) {
  const env = supabaseEnv();
  if (!env) return NextResponse.next({ request });

  let response = NextResponse.next({ request });
  const supabase = createServerClient(env.url, env.anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        toSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // Verifies the session token against the project's public signing key (refreshing it when it has expired), so it
  // can't be forged, without a network call to Supabase Auth on every request.
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims?.sub ? data.claims : null;

  const path = request.nextUrl.pathname;
  if (!user && PROTECTED.some((p) => path === p || path.startsWith(`${p}/`))) {
    const redirect = NextResponse.redirect(new URL("/login", siteOrigin(request.nextUrl.origin)));
    const invite = path.match(/^\/join\/([0-9a-f]{12})$/)?.[1];
    if (invite) {
      redirect.cookies.set(JOIN_COOKIE, invite, { httpOnly: true, secure: true, sameSite: "lax", maxAge: 3600, path: "/" });
    }
    return redirect;
  }
  return response;
}
