import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { afterLoginPath } from "@/lib/join-redirect";
import { createClient } from "@/lib/supabase/server";

// The link in the login email lands here (token_hash flow), as an alternative to typing the code.
export async function GET(request: NextRequest) {
  // Supabase's stock login email redirects here with a one-time ?code= (PKCE) instead of a token_hash.
  const code = request.nextUrl.searchParams.get("code");
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(await afterLoginPath(), request.url));
  }
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type") as EmailOtpType | null;
  if (tokenHash && type) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) return NextResponse.redirect(new URL(await afterLoginPath(), request.url));
  }
  return NextResponse.redirect(new URL("/login?error=link", request.url));
}
