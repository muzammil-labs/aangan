"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { absoluteUrl } from "@aangan/config";
import { afterLoginPath } from "@/lib/join-redirect";
import { createClient } from "@/lib/supabase/server";

const EMAIL_COOKIE = "aangan_login_email";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function signInWithGoogle() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: absoluteUrl("/auth/callback") },
  });
  if (error || !data.url) redirect("/login?error=google");
  redirect(data.url);
}

export async function sendEmailCode(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 254) redirect("/login?error=email");

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true, emailRedirectTo: absoluteUrl("/auth/confirm") },
  });
  if (error) redirect(error.status === 429 ? "/login?error=rate" : "/login?error=send");

  // Keep the email out of the URL: remember it in a short-lived, httpOnly cookie for the verify step.
  (await cookies()).set(EMAIL_COOKIE, email, { httpOnly: true, secure: true, sameSite: "lax", maxAge: 600, path: "/login" });
  redirect("/login/verify");
}

export async function verifyEmailCode(formData: FormData) {
  const store = await cookies();
  const email = store.get(EMAIL_COOKIE)?.value;
  const token = String(formData.get("code") ?? "").replace(/\s/g, "");
  if (!email) redirect("/login?error=expired");
  if (!/^\d{6,10}$/.test(token)) redirect("/login/verify?error=code");

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
  if (error) redirect("/login/verify?error=code");

  store.delete({ name: EMAIL_COOKIE, path: "/login" });
  redirect(await afterLoginPath());
}
