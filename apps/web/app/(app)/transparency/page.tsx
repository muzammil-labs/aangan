import type { Metadata } from "next";
import Link from "next/link";
import { Eye, IndianRupee, PiggyBank, ShieldCheck, Wallet } from "lucide-react";
import { amcState, byRenewal, formatRupees, istToday } from "@aangan/core";
import { buttonVariants, cn } from "@aangan/ui";
import { EmptyRow, SectionCard, StatCard } from "@/components/app/dashboard";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { expenseLabelT } from "@/lib/expenses";
import { dateFormats } from "@/lib/dues";
import { intlTag } from "@/lib/i18n";
import { getLocale, getT } from "@/lib/i18n-server";
import { requireSociety } from "@/lib/society";
import { AMC_STYLES, amcText, vendorCategoryLabel } from "@/lib/vendors";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("nav.transparency") };
}

type Summary = {
  months: { month: string; collected_paise: number; spent_paise: number }[];
  categories: { category: string; spent_paise: number }[];
  balance_paise: number;
  // 'bank' once the committee has recorded and a second member signed off the bank balance (0040); absent before 0040.
  fund_basis?: "bank" | "since_joining";
  complaints: { raised: number; fixed: number; on_time: number; avg_rating: number | null };
};
type Contract = { id: string; name: string; category: string; amc_end: string | null; contract_paise: number | null };
type Expense = { id: string; spent_on: string; category: string; description: string; vendor: string | null; amount_paise: number };

export default async function TransparencyPage() {
  const { supabase, society } = await requireSociety();
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  if (!society) return <EmptyState icon={Eye} title={t("dues.joinFirstTitle")} body={t("transparency.joinBody")} />;
  const fmt = dateFormats(locale);
  const monthName = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString(intlTag(locale), { month: "short" });
  const [{ data: summary }, { data: contractRows }, { data: recent }] = await Promise.all([
    supabase.rpc("transparency_summary", { p_society: society.id, p_months: 6 }),
    // Running maintenance contracts (0022): who services what, until when, for how much.
    supabase
      .from("vendors")
      .select("id, name, category, amc_end, contract_paise")
      .eq("society_id", society.id)
      .eq("active", true)
      .not("amc_end", "is", null),
    supabase
      .from("expenses")
      .select("id, spent_on, category, description, vendor, amount_paise")
      .eq("society_id", society.id)
      .eq("status", "approved")
      .order("spent_on", { ascending: false })
      .limit(10),
  ]);
  const s = summary as Summary | null;
  if (!s) return <EmptyState icon={Eye} title={t("transparency.unavailableTitle")} body={t("transparency.unavailableBody")} />;

  const now = s.months.at(-1);
  const max = Math.max(1, ...s.months.flatMap((m) => [Number(m.collected_paise), Number(m.spent_paise)]));
  const totalSpent = s.categories.reduce((sum, c) => sum + Number(c.spent_paise), 0);
  const c = s.complaints;
  const onTimePct = c.fixed ? Math.round((c.on_time / c.fixed) * 100) : null;
  const expenses = (recent ?? []) as Expense[];
  const empty = s.months.every((m) => !m.collected_paise && !m.spent_paise);
  const today = istToday();
  const contracts = byRenewal((contractRows ?? []) as Contract[], today);
  const endText = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString(intlTag(locale), { dateStyle: "medium" });

  return (
    <div className="space-y-8">
      <PageHeader
        title={t("nav.transparency")}
        description={t("transparency.description", { society: society.name })}
        actions={<Link href="/reports" className={cn(buttonVariants({ variant: "outline" }), "bg-card")}>{t("report.indexTitle")}</Link>}
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4 [&>*]:min-w-0">
        <StatCard icon={IndianRupee} label={t("transparency.collectedMonth")} value={formatRupees(Number(now?.collected_paise ?? 0))} />
        <StatCard icon={Wallet} label={t("transparency.spentMonth")} value={formatRupees(Number(now?.spent_paise ?? 0))} tone="marigold" />
        <StatCard
          icon={PiggyBank}
          label={s.fund_basis === "bank" ? t("report.fund") : t("report.fundSince")}
          value={formatRupees(Number(s.balance_paise))}
          detail={s.fund_basis === "bank" ? t("transparency.fundDetailBank") : t("transparency.fundDetail")}
          tone="neutral"
        />
        <StatCard
          icon={ShieldCheck}
          label={t("transparency.onTime")}
          value={onTimePct === null ? "—" : `${onTimePct}%`}
          detail={t("transparency.onTimeDetail", { fixed: c.fixed, raised: c.raised })}
        />
      </div>

      <SectionCard title={t("transparency.chartTitle")}>
        {empty ? (
          <EmptyRow>{t("transparency.chartEmpty")}</EmptyRow>
        ) : (
          <div className="p-5">
            <div className="flex items-center gap-4 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-brand" aria-hidden="true" /> {t("report.collected")}</span>
              <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-marigold" aria-hidden="true" /> {t("report.spent")}</span>
            </div>
            <ul className="mt-4 grid h-44 grid-cols-6 items-end gap-3">
              {s.months.map((m) => (
                <li key={m.month} className="flex h-full flex-col justify-end">
                  <div className="flex flex-1 items-end justify-center gap-1.5" role="img" aria-label={t("transparency.chartLabel", { month: monthName(m.month), collected: formatRupees(Number(m.collected_paise)), spent: formatRupees(Number(m.spent_paise)) })}>
                    <div className="w-1/2 max-w-8 rounded-t bg-brand transition-[height] duration-700" style={{ height: `${(Number(m.collected_paise) / max) * 100}%` }} />
                    <div className="w-1/2 max-w-8 rounded-t bg-marigold transition-[height] duration-700" style={{ height: `${(Number(m.spent_paise) / max) * 100}%` }} />
                  </div>
                  <p className="mt-2 text-center text-xs text-muted-foreground">{monthName(m.month)}</p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </SectionCard>

      <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
        <SectionCard title={t("transparency.whereTitle")}>
          {s.categories.length === 0 ? (
            <EmptyRow>{t("transparency.whereEmpty")}</EmptyRow>
          ) : (
            <ul className="space-y-4 p-5">
              {s.categories.map((cat) => {
                const pct = totalSpent ? Math.round((Number(cat.spent_paise) / totalSpent) * 100) : 0;
                return (
                  <li key={cat.category}>
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span>{expenseLabelT(t, cat.category)}</span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">{formatRupees(Number(cat.spent_paise))} · {pct}%</span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted" role="img" aria-label={t("transparency.whereLabel", { category: expenseLabelT(t, cat.category), percent: pct })}>
                      <div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </SectionCard>

        <SectionCard title={t("transparency.recentTitle")}>
          {expenses.length === 0 ? (
            <EmptyRow>{t("transparency.recentEmpty")}</EmptyRow>
          ) : (
            <ul className="divide-y">
              {expenses.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{e.description}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {expenseLabelT(t, e.category)} · {fmt.date(e.spent_on)}
                      {e.vendor ? ` · ${e.vendor}` : ""}
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-semibold tabular-nums">{formatRupees(e.amount_paise)}</span>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      <SectionCard title={t("vendors.transparencyTitle")}>
        {contracts.length === 0 ? (
          <EmptyRow>{t("vendors.transparencyEmpty")}</EmptyRow>
        ) : (
          <ul className="divide-y">
            {contracts.map((v) => {
              const st = amcState(v.amc_end, today);
              return (
                <li key={v.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{v.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {vendorCategoryLabel(t, v.category)}
                      {v.contract_paise != null ? ` · ${t("vendors.value", { amount: formatRupees(v.contract_paise) })}` : ""}
                    </p>
                  </div>
                  <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium", AMC_STYLES[st.state])}>
                    {amcText(t, st, v.amc_end ? endText(v.amc_end) : "")}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </SectionCard>

      <p className="text-center text-xs text-muted-foreground">
        {t("transparency.footer")}
        {c.avg_rating ? ` ${t("transparency.footerRating", { rating: c.avg_rating })}` : ""}
      </p>
    </div>
  );
}
