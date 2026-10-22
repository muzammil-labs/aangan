import Image from 'next/image'
import Link from 'next/link'
import {
  BookCheck,
  Camera,
  CircleCheck,
  ClipboardList,
  IndianRupee,
  Megaphone,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react'
import { salesContact } from '@aangan/config'
import { buttonVariants, cn } from '@aangan/ui'
import { Logo, LogoMark } from '@/components/app/logo'
import { CompareSlider } from '@/components/marketing/compare-slider'
import { HeroSlider } from '@/components/marketing/hero-slider'
import { PHOTOS, unsplash } from '@/components/marketing/photos'
import { RevealObserver } from '@/components/marketing/reveal-observer'

// Aangan landing page. Layout ideas from the founder's CivicPulse v10 design (editorial serif headlines,
// before/after slider, numbered "how it works"), rebuilt in Aangan's brand. Every claim here is
// something v1 does today (docs/brand-guidelines.md §7) — no invented stats or testimonials.

const trial = salesContact()
const trialHref = trial?.href ?? '/login'
const trialExternal = !!trial

const stats = [
  ['30 days', 'free trial of the full product'],
  ['₹0', 'fees on UPI dues: paid straight to your society'],
  ['1 tap', 'for the treasurer to confirm a payment'],
  ['Every rupee', 'on a ledger nobody can quietly edit'],
]

const steps = [
  ['Snap a photo', 'Aangan reads it, picks the category and writes the complaint up. The resident checks it and sends.'],
  ['It gets a fix-by date', 'Every category has a target time, so the committee sees what is due today and what is overdue.'],
  ['Follow it to done', 'Assigned, in progress, fixed. Residents see every step and confirm when the work is finished.'],
]

const features = [
  [Camera, 'Complaints with photos', 'Read by AI, sorted by category, assigned to staff, tracked to closure.'],
  [IndianRupee, 'Dues by UPI', 'An invoice link and QR for every flat; money lands in the society account.'],
  [BookCheck, 'A ledger you can trust', 'Double-entry and append-only, so the numbers always add up.'],
  [ClipboardList, 'Who has paid', 'Collected vs pending at a glance, and a list of who is overdue.'],
  [Megaphone, 'Notices people see', 'In every app and inbox, with a one-tap share to the WhatsApp group.'],
  [Upload, 'Easy start', 'Import flats and old balances from Excel; residents join from a lobby QR.'],
] as const

const spotlights = [
  {
    photo: PHOTOS.repair,
    alt: 'A technician repairing equipment with hand tools',
    kicker: 'Complaints',
    title: 'Fixed,',
    accent: 'not forgotten.',
    body: "Every complaint gets an owner, a target time and a timeline everyone can see. Overdue work rises to the top of the committee's list until it is done.",
    points: ['Photo read by AI, details filled in', 'Assigned to the right staff member', 'Resident confirms when it is fixed'],
  },
  {
    photo: PHOTOS.phone,
    alt: 'A phone held in one hand, showing its apps',
    kicker: 'Dues',
    title: 'Dues without',
    accent: 'the chasing.',
    body: 'Each flat gets its invoice with a UPI link and QR. Residents pay in GPay, PhonePe or Paytm; the treasurer confirms in one tap and the receipt appears.',
    points: ["Straight to the society's own UPI ID", 'Duplicate payment references blocked', 'Collected vs pending, always up to date'],
  },
]

const faqs = [
  ["Our older residents aren't on apps. Will this work?", 'Yes. They scan the lobby QR, log in with Google or a code sent by email, and pay in the UPI app they already use. Nothing to install.'],
  ['Do we need a new bank account or UPI ID?', "No. Aangan uses your society's own business UPI ID, so money lands in your existing account. We never hold it."],
  ['We have old dues on paper. What happens to them?', 'Import each flat\'s opening balance from Excel. The committee signs them off once, and from then on every change is a logged entry.'],
  ['What does the AI do with our photos?', 'It reads the photo to suggest a category and a short description, which the resident checks before sending. Photos are shrunk and stripped of location first, and you can switch AI off; the app then suggests categories from the text instead.'],
  ['What if a payment is wrong?', 'The treasurer rejects it with a reason. The resident is told right away and can correct the reference number.'],
  ['What happens after the 30 days?', "Choose Starter or Essential to carry on. If you decide to stop, we send you a full export of your society's records."],
] as const

const trust = [
  ['We never hold your money', "Residents pay your society's own UPI ID."],
  ['Records nobody can quietly edit', 'Every payment and correction is a new, logged entry.'],
  ['Your data stays yours', 'Walled off from every other society, stored in India.'],
  ['Backed up every night', 'Encrypted, with a test restore every time.'],
  ['Works alongside your gate app', 'Keep MyGate or your guards. Nothing to switch.'],
  ['Nothing to install', "Opens in the phone's browser and adds to the home screen."],
]

function TrialButton({ className, children }: { className?: string; children: React.ReactNode }) {
  return trialExternal ? (
    <a href={trialHref} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
    </a>
  ) : (
    <Link href={trialHref} className={className}>
      {children}
    </Link>
  )
}

function Kicker({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={cn('inline-flex items-center gap-2 text-xs font-bold tracking-[0.14em] text-brand uppercase', className)}>
      <span className="size-1.5 rounded-full bg-marigold" aria-hidden="true" />
      {children}
    </p>
  )
}

/* ── Before / after panels ─────────────────────────────── */

const chat = [
  ['Priya', 'anyone else’s Tower B lift stuck again??', '9:14 AM'],
  ['Ramesh', 'reported this last week also', '9:16 AM'],
  ['Secretary', 'noting it down', '9:20 AM', true],
  ['Anjali', '[photo] gate light also not working', '10:02 AM'],
  ['Priya', 'any update on the lift??', '2:47 PM'],
  ['Vikram', '+1, still stuck on 4th floor', '4:15 PM'],
] as const

function Before() {
  return (
    <div className="flex h-full flex-col bg-muted p-5 sm:p-7">
      <div className="flex items-center justify-between">
        <span className="rounded-full bg-destructive/10 px-3 py-1 text-xs font-bold tracking-wide text-destructive uppercase">Today</span>
        <span className="rounded-full bg-destructive px-2.5 py-0.5 text-xs font-bold text-white" aria-label="47 unread messages">47</span>
      </div>
      <p className="mt-3 text-xs font-medium text-muted-foreground">Society WhatsApp group</p>
      <ul className="mt-3 flex max-w-sm flex-col gap-2">
        {chat.map(([name, text, time, mine]) => (
          <li key={time} className={cn('max-w-[88%] rounded-xl border px-3 py-2 text-[13px] leading-snug', mine ? 'self-end bg-brand-soft' : 'bg-card')}>
            <b className="font-semibold">{name}:</b> {text}
            <span className="mt-0.5 block text-[10px] text-muted-foreground">{time}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

const rows = [
  ['Lift stuck on 4th floor, Tower B', 'Assigned to lift vendor · Due today, 6:00 pm', 'In progress', 'bg-secondary text-secondary-foreground'],
  ['Gate light not working, Block C', 'Assigned to Ramesh (electrician) · Due tomorrow', 'Assigned', 'bg-secondary text-secondary-foreground'],
  ['Water logging at Gate 2', 'Fixed yesterday · confirmed by resident', 'Closed', 'bg-muted text-muted-foreground'],
] as const

function After() {
  return (
    <div className="flex h-full flex-col items-end bg-background p-5 sm:p-7">
      <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-bold tracking-wide text-brand-strong uppercase">With Aangan</span>
      <p className="mt-3 self-end text-xs font-medium text-muted-foreground">Committee · Complaints</p>
      <ul className="mt-3 w-full max-w-sm space-y-2">
        {rows.map(([title, meta, status, style]) => (
          <li key={title} className="flex items-center gap-3 rounded-xl border bg-card px-3 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold">{title}</p>
              <p className="truncate text-[11px] text-muted-foreground">{meta}</p>
            </div>
            <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold', style)}>{status}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/* ── Page ──────────────────────────────────────────────── */

export default function Home() {
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-card focus:px-4 focus:py-2 focus:text-sm focus:font-medium">
        Skip to main content
      </a>
      {/* Reading progress along the top edge (CSS scroll timeline, globals.css; hidden where unsupported). */}
      <div aria-hidden="true" className="scroll-progress" />

      <header className="site-header sticky top-0 z-40 border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/75">
        <nav aria-label="Main" className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-6">
          <Link href="/" aria-label="Aangan home" className="rounded-lg">
            <Logo />
          </Link>
          <ul className="ms-6 hidden items-center gap-1 text-sm font-medium text-muted-foreground md:flex">
            {[
              ['#how', 'How it works'],
              ['#features', 'Features'],
              ['#pricing', 'Pricing'],
            ].map(([href, label]) => (
              <li key={href}>
                <a href={href} className="inline-flex min-h-11 items-center rounded-lg px-3 hover:bg-muted hover:text-foreground">
                  {label}
                </a>
              </li>
            ))}
          </ul>
          <div className="ms-auto flex items-center gap-2">
            <Link href="/login" className={buttonVariants({ variant: 'ghost' })}>
              Log in
            </Link>
            <TrialButton className={cn(buttonVariants(), 'hidden sm:inline-flex')}>Start free trial</TrialButton>
          </div>
        </nav>
      </header>

      <RevealObserver />
      <main id="main" tabIndex={-1} className="focus:outline-none">
        {/* Hero */}
        <section className="relative isolate overflow-hidden border-b">
          <HeroSlider />
          <div className="relative z-10 mx-auto grid max-w-6xl items-center gap-12 px-4 pt-14 pb-10 sm:px-6 lg:grid-cols-[1.15fr_1fr] lg:pt-20">
            {/* No entrance animation on the headline: it's the largest element, so it shows at once (LCP). */}
            <div>
              <Kicker>For apartments &amp; gated communities in Hyderabad</Kicker>
              <h1 className="mt-6 font-serif text-[2.6rem] leading-[1.05] tracking-tight text-balance sm:text-6xl">
                Your society, run <em className="text-brand">transparently.</em>
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground">
                Complaints fixed on time, maintenance paid by UPI straight to your society&apos;s account, and every rupee on
                record. No more chasing anyone in the WhatsApp group.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <TrialButton className={cn(buttonVariants({ size: 'lg' }), 'shadow-[0_10px_24px_-12px_var(--color-primary)] transition-[translate,box-shadow,background-color] hover:-translate-y-0.5 motion-reduce:hover:translate-y-0')}>Start your 30-day free trial</TrialButton>
                <a href="#how" className={cn(buttonVariants({ size: 'lg', variant: 'outline' }), 'border-foreground/25 bg-card')}>
                  See how it works
                </a>
              </div>
              <ul className="mt-6 flex flex-wrap gap-2 text-sm font-medium">
                <li className="inline-flex items-center gap-2 rounded-lg border bg-card px-3 py-2">
                  <Sparkles className="size-4 text-brand" aria-hidden="true" /> Photos read and sorted for you
                </li>
                <li className="inline-flex items-center gap-2 rounded-lg border bg-card px-3 py-2">
                  <ShieldCheck className="size-4 text-brand" aria-hidden="true" /> Your money never passes through us
                </li>
              </ul>
            </div>

            {/* Product moment: what a resident sees after taking a photo */}
            <figure className="rise relative mx-auto w-full max-w-sm lg:max-w-none">
              <div className="absolute -inset-6 -z-10 rounded-[2rem] bg-brand-surface/10 blur-2xl" aria-hidden="true" />
              <div className="lift rounded-2xl border bg-card p-5 shadow-[0_30px_60px_-30px_rgb(0_0_0/0.35)]">
                <div className="flex items-center gap-3">
                  <span className="flex size-9 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground" aria-hidden="true">
                    A
                  </span>
                  <div>
                    <p className="text-sm font-semibold">Anjali · Common area</p>
                    <p className="text-xs text-muted-foreground">Just now</p>
                  </div>
                </div>
                <div className="relative mt-4 h-36 overflow-hidden rounded-xl border">
                  <Image src={unsplash(PHOTOS.electrician, 800)} alt="" fill sizes="(min-width: 1024px) 420px, 90vw" className="object-cover" />
                </div>
                <p className="mt-4 flex items-center gap-2 rounded-lg bg-brand-soft px-3 py-2 text-sm text-brand-strong">
                  <Sparkles className="size-4 shrink-0" aria-hidden="true" /> Looks like <strong>Electrical</strong>
                </p>
                <p className="mt-3 font-semibold">Sparking switchboard in the lobby</p>
                <p className="mt-1 text-sm text-muted-foreground">The main switchboard near the lift sparks when switched on.</p>
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-4 text-xs font-medium">
                  <span className="rounded-full bg-marigold-soft px-2.5 py-1 text-marigold-strong">High priority</span>
                  <span className="rounded-full bg-secondary px-2.5 py-1 text-secondary-foreground">Assigned to Ramesh</span>
                  <span className="text-muted-foreground">Due today, 6:00 pm</span>
                </div>
              </div>
              <figcaption className="sr-only">
                Example: a resident&apos;s photo of a sparking switchboard is read as an electrical fault, assigned to the electrician and given a fix-by time.
              </figcaption>
            </figure>
          </div>

          <dl className="rise relative z-10 mx-auto grid max-w-6xl grid-cols-2 gap-y-6 px-4 pt-6 pb-12 sm:px-6 lg:grid-cols-4">
            {stats.map(([num, label]) => (
              <div key={num} className="border-s ps-4 first:border-s-0 first:ps-0 lg:[&:nth-child(3)]:border-s max-lg:[&:nth-child(3)]:border-s-0 max-lg:[&:nth-child(3)]:ps-0">
                <dt className="font-serif text-2xl sm:text-3xl">{num}</dt>
                <dd className="mt-1 text-sm text-muted-foreground">{label}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Before / after */}
        <section className="px-4 py-20 sm:px-6 sm:py-24" aria-labelledby="compare-heading">
          <div className="reveal mx-auto max-w-2xl text-center">
            <Kicker className="justify-center">Before / after</Kicker>
            <h2 id="compare-heading" className="mt-4 font-serif text-4xl leading-tight text-balance sm:text-5xl">
              Forty-seven unread messages, or <em className="text-brand">one clear list.</em>
            </h2>
            <p className="mt-4 text-lg text-muted-foreground">Drag the handle: the same week in your society, in the WhatsApp group and in Aangan.</p>
          </div>
          <div className="reveal mx-auto mt-10 max-w-4xl">
            <CompareSlider before={<Before />} after={<After />} beforeLabel="the WhatsApp group today" afterLabel="the same complaints in Aangan" />
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="scroll-mt-20 border-y bg-muted/60 px-4 py-20 sm:px-6 sm:py-24">
          <div className="mx-auto grid max-w-6xl gap-12 lg:grid-cols-2 lg:gap-20">
            <div className="reveal lg:sticky lg:top-28 lg:self-start">
              <Kicker>How it works</Kicker>
              <h2 className="mt-4 font-serif text-4xl leading-tight text-balance sm:text-5xl">
                From a photo to <em className="text-brand">fixed,</em> in three steps.
              </h2>
              <p className="mt-4 max-w-md text-lg text-muted-foreground">
                Residents don&apos;t fill in forms and the committee doesn&apos;t chase. Everyone can see where things stand.
              </p>
            </div>
            <ol className="divide-y">
              {steps.map(([title, body], i) => (
                <li key={title} className="reveal flex gap-6 py-7 first:pt-0">
                  <span className="font-serif text-xl text-brand" aria-hidden="true">
                    0{i + 1}
                  </span>
                  <div>
                    <h3 className="text-lg font-semibold">{title}</h3>
                    <p className="mt-1.5 leading-relaxed text-muted-foreground">{body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Photo spotlights */}
        <section className="px-4 py-20 sm:px-6 sm:py-24" aria-label="Highlights">
          <div className="mx-auto grid max-w-6xl gap-20">
            {spotlights.map((s, i) => (
              <div key={s.kicker} className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
                <div className={cn('reveal zoom-on-hover relative aspect-[4/3] overflow-hidden rounded-3xl border', i % 2 === 1 && 'lg:order-2')}>
                  <Image src={unsplash(s.photo, 1200)} alt={s.alt} fill sizes="(min-width: 1024px) 560px, 92vw" className="object-cover" />
                </div>
                <div className="reveal">
                  <Kicker>{s.kicker}</Kicker>
                  <h2 className="mt-4 font-serif text-4xl leading-tight text-balance sm:text-5xl">
                    {s.title} <em className="text-brand">{s.accent}</em>
                  </h2>
                  <p className="mt-4 max-w-lg text-lg leading-relaxed text-muted-foreground">{s.body}</p>
                  <ul className="mt-6 space-y-2.5">
                    {s.points.map((pt) => (
                      <li key={pt} className="flex items-center gap-3">
                        <CircleCheck className="size-5 shrink-0 text-brand" aria-hidden="true" />
                        {pt}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Features */}
        <section id="features" className="scroll-mt-20 px-4 py-20 sm:px-6 sm:py-24">
          <div className="mx-auto max-w-6xl">
            <div className="reveal max-w-2xl">
              <Kicker>What&apos;s included</Kicker>
              <h2 className="mt-4 font-serif text-4xl leading-tight text-balance sm:text-5xl">Everything a committee runs on, from day one.</h2>
            </div>
            <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {features.map(([Icon, title, body]) => (
                <li key={title} className="reveal lift rounded-2xl border bg-card p-6">
                  <span className="inline-flex size-11 items-center justify-center rounded-xl bg-brand-soft text-brand">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 font-semibold">{title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Trust */}
        <section className="bg-brand-surface px-4 py-20 text-on-brand-surface sm:px-6 sm:py-24" aria-labelledby="trust-heading">
          <div className="mx-auto max-w-6xl">
            <div className="reveal max-w-2xl">
              <p className="inline-flex items-center gap-2 text-xs font-bold tracking-[0.14em] text-on-brand-surface uppercase">
                <span className="size-1.5 rounded-full bg-marigold" aria-hidden="true" />
                Why committees trust it
              </p>
              <h2 id="trust-heading" className="mt-4 font-serif text-4xl leading-tight text-balance sm:text-5xl">
                Built so nobody has to take anyone&apos;s word for it.
              </h2>
            </div>
            <ul className="mt-12 grid gap-x-10 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
              {trust.map(([title, body]) => (
                <li key={title} className="reveal flex gap-3">
                  <CircleCheck className="mt-0.5 size-5 shrink-0 text-marigold" aria-hidden="true" />
                  <div>
                    <h3 className="font-semibold">{title}</h3>
                    <p className="mt-1 text-sm opacity-90">{body}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="scroll-mt-20 px-4 py-20 sm:px-6 sm:py-24">
          <div className="mx-auto max-w-6xl">
            <div className="reveal mx-auto max-w-2xl text-center">
              <Kicker className="justify-center">Simple pricing</Kicker>
              <h2 className="mt-4 font-serif text-4xl leading-tight sm:text-5xl">Try everything free for 30 days.</h2>
            </div>
            <ul className="mt-12 grid gap-4 md:grid-cols-3">
              <li className="reveal lift flex flex-col rounded-2xl border-2 border-primary bg-card p-6">
                <span className="self-start rounded-full bg-marigold-soft px-2.5 py-1 text-xs font-semibold text-marigold-strong">Start here</span>
                <h3 className="mt-3 font-semibold">Free trial</h3>
                <p className="mt-2 font-serif text-4xl">
                  ₹0 <span className="font-sans text-sm text-muted-foreground">for 30 days</span>
                </p>
                <p className="mt-2 text-sm text-muted-foreground">The full product. No card, no commitment.</p>
              </li>
              <li className="reveal lift flex flex-col rounded-2xl border bg-card p-6">
                <h3 className="font-semibold">Starter</h3>
                <p className="mt-2 font-serif text-4xl">
                  ₹799 <span className="font-sans text-sm text-muted-foreground">/ month</span>
                </p>
                <p className="mt-2 text-sm text-muted-foreground">The whole building, up to 50 flats.</p>
              </li>
              <li className="reveal lift flex flex-col rounded-2xl border bg-card p-6">
                <h3 className="font-semibold">Essential</h3>
                <p className="mt-2 font-serif text-4xl">
                  ₹15 <span className="font-sans text-sm text-muted-foreground">/ flat / month</span>
                </p>
                <p className="mt-2 text-sm text-muted-foreground">51 flats and up, billed quarterly. 120 flats is ₹1,800 a month.</p>
              </li>
            </ul>
            <p className="mt-4 text-center text-sm text-muted-foreground">Prices plus GST. New features join your plan as they ship.</p>
          </div>
        </section>

        {/* Questions */}
        <section className="px-4 pb-20 sm:px-6 sm:pb-24" aria-labelledby="faq-heading">
          <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[1fr_1.4fr] lg:gap-16">
            <div className="reveal">
              <Kicker>Questions</Kicker>
              <h2 id="faq-heading" className="mt-4 font-serif text-4xl leading-tight text-balance sm:text-5xl">
                What committees <em className="text-brand">usually ask.</em>
              </h2>
            </div>
            <div className="reveal divide-y rounded-2xl border bg-card">
              {faqs.map(([q, a]) => (
                <details key={q} className="faq group px-5">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 font-semibold [&::-webkit-details-marker]:hidden">
                    {q}
                    <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-muted transition-transform duration-300 group-open:rotate-45" aria-hidden="true">
                      <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                        <path d="M12 5v14M5 12h14" />
                      </svg>
                    </span>
                  </summary>
                  <p className="pb-5 leading-relaxed text-muted-foreground">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Closing CTA */}
        <section className="px-4 pb-20 sm:px-6 sm:pb-24">
          <div className="reveal zoom-on-hover relative isolate mx-auto flex max-w-6xl flex-col items-start gap-6 overflow-hidden rounded-3xl p-8 text-white sm:p-12 lg:flex-row lg:items-center lg:justify-between">
            <Image src={unsplash(PHOTOS.neighbours, 1600)} alt="" fill sizes="(min-width: 1152px) 1152px, 100vw" className="-z-10 object-cover" />
            <div className="absolute inset-0 -z-10 bg-[linear-gradient(100deg,rgb(4_47_46/0.92)_0%,rgb(4_47_46/0.72)_55%,rgb(4_47_46/0.35)_100%)]" aria-hidden="true" />
            <h2 className="max-w-2xl font-serif text-3xl leading-tight text-balance sm:text-4xl">
              A calmer society starts with <em className="text-marigold">one shared place.</em>
            </h2>
            <TrialButton className={cn(buttonVariants({ size: 'lg' }), 'shrink-0 bg-white text-teal-950 hover:bg-white/90')}>Start your free trial</TrialButton>
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-[2fr_1fr_1fr_1fr]">
          <div>
            <Logo />
            <p className="mt-3 max-w-xs text-sm text-muted-foreground">Your society, run transparently. Complaints fixed, dues collected, every rupee on record.</p>
          </div>
          <nav aria-label="Product">
            <h2 className="text-sm font-semibold">Product</h2>
            <ul className="mt-3 space-y-1 text-sm text-muted-foreground">
              <li><a href="#how" className="inline-flex min-h-11 items-center hover:text-foreground sm:min-h-0 sm:py-1">How it works</a></li>
              <li><a href="#features" className="inline-flex min-h-11 items-center hover:text-foreground sm:min-h-0 sm:py-1">Features</a></li>
              <li><a href="#pricing" className="inline-flex min-h-11 items-center hover:text-foreground sm:min-h-0 sm:py-1">Pricing</a></li>
              <li><Link href="/login" className="inline-flex min-h-11 items-center hover:text-foreground sm:min-h-0 sm:py-1">Log in</Link></li>
            </ul>
          </nav>
          <nav aria-label="Legal">
            <h2 className="text-sm font-semibold">Legal</h2>
            <ul className="mt-3 space-y-1 text-sm text-muted-foreground">
              <li><Link href="/privacy" className="inline-flex min-h-11 items-center hover:text-foreground sm:min-h-0 sm:py-1">Privacy</Link></li>
              <li><Link href="/terms" className="inline-flex min-h-11 items-center hover:text-foreground sm:min-h-0 sm:py-1">Terms</Link></li>
              <li><Link href="/cookies" className="inline-flex min-h-11 items-center hover:text-foreground sm:min-h-0 sm:py-1">Cookies</Link></li>
            </ul>
          </nav>
          {trial && (
            <div>
              <h2 className="text-sm font-semibold">Talk to us</h2>
              <p className="mt-3 text-sm">
                <a href={trial.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-muted-foreground hover:text-foreground sm:min-h-0">
                  {trial.label}
                </a>
              </p>
            </div>
          )}
        </div>
        <div className="border-t">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-5 text-sm text-muted-foreground sm:px-6">
            <span>© {new Date().getFullYear()} Aangan · Made in Hyderabad</span>
            <LogoMark className="size-5" />
          </div>
        </div>
      </footer>

      {trial?.href.startsWith('https://wa.me/') && (
        <a
          href={trial.href}
          target="_blank"
          rel="noopener noreferrer"
          className="fixed end-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 inline-flex min-h-12 items-center gap-2 rounded-full bg-brand px-4 text-sm font-semibold text-primary-foreground shadow-[0_12px_28px_-12px_var(--color-primary)] transition-[translate] hover:-translate-y-0.5 motion-reduce:hover:translate-y-0"
        >
          <MessageCircle className="size-5" aria-hidden="true" /> Chat with us
        </a>
      )}
    </>
  )
}
