import type { Metadata } from "next";
import { SubmitButton } from "@/components/app/submit-button";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Alert, Input, Label, NativeSelect } from "@aangan/ui";
import { getProfile, requireUser } from "@/lib/auth";
import { createProfile } from "./actions";
import { Logo } from "@/components/app/logo";

// (the welcome form is also where a pending invite continues after sign-up)

export const metadata: Metadata = { title: "Welcome" };
export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  name: "Enter your name.",
  consent: "Accept the privacy notice to continue.",
  save: "We couldn't save that. Try again.",
};

export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const { user } = await requireUser();
  if (await getProfile(user.id)) redirect("/home");
  const { error, next } = await searchParams;
  const suggested = (user.user_metadata?.full_name as string | undefined) ?? "";

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <form action={createProfile} className="w-full max-w-sm space-y-5">
        <input type="hidden" name="next" value={next ?? ""} />
        <div>
          <Logo size="lg" />
          <h1 className="mt-6 text-2xl font-semibold tracking-tight">Welcome to Aangan</h1>
          <p className="mt-1 text-sm text-muted-foreground">Tell us your name. Your society&apos;s committee will see it.</p>
        </div>
        {error && ERRORS[error] && (
          <Alert variant="error">
            {ERRORS[error]}
          </Alert>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="full_name">
            Full name
          </Label>
          <Input id="full_name" name="full_name" autoComplete="name" required maxLength={120} defaultValue={suggested} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="lang">
            Language
          </Label>
          <NativeSelect id="lang" name="lang" defaultValue="en">
            <option value="en">English</option>
            <option value="te">తెలుగు (coming soon)</option>
          </NativeSelect>
        </div>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="consent" required className="mt-0.5 size-5 shrink-0 accent-[var(--color-primary)]" />
          <span>
            I&apos;ve read the <Link href="/privacy" className="underline">privacy notice</Link> and agree to my society&apos;s
            data being processed by Aangan.
          </span>
        </label>
        <SubmitButton className="w-full">
          Continue
        </SubmitButton>
      </form>
    </main>
  );
}
