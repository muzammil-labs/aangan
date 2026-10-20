import type { Metadata } from "next";
import Link from "next/link";
import { IndianRupee } from "lucide-react";
import { formatRupees, flatLabel } from "@aangan/core";
import { buttonVariants, cn } from "@aangan/ui";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { INVOICE_STATUS, balanceText, dateLabel, monthLabel } from "@/lib/money";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSociety } from "@/lib/society";

export const metadata: Metadata = { title: "Dues" };

type Invoice = { id: string; number: string; kind: string; period: string | null; due_date: string; total_paise: number; paid_paise: number; status: string; unit_id: string };

export default async function DuesPage() {
  const { supabase, user, society } = await requireSociety();
  if (!society) return <EmptyState icon={IndianRupee} title="Join your society first" body="Your maintenance invoices will appear here." />;

  const { data: mine } = await createAdminClient()
    .from("memberships")
    .select("unit:units(id, number, block:blocks(name))")
    .eq("profile_id", user.id).eq("society_id", society.id).eq("status", "active").not("unit_id", "is", null);
  const units = (mine ?? []).map((m) => m.unit as unknown as { id: string; number: string; block: { name: string } | null });
  if (units.length === 0) return <EmptyState icon={IndianRupee} title="No flat linked" body="Dues are shown for the flat you joined with." />;

  const balances = await Promise.all(units.map(async (u) => {
    const { data } = await supabase.rpc("unit_balance", { p_unit: u.id });
    return { unit: u, balance: Number(data ?? 0) };
  }));
  const { data } = await supabase
    .from("invoices")
    .select("id, number, kind, period, due_date, total_paise, paid_paise, status, unit_id")
    .in("unit_id", units.map((u) => u.id))
    .order("issued_at", { ascending: false })
    .limit(36);
  const invoices = (data ?? []) as Invoice[];
  const firstUnpaid = [...invoices].reverse().find((i) => i.status === "issued" || i.status === "partially_paid");

  return (
    <div className="space-y-6">
      <PageHeader title="Dues & receipts" description={`${society.name} · pay by UPI straight to your society`} />
      {balances.map(({ unit, balance }) => (
        <section key={unit.id} className="rounded-xl border bg-card p-5">
          <p className="text-sm text-muted-foreground">Flat {flatLabel(unit)}</p>
          <p className={cn("mt-1 text-3xl font-semibold tabular-nums", balance > 0 ? "text-foreground" : "text-brand")}>{balanceText(balance)}</p>
          {balance > 0 && firstUnpaid && (
            <Link href={`/dues/${firstUnpaid.id}`} className={cn(buttonVariants(), "mt-4 h-11 text-sm")}>
              Pay {formatRupees(firstUnpaid.total_paise - firstUnpaid.paid_paise)} with UPI
            </Link>
          )}
        </section>
      ))}

      <section>
        <h2 className="mb-2 text-sm font-medium text-muted-foreground">Invoices</h2>
        {invoices.length === 0 ? (
          <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">No invoices yet.</p>
        ) : (
          <ul className="divide-y rounded-xl border bg-card">
            {invoices.map((i) => (
              <li key={i.id}>
                <Link href={`/dues/${i.id}`} className="flex items-center justify-between gap-3 p-4 hover:bg-accent transition-colors">
                  <div>
                    <p className="font-medium">{monthLabel(i.period)}</p>
                    <p className="text-xs text-muted-foreground">{i.number} · due {dateLabel(i.due_date)}</p>
                  </div>
                  <div className="text-end">
                    <p className="font-medium tabular-nums">{formatRupees(i.total_paise)}</p>
                    <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", INVOICE_STATUS[i.status]?.style)}>{INVOICE_STATUS[i.status]?.label}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
