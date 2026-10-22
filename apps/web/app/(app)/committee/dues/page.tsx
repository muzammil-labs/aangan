import type { Metadata } from "next";
import { AlertTriangle, Download, IndianRupee, PiggyBank, Receipt } from "lucide-react";
import { absoluteUrl } from "@aangan/config";
import { formatRupees } from "@aangan/core";
import { buttonVariants, cn } from "@aangan/ui";
import { CommitteeTabs } from "@/components/app/committee-tabs";
import { EmptyRow, Progress, SectionCard, StatCard } from "@/components/app/dashboard";
import { PageHeader } from "@/components/app/page-header";
import { requireCommittee } from "@/lib/committee";
import { dateFormats, lateText } from "@/lib/dues";
import { getLocale, getT } from "@/lib/i18n-server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("cm.dues.title") };
}

type Defaulter = { unit_id: string; flat: string; balance_paise: number; oldest_due: string | null; days_overdue: number; open_invoices: number };
type Summary = { billed_paise: number; collected_paise: number; outstanding_paise: number; advance_paise: number; collection_rate: number | null };

export default async function DuesOverviewPage() {
  const { supabase, society, can } = await requireCommittee();
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  const fmt = dateFormats(locale);
  const month = new Date().toISOString().slice(0, 7);
  const money = can("billing.manage") || can("payments.confirm");
  const [{ data: summary }, defaulters] = await Promise.all([
    supabase.rpc("collection_summary", { p_society: society.id, p_period: `${month}-01` }).maybeSingle<Summary>(),
    money
      ? supabase.rpc("defaulters", { p_society: society.id }).then((r) => (r.data ?? []) as Defaulter[])
      : Promise.resolve([] as Defaulter[]),
  ]);
  const s = summary ?? { billed_paise: 0, collected_paise: 0, outstanding_paise: 0, advance_paise: 0, collection_rate: null };
  const rate = Math.round(Number(s.collection_rate ?? 0));
  const late = defaulters.filter((d) => d.days_overdue > 0).length;

  return (
    <div className="space-y-8">
      <PageHeader
        title={t("cm.dues.title")}
        description={`${society.name} · ${fmt.month(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }))}`}
        actions={
          money && (
            <a href="/committee/dues/export" className={cn(buttonVariants({ variant: "outline" }), "gap-2 bg-card")}>
              <Download className="size-4" aria-hidden="true" /> {t("cm.dues.exportCsv")}
            </a>
          )
        }
      />
      <CommitteeTabs />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4 [&>*]:min-w-0">
        <StatCard icon={Receipt} label={t("cm.dues.billed")} value={formatRupees(Number(s.billed_paise))} tone="neutral" />
        <StatCard
          icon={IndianRupee}
          label={t("cm.dues.collected")}
          value={formatRupees(Number(s.collected_paise))}
          detail={s.collection_rate === null ? t("cm.dues.nothingBilled") : t("cm.dues.collectedRate", { rate })}
          footer={<Progress value={rate} label={t("cm.dues.progressLabel", { rate })} />}
        />
        <StatCard
          icon={AlertTriangle}
          label={t("cm.dues.outstanding")}
          value={formatRupees(Number(s.outstanding_paise))}
          detail={money ? t("cm.dues.outstandingDetail", { flats: defaulters.length, late }) : undefined}
          tone={late ? "marigold" : "neutral"}
        />
        <StatCard icon={PiggyBank} label={t("cm.dues.advance")} value={formatRupees(Number(s.advance_paise))} tone="neutral" />
      </div>

      <SectionCard title={t("cm.dues.flatsTitle", { count: defaulters.length })}>
        {!money ? (
          <EmptyRow>{t("cm.dues.onlyTreasurer")}</EmptyRow>
        ) : defaulters.length === 0 ? (
          <EmptyRow>{t("cm.dues.allPaid")}</EmptyRow>
        ) : (
          <ul className="divide-y">
            {defaulters.map((d) => {
              const reminder = t("cm.dues.reminder", { society: society.name, flat: d.flat, amount: formatRupees(Number(d.balance_paise)), url: absoluteUrl("/dues") });
              return (
                <li key={d.unit_id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">
                      {d.flat} <span className="ms-1 font-semibold tabular-nums">{formatRupees(Number(d.balance_paise))}</span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {d.open_invoices === 1 ? t("cm.dues.unpaidOne") : t("cm.dues.unpaidMany", { count: d.open_invoices })}
                      {d.oldest_due ? ` · ${t("cm.dues.oldest", { date: fmt.date(d.oldest_due) })}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    {d.days_overdue > 0 && (
                      <span className="rounded-full bg-marigold-soft px-2.5 py-1 text-xs font-medium text-marigold-strong">{lateText(t, d.days_overdue)}</span>
                    )}
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(reminder)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-9 items-center rounded-lg border bg-card px-3 text-sm font-medium text-brand transition-colors hover:bg-brand-soft"
                    >
                      {t("cm.dues.sendReminder")}
                    </a>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </SectionCard>
    </div>
  );
}
