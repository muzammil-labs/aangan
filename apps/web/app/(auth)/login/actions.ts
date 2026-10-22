"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { absoluteUrl } from "@aangan/config";
import { afterLoginPath } from "@/lib/join-redirect";
import { allow, clientAddress, limitKey } from "@/lib/rate-limit";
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

  // Email codes cost money and can be used to spam a stranger: a few per address, and a few more per network.
  const ip = await clientAddress();
  if (!(await allow("login_code_email", limitKey(email), 5, 600)) || !(await allow("login_code_ip", limitKey(ip), 15, 600))) redirect("/login?error=rate");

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
  // Stops code guessing: a handful of tries per address and per network in ten minutes.
  const ip = await clientAddress();
  if (!(await allow("login_verify_email", limitKey(email), 8, 600)) || !(await allow("login_verify_ip", limitKey(ip), 30, 600))) redirect("/login?error=rate");

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
  if (error) redirect("/login/verify?error=code");

  store.delete({ name: EMAIL_COOKIE, path: "/login" });
  redirect(await afterLoginPath());
}
