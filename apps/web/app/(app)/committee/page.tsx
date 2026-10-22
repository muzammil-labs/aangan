import type { Metadata } from "next";
import Link from "next/link";
import QRCode from "qrcode";
import { CheckCircle2, FileText, Megaphone, Receipt } from "lucide-react";
import { absoluteUrl } from "@aangan/config";
import { formatRupees } from "@aangan/core";
import { buttonVariants, cn } from "@aangan/ui";
import { CommitteeTabs } from "@/components/app/committee-tabs";
import { CopyButton } from "@/components/app/copy-button";
import { Progress, SectionCard } from "@/components/app/dashboard";
import { PageHeader } from "@/components/app/page-header";
import { SetupChecklist } from "@/components/app/setup-checklist";
import { SubmitButton } from "@/components/app/submit-button";
import { requireCommittee } from "@/lib/committee";
import { dateFormats } from "@/lib/dues";
import { getLocale, getT } from "@/lib/i18n-server";
import { getCommitteeToday, percent } from "@/lib/today";
import { decideMembership, regenerateInvite } from "./actions";
import { SignOffForm } from "./sign-off-form";

export const metadata: Metadata = { title: "Committee" };

/**
 * Committee Today (board review §6.2): one queue of what needs a decision, beside this month's numbers. A queue
 * shows only for the people whose permission acts on it (committee_today, migration 0023), so nobody is shown a
 * button the database would refuse.
 */
export default async function CommitteePage() {
  const { supabase, society, can } = await requireCommittee();
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  const fmt = dateFormats(locale);

  const [today, { data: soc }, { data: balances }, { data: fund }] = await Promise.all([
    getCommitteeToday(supabase, society.id),
    supabase.from("societies").select("invite_code").eq("id", society.id).single(),
    can("billing.manage")
      ? supabase.from("opening_balances").select("amount_paise, signed_off_at, imported_by").eq("society_id", society.id)
      : Promise.resolve({ data: null }),
    can("billing.manage")
      ? supabase.from("opening_funds").select("signed_off_at").eq("society_id", society.id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const inviteUrl = absoluteUrl(`/join/${soc?.invite_code}`);
  const qrSvg = await QRCode.toString(inviteUrl, { type: "svg", margin: 1, width: 192 });
  const unsigned = (balances ?? []).filter((b) => !b.signed_off_at);
  const owing = unsigned.filter((b) => Number(b.amount_paise) > 0);
  const ahead = unsigned.filter((b) => Number(b.amount_paise) < 0);
  const owingTotal = owing.reduce((s, b) => s + Number(b.amount_paise), 0);
  const aheadTotal = -ahead.reduce((s, b) => s + Number(b.amount_paise), 0);
  const importerIds = [...new Set(unsigned.map((b) => b.imported_by).filter((id): id is string => !!id))];
  const { data: importers } = importerIds.length
    ? await supabase.from("profiles").select("full_name").in("id", importerIds)
    : { data: [] as { full_name: string }[] };
  const importerNames = (importers ?? []).map((p) => p.full_name).join(", ");

  const m = today.month;
  const rate = percent(m.collected_paise, m.billed_paise);
  const queues = [today.payments, today.expenses, today.overdue_tickets, today.joins];
  const waiting = queues.reduce((n, q) => n + (q?.total ?? 0), 0) + (unsigned.length > 0 ? 1 : 0);
  const s = today.setup;
  const steps = [
    { key: "flats", title: "Add your flats", body: "Upload the flat list (blocks, numbers, areas) from a spreadsheet.", href: "/committee/flats", done: s.units > 0 },
    { key: "balances", title: t("setup.stepBalancesTitle"), body: t("setup.stepBalancesBody"), href: "/committee/flats#balances", done: s.units > 0 && unsigned.length === 0 },
    { key: "baseline", title: t("setup.stepBaselineTitle"), body: t("setup.stepBaselineBody"), href: "/committee/baseline", done: can("billing.manage") ? s.baselines > 0 : true },
    // Optional (0040): without it the report's fund tile reads "Collected minus spent" and no bank balance is shown.
    ...(can("billing.manage")
      ? [{ key: "fund", title: t("openingFund.stepTitle"), body: t("openingFund.stepBody"), href: "/committee/opening-fund", done: !!fund?.signed_off_at, optional: true }]
      : []),
    { key: "upi", title: "Set the society's UPI ID", body: "Where residents pay. Use the society account, never a personal one.", href: "/committee/billing", done: s.upi_set },
    { key: "rule", title: "Add the monthly maintenance charge", body: "Per sq ft or the same for every flat.", href: "/committee/billing", done: s.rules > 0 },
    { key: "invoices", title: "Send the first invoices", body: "One tap creates this month's invoices for every flat.", href: "/committee/billing", done: s.invoices > 0 },
    { key: "invite", title: "Invite residents", body: "Share the link or QR in your WhatsApp group.", href: "/committee#invite", done: s.residents >= 3 },
    { key: "notice", title: "Post a welcome notice", body: "Tell residents what Aangan is for and how to pay.", href: "/notices", done: s.notices > 0 },
  ];
  const month = new Date().toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", month: "long", year: "numeric" });

  return (
    <div className="space-y-8">
      <PageHeader
        title={t("today.committeeToday")}
        description={`${society.name} · ${month}`}
        actions={
          <>
            <Link href="/notices" className={cn(buttonVariants({ variant: "outline" }), "gap-2 bg-card")}>
              <Megaphone className="size-4" aria-hidden="true" /> {t("nav.notices")}
            </Link>
            <Link href="/reports" className={cn(buttonVariants({ variant: "outline" }), "gap-2 bg-card")}>
              <FileText className="size-4" aria-hidden="true" /> {t("report.indexTitle")}
            </Link>
            {can("billing.manage") && (
              <Link href="/committee/billing" className={cn(buttonVariants(), "gap-2")}>
                <Receipt className="size-4" aria-hidden="true" /> {t("nav.billing")}
              </Link>
            )}
          </>
        }
      />
      <CommitteeTabs />
      <SetupChecklist steps={steps} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <SectionCard title={waiting > 0 ? t("today.queueTitleCount", { count: waiting }) : t("today.queueTitle")}>
          {waiting === 0 && (
            <p className="flex items-center gap-2 px-5 py-8 text-sm text-muted-foreground">
              <CheckCircle2 className="size-5 shrink-0 text-brand" aria-hidden="true" /> {t("today.queueClear")}
            </p>
          )}

          {can("billing.manage") && unsigned.length > 0 && (
            <div className="space-y-3 border-b bg-marigold-soft px-5 py-4 text-marigold-strong last:border-b-0">
              <div>
                <h3 className="text-sm font-semibold">{t("setup.bannerTitle")}</h3>
                <p className="mt-1 text-sm">
                  {[
                    owing.length > 0 && t("setup.bannerOwe", { count: owing.length, amount: formatRupees(owingTotal) }),
                    ahead.length > 0 && t("setup.bannerAdvance", { count: ahead.length, amount: formatRupees(aheadTotal) }),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  {" · "}
                  <Link href="/committee/flats#balances" className="font-medium underline underline-offset-2">{t("setup.bannerCheck")}</Link>
                </p>
                {importerNames && <p className="mt-1 text-sm">{t("setup.bannerImporter", { name: importerNames })}</p>}
              </div>
              <SignOffForm label={t("setup.signOff")} pendingLabel={t("setup.signingOff")} />
            </div>
          )}

          {today.payments && today.payments.total > 0 && (
            <QueueGroup title={t("today.payments", { count: today.payments.total })} href="/committee/payments" action={t("today.review")} more={today.payments.total - today.payments.items.length} moreText={(n) => t("today.queueMore", { count: n })}>
              {today.payments.items.map((p) => (
                <QueueRow key={p.id} href="/committee/payments" title={t("today.paymentItem", { flat: p.flat, utr: p.utr })} detail={t("today.paymentPaid", { date: fmt.short(p.paid_on) })} end={formatRupees(p.amount_paise)} />
              ))}
            </QueueGroup>
          )}

          {today.expenses && today.expenses.total > 0 && (
            <QueueGroup title={t("today.expenses", { count: today.expenses.total })} href="/committee/expenses" action={t("today.review")} hint={t("today.expensesHint")} more={today.expenses.total - today.expenses.items.length} moreText={(n) => t("today.queueMore", { count: n })}>
              {today.expenses.items.map((e) => (
                <QueueRow key={e.id} href="/committee/expenses" title={e.description} detail={e.vendor ?? undefined} end={formatRupees(e.amount_paise)} />
              ))}
            </QueueGroup>
          )}

          {today.overdue_tickets && today.overdue_tickets.total > 0 && (
            <QueueGroup title={t("today.overdue", { count: today.overdue_tickets.total })} href="/complaints" action={t("today.open")} more={today.overdue_tickets.total - today.overdue_tickets.items.length} moreText={(n) => t("today.queueMore", { count: n })}>
              {today.overdue_tickets.items.map((c) => (
                <QueueRow key={c.id} href={`/complaints/${c.id}`} title={t("today.overdueItem", { number: c.number, title: c.title })} detail={c.flat ? t("shell.flat", { flat: c.flat }) : t("today.commonArea")} />
              ))}
            </QueueGroup>
          )}

          {today.joins && today.joins.total > 0 && (
            <QueueGroup title={t("today.joins", { count: today.joins.total })} more={today.joins.total - today.joins.items.length} moreText={(n) => t("today.queueMore", { count: n })}>
              {today.joins.items.map((j) => (
                <li key={j.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{t("today.joinItem", { name: j.name, relation: j.relation })}</p>
                    <p className="truncate text-xs text-muted-foreground">{j.flat ? t("shell.flat", { flat: j.flat }) : t("today.noFlat2")}</p>
                  </div>
                  <form action={decideMembership} className="flex gap-2">
                    <input type="hidden" name="membership" value={j.id} />
                    <SubmitButton name="decision" value="reject" variant="outline" className="min-h-11">{t("today.reject")}</SubmitButton>
                    <SubmitButton name="decision" value="approve" className="min-h-11">{t("today.approve")}</SubmitButton>
                  </form>
                </li>
              ))}
            </QueueGroup>
          )}
        </SectionCard>

        <SectionCard title={t("today.month")}>
          <dl className="divide-y">
            <div className="space-y-2 px-5 py-4">
              <dt className="text-xs font-medium text-muted-foreground">{t("today.collected")}</dt>
              <dd className="text-xl font-semibold tabular-nums">{m.billed_paise > 0 ? `${rate}%` : t("today.notAvailable")}</dd>
              {m.billed_paise > 0 && (
                <dd className="space-y-1">
                  <Progress value={rate} label={t("today.collectedOf", { rate, billed: formatRupees(m.billed_paise) })} />
                  <span className="block text-xs text-muted-foreground">{t("today.collectedOf", { rate, billed: formatRupees(m.billed_paise) })}</span>
                </dd>
              )}
            </div>
            {m.overdue_flats !== null && (
              <div className="px-5 py-4">
                <dt className="text-xs font-medium text-muted-foreground">{t("today.overdueFlats")}</dt>
                <dd className={cn("mt-1 text-xl font-semibold tabular-nums", m.overdue_flats > 0 && "text-marigold-strong")}>
                  {m.overdue_flats > 0 ? (
                    <Link href="/committee/dues" className="hover:underline">{m.overdue_flats}</Link>
                  ) : (
                    t("today.overdueFlatsNone")
                  )}
                </dd>
              </div>
            )}
            <div className="px-5 py-4">
              <dt className="text-xs font-medium text-muted-foreground">{t("today.fixedOnTime")}</dt>
              <dd className="mt-1 text-xl font-semibold tabular-nums">{m.fixed > 0 ? `${percent(m.fixed_on_time, m.fixed)}%` : t("today.notAvailable")}</dd>
              {m.fixed > 0 && <dd className="mt-1 text-xs text-muted-foreground">{t("today.fixedOnTimeOf", { on: m.fixed_on_time, fixed: m.fixed })}</dd>}
            </div>
            <div className="px-5 py-4">
              <dt className="text-xs font-medium text-muted-foreground">{t("today.noticeRead")}</dt>
              <dd className="mt-1 text-xl font-semibold tabular-nums">{m.notice_read_percent === null ? t("today.notAvailable") : `${m.notice_read_percent}%`}</dd>
              {m.notice_read_percent !== null && <dd className="mt-1 text-xs text-muted-foreground">{t("today.noticeReadHint")}</dd>}
            </div>
          </dl>
        </SectionCard>
      </div>

      <div id="invite" className="scroll-mt-24">
        <SectionCard title="Invite residents">
          <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-start">
            <div className="w-36 shrink-0 rounded-lg border bg-white p-2 [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: qrSvg }} aria-label="QR code for the invite link" role="img" />
            <div className="min-w-0 space-y-3">
              <p className="text-sm text-muted-foreground">Share the link in your society&apos;s WhatsApp group, or print the poster for each lobby.</p>
              <p className="break-all rounded-lg bg-muted px-3 py-2 font-mono text-xs">{inviteUrl}</p>
              <div className="flex flex-wrap gap-2">
                <CopyButton text={inviteUrl} />
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(`Join ${society.name} on Aangan: ${inviteUrl}`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 items-center rounded-lg border bg-card px-3 text-sm font-medium transition-colors hover:bg-accent"
                >
                  Share on WhatsApp
                </a>
                <Link href="/committee/poster" className="inline-flex h-10 items-center rounded-lg border bg-card px-3 text-sm font-medium transition-colors hover:bg-accent">
                  Lobby poster
                </Link>
              </div>
              {can("society.manage") && (
                <form action={regenerateInvite}>
                  <button type="submit" className="min-h-8 text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground">
                    Make a new link (the old one stops working)
                  </button>
                </form>
              )}
            </div>
          </div>
        </SectionCard>
      </div>

      {(can("society.manage") || can("billing.manage")) && (
        <SectionCard title="Your society's data">
          <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="max-w-xl text-sm text-muted-foreground">
              Download everything your society holds in Aangan (flats, members, dues, payments, receipts, the ledger,
              complaints, expenses and more) as spreadsheets in one file. It belongs to your society; take it any time.
            </p>
            <a href="/committee/export" className={cn(buttonVariants({ variant: "outline" }), "shrink-0 gap-2 bg-card")}>
              <FileText className="size-4" aria-hidden="true" /> Download everything
            </a>
          </div>
        </SectionCard>
      )}
    </div>
  );
}

/** One kind of decision: how many wait, where to act on all of them, and the first few. */
function QueueGroup({
  title,
  href,
  action,
  hint,
  more,
  moreText,
  children,
}: {
  title: string;
  href?: string;
  action?: string;
  hint?: string;
  more: number;
  moreText: (n: number) => string;
  children: React.ReactNode;
}) {
  return (
    <div className="border-b last:border-b-0">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-muted/40 px-5 py-2.5">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold">{title}</h3>
          {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
        {href && action && (
          <Link href={href} className="inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline">{action}</Link>
        )}
      </div>
      <ul className="divide-y">{children}</ul>
      {more > 0 && <p className="px-5 pb-3 text-xs text-muted-foreground">{moreText(more)}</p>}
    </div>
  );
}

function QueueRow({ href, title, detail, end }: { href: string; title: string; detail?: string; end?: string }) {
  return (
    <li>
      <Link href={href} className="flex min-h-11 items-center gap-4 px-5 py-3 transition-colors hover:bg-muted/60">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{title}</p>
          {detail && <p className="truncate text-xs text-muted-foreground">{detail}</p>}
        </div>
        {end && <span className="shrink-0 text-sm font-semibold tabular-nums">{end}</span>}
      </Link>
    </li>
  );
}
