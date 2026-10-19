import { NextResponse, type NextRequest } from "next/server";
import { afterLoginPath } from "@/lib/join-redirect";
import { createClient } from "@/lib/supabase/server";

// Google sign-in returns here with a one-time code, which becomes the session cookie.
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(await afterLoginPath(), request.url));
  }
  return NextResponse.redirect(new URL("/login?error=google", request.url));
}
