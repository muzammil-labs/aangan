import type { Metadata } from "next";
import { SubmitButton } from "@/components/app/submit-button";
import Link from "next/link";
import { formatRupees } from "@aangan/core";
import { Input } from "@aangan/ui";
import { CommitteeTabs } from "@/components/app/committee-tabs";
import { requireCommittee } from "@/lib/committee";
import { dateLabel } from "@/lib/money";
import { confirmPayment, rejectPayment } from "./actions";

export const metadata: Metadata = { title: "Payments" };

type Sub = {
  id: string; utr: string; amount_paise: number; paid_on: string; created_at: string;
  unit: { number: string; block: { name: string } | null } | null;
  invoice: { number: string } | null;
  person: { full_name: string } | null;
};

export default async function PaymentsPage() {
  const { supabase, society, can } = await requireCommittee();
  const confirmer = can("payments.confirm");
  const [{ data: queue }, { data: recent }] = await Promise.all([
    supabase.from("utr_submissions")
      .select("id, utr, amount_paise, paid_on, created_at, unit:units(number, block:blocks(name)), invoice:invoices(number), person:profiles!utr_submissions_submitted_by_fkey(full_name)")
      .eq("society_id", society.id).eq("status", "submitted").order("created_at"),
    supabase.from("payments")
      .select("id, receipt_number, amount_paise, received_on, unit:units(number, block:blocks(name))")
      .eq("society_id", society.id).order("confirmed_at", { ascending: false }).limit(20),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Payments</h1>
        <p className="text-sm text-muted-foreground">Check each UTR against the society&apos;s bank statement or UPI app, then confirm.</p>
      </div>
      <CommitteeTabs />

      <section className="space-y-3">
        <h2 className="text-sm font-medium text-muted-foreground">Waiting to be confirmed ({(queue ?? []).length})</h2>
        {(queue ?? []).length === 0 && <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">Nothing waiting.</p>}
        {((queue ?? []) as unknown as Sub[]).map((s) => (
          <article key={s.id} className="space-y-3 rounded-xl border bg-card p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-medium">Flat {s.unit?.block?.name}-{s.unit?.number} · {formatRupees(s.amount_paise)}</p>
              <p className="text-xs text-muted-foreground">{s.person?.full_name ?? "Resident"} · {s.invoice?.number}</p>
            </div>
            <p className="text-sm">UTR <span className="font-mono text-base tracking-wider">{s.utr}</span> · paid {dateLabel(s.paid_on)}</p>
            {confirmer && (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <form action={confirmPayment} className="flex items-end gap-2">
                  <input type="hidden" name="submission" value={s.id} />
                  <div className="space-y-1">
                    <label htmlFor={`amt-${s.id}`} className="text-xs font-medium">Amount received (₹)</label>
                    <Input id={`amt-${s.id}`} name="amount" inputMode="decimal" defaultValue={(s.amount_paise / 100).toFixed(2)} className="h-10 w-32" />
                  </div>
                  <SubmitButton className="h-10 text-sm">Confirm</SubmitButton>
                </form>
                <form action={rejectPayment} className="flex flex-1 items-end gap-2">
                  <input type="hidden" name="submission" value={s.id} />
                  <div className="flex-1 space-y-1">
                    <label htmlFor={`why-${s.id}`} className="text-xs font-medium">Reason if not received</label>
                    <Input id={`why-${s.id}`} name="reason" placeholder="Not in bank statement" className="h-10" />
                  </div>
                  <SubmitButton variant="outline" className="h-10 text-sm">Not received</SubmitButton>
                </form>
              </div>
            )}
          </article>
        ))}
      </section>

      <section>
        <h2 className="mb-2 text-sm font-medium text-muted-foreground">Recently confirmed</h2>
        <ul className="divide-y rounded-xl border bg-card text-sm">
          {(recent ?? []).length === 0 && <li className="p-4 text-muted-foreground">No payments yet.</li>}
          {((recent ?? []) as unknown as { id: string; receipt_number: string; amount_paise: number; received_on: string; unit: { number: string; block: { name: string } | null } | null }[]).map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 p-4">
              <span>Flat {p.unit?.block?.name}-{p.unit?.number} · {dateLabel(p.received_on)}</span>
              <Link href={`/dues/receipts/${p.id}`} className="tabular-nums text-primary underline">{formatRupees(p.amount_paise)} · {p.receipt_number}</Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
