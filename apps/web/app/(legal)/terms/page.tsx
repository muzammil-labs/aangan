import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms" };

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-12 text-sm leading-relaxed sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">Terms (draft)</h1>
      <p className="mt-4 text-muted-foreground">
        These draft terms will be replaced by lawyer-reviewed terms before any real society uses Aangan.
      </p>
      <ul className="mt-6 list-disc space-y-2 pl-5">
        <li>Aangan is software for your society. Payments go directly to your society&apos;s bank account; Aangan never holds your money.</li>
        <li>Your society owns its data and can export it at any time.</li>
      </ul>
    </main>
  );
}
