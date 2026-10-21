import type { Metadata } from "next";
import Link from "next/link";
import { Eye, IndianRupee, PiggyBank, ShieldCheck, Wallet } from "lucide-react";
import { amcState, byRenewal, formatRupees, istToday } from "@aangan/core";
import { buttonVariants, cn } from "@aangan/ui";
import { EmptyRow, SectionCard, StatCard } from "@/components/app/dashboard";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { expenseLabel } from "@/lib/expenses";
import { intlTag } from "@/lib/i18n";
import { getLocale, getT } from "@/lib/i18n-server";
import { dateLabel } from "@/lib/money";
import { requireSociety } from "@/lib/society";
import { AMC_STYLES, amcText, vendorCategoryLabel } from "@/lib/vendors";

export const metadata: Metadata = { title: "Transparency" };

type Summary = {
  months: { month: string; collected_paise: number; spent_paise: number }[];
  categories: { category: string; spent_paise: number }[];
  balance_paise: number;
  complaints: { raised: number; fixed: number; on_time: number; avg_rating: number | null };
};
type Contract = { id: string; name: string; category: string; amc_end: string | null; contract_paise: number | null };
type Expense = { id: string; spent_on: string; category: string; description: string; vendor: string | null; amount_paise: number };

const monthName = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { month: "short" });

export default async function TransparencyPage() {
  const { supabase, society } = await requireSociety();
  if (!society) return <EmptyState icon={Eye} title="Join your society first" body="You'll see where the society's money comes from and goes." />;

  const [t, locale] = await Promise.all([getT(), getLocale()]);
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
  if (!s) return <EmptyState icon={Eye} title="Not available right now" body="Try again in a moment." />;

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
        title="Transparency"
        description={`${society.name} · what came in, what went out, and how problems are handled`}
        actions={<Link href="/reports" className={cn(buttonVariants({ variant: "outline" }), "bg-card")}>{t("report.indexTitle")}</Link>}
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4 [&>*]:min-w-0">
        <StatCard icon={IndianRupee} label="Collected this month" value={formatRupees(Number(now?.collected_paise ?? 0))} />
        <StatCard icon={Wallet} label="Spent this month" value={formatRupees(Number(now?.spent_paise ?? 0))} tone="marigold" />
        <StatCard icon={PiggyBank} label="Society fund" value={formatRupees(Number(s.balance_paise))} detail="All collections minus approved spending" tone="neutral" />
        <StatCard
          icon={ShieldCheck}
          label="Complaints fixed on time"
          value={onTimePct === null ? "—" : `${onTimePct}%`}
          detail={`${c.fixed} of ${c.raised} fixed in 90 days`}
        />
      </div>

      <SectionCard title="Collected and spent, last 6 months">
        {empty ? (
          <EmptyRow>Numbers appear here once payments are confirmed and the committee records expenses.</EmptyRow>
        ) : (
          <div className="p-5">
            <div className="flex items-center gap-4 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-brand" aria-hidden="true" /> Collected</span>
              <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-marigold" aria-hidden="true" /> Spent</span>
            </div>
            <ul className="mt-4 grid h-44 grid-cols-6 items-end gap-3">
              {s.months.map((m) => (
                <li key={m.month} className="flex h-full flex-col justify-end">
                  <div className="flex flex-1 items-end justify-center gap-1.5" role="img" aria-label={`${monthName(m.month)}: collected ${formatRupees(Number(m.collected_paise))}, spent ${formatRupees(Number(m.spent_paise))}`}>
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
        <SectionCard title="Where the money went">
          {s.categories.length === 0 ? (
            <EmptyRow>No approved expenses yet.</EmptyRow>
          ) : (
            <ul className="space-y-4 p-5">
              {s.categories.map((cat) => {
                const pct = totalSpent ? Math.round((Number(cat.spent_paise) / totalSpent) * 100) : 0;
                return (
                  <li key={cat.category}>
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span>{expenseLabel(cat.category)}</span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">{formatRupees(Number(cat.spent_paise))} · {pct}%</span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${expenseLabel(cat.category)}: ${pct}% of spending`}>
                      <div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </SectionCard>

        <SectionCard title="Recent approved expenses">
          {expenses.length === 0 ? (
            <EmptyRow>Nothing recorded yet.</EmptyRow>
          ) : (
            <ul className="divide-y">
              {expenses.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{e.description}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {expenseLabel(e.category)} · {dateLabel(e.spent_on)}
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
        Every expense is approved by a second committee member before it appears here. Residents&apos; payments go straight to the society&apos;s account; Aangan never holds the money.
        {c.avg_rating ? ` Residents rate fixed complaints ${c.avg_rating} out of 5.` : ""}
      </p>
    </div>
  );
}
