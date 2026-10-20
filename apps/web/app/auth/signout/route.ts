import { siteOrigin } from "@aangan/config";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  return NextResponse.redirect(new URL("/login", siteOrigin(new URL(request.url).origin)), { status: 303 });
}
