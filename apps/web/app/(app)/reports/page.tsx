import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, FileText } from "lucide-react";
import { monthSlug, recentMonths } from "@aangan/core";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { dateFormats, todayIst } from "@/lib/dues";
import { getLocale, getT } from "@/lib/i18n-server";
import { requireSociety } from "@/lib/society";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("report.indexTitle") };
}

/** The last six months, newest first; each opens that month's one-page report. */
export default async function ReportsPage() {
  const { society } = await requireSociety();
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  if (!society) return <EmptyState icon={FileText} title={t("report.indexTitle")} body={t("today.noFlat")} />;

  const fmt = dateFormats(locale);
  const months = recentMonths(todayIst(), 6);

  return (
    <div className="space-y-6">
      <PageHeader title={t("report.indexTitle")} description={t("report.indexIntro")} />
      <ul className="divide-y rounded-xl border bg-card">
        {months.map((m, i) => (
          <li key={m}>
            <Link href={`/reports/${monthSlug(m)}`} className="flex min-h-14 items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-muted/60">
              <span className="font-medium">{i === 0 ? t("report.monthSoFar", { month: fmt.month(m) }) : fmt.month(m)}</span>
              <span className="inline-flex items-center gap-1.5 text-sm text-brand">
                {t("report.open")} <ArrowRight className="size-4" aria-hidden="true" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
