import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { isFutureMonth, parseReportMonth } from "@aangan/core";
import { palette } from "@aangan/ui";
import { PrintButton } from "@/components/app/print-button";
import { dateFormats, todayIst } from "@/lib/dues";
import { getLocale, getT } from "@/lib/i18n-server";
import { buildReportView, getMonthlyReport } from "@/lib/report";
import { requireSociety } from "@/lib/society";
import { SharePicture } from "./share-picture";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("report.title") };
}

/**
 * One month, one page (board review §6.1: "a report worth sharing"). Every figure comes from monthly_report
 * (migration 0024), which also cross-checks them against the ledger. Prints to A4; "Save as PDF" is the browser's.
 * The sheet is fixed black on white like the receipt, so it prints the same in dark mode.
 */
export default async function ReportPage({ params }: { params: Promise<{ month: string }> }) {
  const { month } = await params;
  const monthStart = parseReportMonth(month);
  if (!monthStart || isFutureMonth(monthStart, todayIst())) notFound();

  const { supabase, society, can } = await requireSociety();
  if (!society) notFound();
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  const report = await getMonthlyReport(supabase, society.id, monthStart);
  if (!report) notFound();

  const view = buildReportView(report, t, locale);
  const fmt = dateFormats(locale);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="space-y-4 print:hidden">
        <Link href="/reports" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-brand hover:underline">
          <ArrowLeft className="size-4" aria-hidden="true" /> {t("report.indexTitle")}
        </Link>
        <div className="flex flex-wrap items-start gap-4">
          <PrintButton label={t("report.print")} />
          <SharePicture month={month} society={view.society} monthLabel={fmt.month(monthStart)} />
        </div>
        {report.fund_basis !== "bank" && can("billing.manage") && (
          <p className="max-w-prose rounded-lg border bg-card p-3 text-sm text-muted-foreground">
            {t("openingFund.reportHint")}{" "}
            <Link href="/committee/opening-fund" className="font-medium text-brand underline underline-offset-2">{t("openingFund.reportHintLink")}</Link>
          </p>
        )}
      </div>

      <article className="space-y-8 rounded-2xl border bg-white p-6 text-stone-900 sm:p-10 print:border-0 print:p-0" aria-labelledby="report-title">
        <header className="space-y-1">
          <p className="text-xs font-bold tracking-[0.2em] uppercase" style={{ color: palette.teal700 }}>{t("report.brand")}</p>
          <h1 id="report-title" className="text-3xl font-bold tracking-tight">{view.society}</h1>
          <p className="text-lg text-stone-600">{t("report.title")} · {view.monthLabel}</p>
          <p className="text-sm text-stone-600">{t("report.tagline")}</p>
        </header>

        <dl className="grid gap-3 sm:grid-cols-2">
          {view.stats.map((s) => (
            <div key={s.key} className="rounded-xl p-4" style={{ background: "#F0FDFA" }}>
              <dt className="text-sm text-stone-600">{s.label}</dt>
              <dd className="mt-1 text-3xl font-bold tabular-nums" style={{ color: palette.teal900 }}>{s.value}</dd>
              <dd className="mt-1 text-sm text-stone-600">{s.note}</dd>
            </div>
          ))}
        </dl>

        <section aria-labelledby="spend-title" className="space-y-3">
          <h2 id="spend-title" className="text-lg font-semibold">{t("report.spendTitle")}</h2>
          {view.spend.length === 0 ? (
            <p className="text-sm text-stone-600">{t("report.spendEmpty")}</p>
          ) : (
            <ul className="space-y-3">
              {view.spend.map((s) => (
                <li key={s.key}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span>{s.label} · {s.percent}%</span>
                    <span className="font-semibold tabular-nums">{s.amount}</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-stone-200" role="img" aria-label={`${s.label}: ${s.percent}%`}>
                    <div className="h-full rounded-full" style={{ width: `${Math.max(s.percent, 2)}%`, background: palette.teal700 }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="complaints-title" className="space-y-1">
          <h2 id="complaints-title" className="text-lg font-semibold">{t("report.complaintsTitle")}</h2>
          <p className="text-sm">{view.complaints ? view.complaints.line : t("report.complaintsNone")}</p>
          {view.complaints?.rating && <p className="text-sm text-stone-600">{view.complaints.rating}</p>}
        </section>

        {view.contracts.length > 0 && (
          <section aria-labelledby="contracts-title" className="space-y-2">
            <h2 id="contracts-title" className="text-lg font-semibold">{t("report.contractsTitle")}</h2>
            <ul className="divide-y divide-stone-200 text-sm">
              {view.contracts.map((c) => (
                <li key={`${c.name}-${c.until}`} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2">
                  <span>{c.name} · <span className="text-stone-600">{c.category}</span></span>
                  <span className="text-stone-600">{c.until}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <footer className="space-y-2 border-t border-stone-200 pt-4 text-sm">
          <p role="status" className="font-semibold" style={{ color: view.checked ? palette.teal900 : "#92400E" }}>
            {view.checked ? t("report.checked") : t("report.notChecked")}
          </p>
          <p className="text-stone-600">{t("report.footer")}</p>
        </footer>
      </article>
    </div>
  );
}
