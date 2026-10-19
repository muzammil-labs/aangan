import type { Metadata } from "next";
import { formatRupees } from "@aangan/core";
import { CommitteeTabs } from "@/components/app/committee-tabs";
import { requireCommittee } from "@/lib/committee";
import { dateLabel } from "@/lib/money";
import { absoluteUrl } from "@aangan/config";

export const metadata: Metadata = { title: "Dues overview" };

type Defaulter = { unit_id: string; flat: string; balance_paise: number; oldest_due: string | null; days_overdue: number; open_invoices: number };
type Summary = { billed_paise: number; collected_paise: number; outstanding_paise: number; advance_paise: number; collection_rate: number | null };

export default async function DuesOverviewPage() {
  const { supabase, society, can } = await requireCommittee();
  const month = new Date().toISOString().slice(0, 7);
  const [{ data: summary }, defaulters] = await Promise.all([
    supabase.rpc("collection_summary", { p_society: society.id, p_period: `${month}-01` }).maybeSingle<Summary>(),
    can("billing.manage") || can("payments.confirm")
      ? supabase.rpc("defaulters", { p_society: society.id }).then((r) => (r.data ?? []) as Defaulter[])
      : Promise.resolve([] as Defaulter[]),
  ]);
  const s = summary ?? { billed_paise: 0, collected_paise: 0, outstanding_paise: 0, advance_paise: 0, collection_rate: null };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Dues overview</h1>
        <p className="text-sm text-muted-foreground">{new Date().toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</p>
      </div>
      <CommitteeTabs />

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Billed this month", formatRupees(Number(s.billed_paise))],
          ["Collected", formatRupees(Number(s.collected_paise))],
          ["Collection rate", s.collection_rate === null ? "—" : `${s.collection_rate}%`],
          ["Total outstanding", formatRupees(Number(s.outstanding_paise))],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl bg-card p-4">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
          </div>
        ))}
      </section>

      <section>
        <h2 className="mb-2 text-sm font-medium text-muted-foreground">Flats with dues ({defaulters.length})</h2>
        {defaulters.length === 0 ? (
          <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">Every flat is paid up.</p>
        ) : (
          <ul className="divide-y rounded-xl border bg-card text-sm">
            {defaulters.map((d) => {
              const reminder = `Gentle reminder from ${society.name}: flat ${d.flat} has ${formatRupees(Number(d.balance_paise))} due. You can pay by UPI in Aangan: ${absoluteUrl("/dues")}`;
              return (
                <li key={d.unit_id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <span>
                    <span className="font-medium">{d.flat}</span> · {formatRupees(Number(d.balance_paise))}
                    <span className="block text-xs text-muted-foreground">
                      {d.open_invoices} unpaid invoice{d.open_invoices === 1 ? "" : "s"}
                      {d.oldest_due ? ` · oldest due ${dateLabel(d.oldest_due)}${d.days_overdue ? ` (${d.days_overdue} days)` : ""}` : ""}
                    </span>
                  </span>
                  <a href={`https://wa.me/?text=${encodeURIComponent(reminder)}`} target="_blank" rel="noreferrer" className="text-sm font-medium text-primary underline">
                    Send reminder
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
