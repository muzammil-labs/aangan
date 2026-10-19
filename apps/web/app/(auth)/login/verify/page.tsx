import type { Metadata } from "next";
import { SubmitButton } from "@/components/app/submit-button";
import Link from "next/link";
import { Input } from "@aangan/ui";
import { verifyEmailCode } from "../actions";

export const metadata: Metadata = { title: "Enter your code" };

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-semibold tracking-tight">Check your email</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Enter the code we sent you, or tap the link in the email.
        </p>
        {error && (
          <p role="alert" className="mt-4 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            That code didn&apos;t work. Check it and try again.
          </p>
        )}
        <form action={verifyEmailCode} className="mt-6 space-y-3">
          <label htmlFor="code" className="text-sm font-medium">
            Code
          </label>
          <Input
            id="code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]{6,12}"
            required
            className="h-11 text-center text-lg tracking-[0.3em]"
          />
          <SubmitButton className="h-11 w-full text-sm">
            Log in
          </SubmitButton>
        </form>
        <p className="mt-6 text-sm">
          <Link href="/login" className="text-primary underline">
            Use a different email
          </Link>
        </p>
      </div>
    </main>
  );
}
