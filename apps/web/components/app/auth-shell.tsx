import Image from "next/image";
import Link from "next/link";
import { BadgeIndianRupee, Camera, Megaphone } from "lucide-react";
import { Logo } from "@/components/app/logo";
import { PHOTOS, unsplash } from "@/components/marketing/photos";

const POINTS = [
  { icon: Camera, title: "Report with a photo", body: "Snap the problem; Aangan reads it, fills the form and starts the fix-by clock." },
  { icon: BadgeIndianRupee, title: "Dues you can verify", body: "Pay by UPI straight to your society. Every rupee shows in the books." },
  { icon: Megaphone, title: "Notices and polls", body: "One place for announcements and one-vote-per-flat decisions." },
];

/** Shared frame for login, code entry and first-time setup: a brand panel on desktop, just the form on phones. */
export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <aside className="relative hidden overflow-hidden bg-brand-surface text-on-brand-surface lg:flex lg:flex-col lg:justify-between lg:p-12">
        <Image src={unsplash(PHOTOS.neighbours, 1400)} alt="" fill priority sizes="45vw" className="object-cover opacity-20 mix-blend-luminosity" />
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-brand-surface/40 to-brand-surface" aria-hidden="true" />
        <Link href="/" aria-label="Aangan home" className="relative inline-flex w-fit rounded-lg">
          <Logo tone="reversed" size="lg" />
        </Link>
        <div className="relative max-w-md">
          <h2 className="text-3xl font-semibold leading-tight tracking-tight">Your society, run in the open.</h2>
          <p className="mt-3 text-base opacity-80">Complaints, dues, notices and polls for apartments and gated communities in Hyderabad.</p>
          <ul className="mt-8 space-y-5">
            {POINTS.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex gap-4">
                <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-white/10">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-medium">{title}</p>
                  <p className="text-sm opacity-75">{body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm opacity-70">Aangan never holds residents&apos; money. Payments go from your phone to your society&apos;s own account.</p>
      </aside>

      <main className="flex min-h-screen items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-sm">
          <Link href="/" aria-label="Aangan home" className="mb-8 inline-flex rounded-lg lg:hidden">
            <Logo size="lg" />
          </Link>
          {children}
        </div>
      </main>
    </div>
  );
}
