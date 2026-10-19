import Link from 'next/link'
import { Camera, IndianRupee, Megaphone, ShieldCheck } from 'lucide-react'
import { buttonVariants, cn } from '@aangan/ui'

// Aangan landing page. Placeholder until the marketing site lands (docs/product-plan.md, Phase 4).

const features = [
  {
    icon: Camera,
    title: 'Complaints that get fixed',
    body: 'Snap a photo of a leak or a broken light. It reaches the right staff member with a deadline, and you see when it is done.',
  },
  {
    icon: IndianRupee,
    title: 'Dues without the chasing',
    body: 'Pay maintenance by UPI straight to the society account. Receipts are instant and the treasurer sees who has paid.',
  },
  {
    icon: ShieldCheck,
    title: 'Money you can see',
    body: 'Every rupee collected and spent is visible to residents, so committee meetings are about decisions, not doubts.',
  },
  {
    icon: Megaphone,
    title: 'Notices people read',
    body: 'Announcements and polls with read receipts, in English and Telugu, with Hindi and Urdu on the way.',
  },
]

export default function Home() {
  return (
    <main className="min-h-screen">
      <header className="bg-brand-surface text-on-brand-surface">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <span className="text-xl font-semibold tracking-tight">Aangan</span>
          <div className="flex items-center gap-3">
            <span className="hidden rounded-full bg-on-brand-surface/15 px-3 py-1 text-xs font-medium sm:inline">Launching in Hyderabad</span>
            <Link
              href="/login"
              className="inline-flex min-h-11 items-center rounded-lg bg-on-brand-surface px-4 text-sm font-semibold text-brand-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-brand-surface"
            >
              Log in
            </Link>
          </div>
        </div>
        <div className="mx-auto max-w-5xl px-4 pb-16 pt-10 sm:px-6 sm:pb-24 sm:pt-16">
          <h1 className="max-w-2xl text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
            Your society, run transparently.
          </h1>
          <p className="mt-4 max-w-xl text-lg text-on-brand-surface/85">
            Complaints fixed, dues collected and money accounted for, for gated communities and apartments.
          </p>
          <p className="mt-8 inline-flex items-center gap-2 rounded-lg bg-marigold-soft px-3 py-2 text-sm font-medium text-marigold-strong">
            30-day free trial for every society
          </p>
        </div>
      </header>

      <section className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
        <ul className="grid gap-4 sm:grid-cols-2">
          {features.map(({ icon: Icon, title, body }) => (
            <li key={title} className="rounded-xl border bg-card p-5">
              <span className="inline-flex size-10 items-center justify-center rounded-lg bg-brand-soft text-brand">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <h2 className="mt-4 text-base font-semibold">{title}</h2>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mx-auto max-w-5xl px-4 pb-16 sm:px-6">
        <div className="flex flex-col gap-4 rounded-xl border bg-card p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold">Something broken outside the gate?</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Report road and street issues to the city with CivicPulse.
            </p>
          </div>
          <Link href="/civic" className={cn(buttonVariants({ variant: 'outline' }), 'shrink-0')}>
            Open CivicPulse
          </Link>
        </div>
      </section>

      <footer className="border-t">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-6 text-sm text-muted-foreground sm:px-6">
          <span>© {new Date().getFullYear()} Aangan · Hyderabad</span>
          <nav aria-label="Legal" className="flex gap-4">
            <Link href="/privacy" className="underline-offset-4 hover:underline">Privacy</Link>
            <Link href="/terms" className="underline-offset-4 hover:underline">Terms</Link>
          </nav>
        </div>
      </footer>
    </main>
  )
}
