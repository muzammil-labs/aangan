import type { Metadata } from "next";
import { AlertTriangle, Download, IndianRupee, PiggyBank, Receipt } from "lucide-react";
import { absoluteUrl } from "@aangan/config";
import { formatRupees } from "@aangan/core";
import { buttonVariants, cn } from "@aangan/ui";
import { CommitteeTabs } from "@/components/app/committee-tabs";
import { EmptyRow, Progress, SectionCard, StatCard } from "@/components/app/dashboard";
import { PageHeader } from "@/components/app/page-header";
import { requireCommittee } from "@/lib/committee";
import { dateLabel } from "@/lib/money";

export const metadata: Metadata = { title: "Collections" };

type Defaulter = { unit_id: string; flat: string; balance_paise: number; oldest_due: string | null; days_overdue: number; open_invoices: number };
type Summary = { billed_paise: number; collected_paise: number; outstanding_paise: number; advance_paise: number; collection_rate: number | null };

export default async function DuesOverviewPage() {
  const { supabase, society, can } = await requireCommittee();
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
        title="Collections"
        description={`${society.name} · ${new Date().toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", month: "long", year: "numeric" })}`}
        actions={
          money && (
            <a href="/committee/dues/export" className={cn(buttonVariants({ variant: "outline" }), "gap-2 bg-card")}>
              <Download className="size-4" aria-hidden="true" /> Export CSV
            </a>
          )
        }
      />
      <CommitteeTabs />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4 [&>*]:min-w-0">
        <StatCard icon={Receipt} label="Billed this month" value={formatRupees(Number(s.billed_paise))} tone="neutral" />
        <StatCard
          icon={IndianRupee}
          label="Collected"
          value={formatRupees(Number(s.collected_paise))}
          detail={s.collection_rate === null ? "Nothing billed yet" : `${rate}% collected`}
          footer={<Progress value={rate} label={`${rate}% of this month's dues collected`} />}
        />
        <StatCard
          icon={AlertTriangle}
          label="Total outstanding"
          value={formatRupees(Number(s.outstanding_paise))}
          detail={money ? `${defaulters.length} flats · ${late} past due date` : undefined}
          tone={late ? "marigold" : "neutral"}
        />
        <StatCard icon={PiggyBank} label="Paid in advance" value={formatRupees(Number(s.advance_paise))} tone="neutral" />
      </div>

      <SectionCard title={`Flats with dues (${defaulters.length})`}>
        {!money ? (
          <EmptyRow>Only the treasurer and president can see flat-wise dues.</EmptyRow>
        ) : defaulters.length === 0 ? (
          <EmptyRow>Every flat is paid up.</EmptyRow>
        ) : (
          <ul className="divide-y">
            {defaulters.map((d) => {
              const reminder = `Gentle reminder from ${society.name}: flat ${d.flat} has ${formatRupees(Number(d.balance_paise))} due. You can pay by UPI in Aangan: ${absoluteUrl("/dues")}`;
              return (
                <li key={d.unit_id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">
                      {d.flat} <span className="ms-1 font-semibold tabular-nums">{formatRupees(Number(d.balance_paise))}</span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {d.open_invoices} unpaid invoice{d.open_invoices === 1 ? "" : "s"}
                      {d.oldest_due ? ` · oldest due ${dateLabel(d.oldest_due)}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    {d.days_overdue > 0 && (
                      <span className="rounded-full bg-marigold-soft px-2.5 py-1 text-xs font-medium text-marigold-strong">{d.days_overdue} days late</span>
                    )}
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(reminder)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-9 items-center rounded-lg border bg-card px-3 text-sm font-medium text-brand transition-colors hover:bg-brand-soft"
                    >
                      Send reminder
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
