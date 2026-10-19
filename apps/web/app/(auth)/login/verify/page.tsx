import type { Metadata } from "next";
import { SubmitButton } from "@/components/app/submit-button";
import Link from "next/link";
import { Alert, Input, Label } from "@aangan/ui";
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
          <Alert variant="error" className="mt-4">
            That code didn&apos;t work. Check it and try again.
          </Alert>
        )}
        <form action={verifyEmailCode} className="mt-6 space-y-3">
          <Label htmlFor="code">
            Code
          </Label>
          <Input
            id="code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]{6,12}"
            required className="text-center text-lg tracking-[0.3em]"
          />
          <SubmitButton className="w-full">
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
