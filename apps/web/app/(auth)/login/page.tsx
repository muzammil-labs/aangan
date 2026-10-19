import type { Metadata } from "next";
import { SubmitButton } from "@/components/app/submit-button";
import Link from "next/link";
import { Input } from "@aangan/ui";
import { SetupNeeded } from "@/components/app/setup-needed";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { sendEmailCode, signInWithGoogle } from "./actions";

export const metadata: Metadata = { title: "Log in" };

const ERRORS: Record<string, string> = {
  google: "Google sign-in didn't work. Try again, or use an email code.",
  email: "Enter a valid email address.",
  send: "We couldn't send the code. Try again in a minute.",
  rate: "Too many codes requested. Wait a few minutes and try again.",
  expired: "That code request expired. Enter your email again.",
  link: "That sign-in link is invalid or has expired. Request a new code.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const message = error ? ERRORS[error] : undefined;

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <Link href="/" className="text-xl font-semibold tracking-tight text-brand">
          Aangan
        </Link>
        <h1 className="mt-6 text-2xl font-semibold tracking-tight">Log in to your society</h1>
        <p className="mt-1 text-sm text-muted-foreground">Use Google or get a code by email.</p>

        {!isSupabaseConfigured() ? (
          <div className="mt-6">
            <SetupNeeded />
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            {message && (
              <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                {message}
              </p>
            )}

            <form action={signInWithGoogle}>
              <SubmitButton variant="outline" className="h-11 w-full text-sm">
                Continue with Google
              </SubmitButton>
            </form>

            <div className="flex items-center gap-3 text-xs text-muted-foreground" aria-hidden="true">
              <span className="h-px flex-1 bg-border" />
              or
              <span className="h-px flex-1 bg-border" />
            </div>

            <form action={sendEmailCode} className="space-y-3">
              <div className="space-y-1.5">
                <label htmlFor="email" className="text-sm font-medium">
                  Email
                </label>
                <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required placeholder="you@example.com" className="h-11" />
              </div>
              <SubmitButton className="h-11 w-full text-sm">
                Email me a code
              </SubmitButton>
            </form>

            <p className="text-xs text-muted-foreground">
              By continuing you agree to the <Link href="/terms" className="underline">Terms</Link> and{" "}
              <Link href="/privacy" className="underline">Privacy notice</Link>.
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
