import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";

export const metadata: Metadata = { title: "Delete your Aangan account" };

// Public page (Google Play requires one): how to delete an account, and the confirmation after a deletion.
export default async function DeleteAccountInfo({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  const { done } = await searchParams;
  return (
    <main className="mx-auto max-w-2xl px-4 py-12 text-sm leading-relaxed sm:px-6">
      {done && (
        <div className="mb-8 flex items-start gap-3 rounded-xl border border-brand/30 bg-brand-soft p-5 text-brand-strong">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <p>Your account has been deleted and you&apos;ve been signed out. Thank you for using Aangan.</p>
        </div>
      )}
      <h1 className="text-2xl font-semibold tracking-tight">Delete your Aangan account</h1>
      <ol className="mt-6 list-decimal space-y-2 pl-5">
        <li><Link href="/login" className="text-brand underline">Log in</Link> and open the menu under your initials, then <strong>Your account</strong>.</li>
        <li>Under <strong>Delete your account</strong>, tick the box and press <strong>Delete my account</strong>.</li>
      </ol>
      <h2 className="mt-8 text-base font-semibold">What is deleted</h2>
      <p className="mt-2">Your name, email, phone, consents and notifications, and your access to your society. This happens immediately.</p>
      <h2 className="mt-6 text-base font-semibold">What is kept</h2>
      <p className="mt-2">
        Complaints you raised and payments for your flat stay in your society&apos;s records without your name, because the society must keep
        its accounts as the law requires.
      </p>
      <p className="mt-6 text-muted-foreground">
        Can&apos;t log in? Ask your society&apos;s committee to remove you, or write to the contact on the{" "}
        <Link href="/privacy" className="underline">privacy notice</Link>. Requests are completed within 7 days.
      </p>
    </main>
  );
}
