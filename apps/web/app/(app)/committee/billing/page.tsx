import type { Metadata } from "next";
import { SubmitButton } from "@/components/app/submit-button";
import { formatRupees, flatLabel } from "@aangan/core";
import { cn } from "@aangan/ui";
import { CommitteeTabs } from "@/components/app/committee-tabs";
import { PageHeader } from "@/components/app/page-header";
import { requireCommittee } from "@/lib/committee";
import { billStatus, todayIst } from "@/lib/dues";
import { getT } from "@/lib/i18n-server";
import { monthLabel } from "@/lib/money";
import { toggleRule } from "./actions";
import { ChargeForm, RuleForm, RunForm, UpiForm } from "./forms";

export const metadata: Metadata = { title: "Billing" };

export default async function BillingPage() {
  const { supabase, society, can } = await requireCommittee();
  const billing = can("billing.manage");
  const t = await getT();
  const today = todayIst();

  const [{ data: soc }, { data: rules }, { data: invoices }, { data: units }] = await Promise.all([
    supabase.from("societies").select("upi_id, upi_payee_name").eq("id", society.id).single(),
    supabase.from("billing_rules").select("id, name, method, amount_paise, due_day, active").eq("society_id", society.id).order("created_at"),
    billing || can("payments.confirm")
      ? supabase.from("invoices").select("id, number, period, kind, due_date, total_paise, paid_paise, status, unit:units(number, block:blocks(name))").eq("society_id", society.id).order("issued_at", { ascending: false }).limit(30)
      : Promise.resolve({ data: [] }),
    supabase.from("units").select("id, number, block:blocks(name)").eq("society_id", society.id).order("number"),
  ]);
  const unitOptions = ((units ?? []) as unknown as { id: string; number: string; block: { name: string } | null }[])
    .map((u) => ({ id: u.id, label: flatLabel(u) }))
    .sort((a, b) => a.label.localeCompare(b.label, "en", { numeric: true }));

  return (
    <div className="space-y-6">
      <PageHeader title="Billing" description={<>Residents pay straight to the society&apos;s account by UPI. Aangan never holds the money.</>} />
      <CommitteeTabs />

      <section className="space-y-3 rounded-xl border bg-card p-5">
        <h2 className="text-base font-semibold">Where residents pay</h2>
        {can("society.manage") ? (
          <UpiForm upi={soc?.upi_id ?? null} payee={soc?.upi_payee_name ?? null} />
        ) : (
          <p className="text-sm">{soc?.upi_id ?? "Not set yet. Ask the president or secretary to add it."}</p>
        )}
        <p className="text-xs text-muted-foreground">Use the UPI ID or QR from the society&apos;s current account, never a personal one.</p>
      </section>

      <section className="space-y-3 rounded-xl border bg-card p-5">
        <h2 className="text-base font-semibold">Monthly charges</h2>
        <ul className="divide-y text-sm">
          {(rules ?? []).length === 0 && <li className="py-2 text-muted-foreground">No charges yet.</li>}
          {(rules ?? []).map((r) => (
            <li key={r.id as string} className={cn("flex items-center justify-between gap-3 py-3", !r.active && "text-muted-foreground line-through")}>
              <span>
                <span className="font-medium">{r.name as string}</span> ·{" "}
                {r.method === "per_sqft" ? `${formatRupees(Number(r.amount_paise))} per sq ft` : `${formatRupees(Number(r.amount_paise))} per flat`} · due on the {r.due_day as number}th
              </span>
              {billing && (
                <form action={toggleRule}>
                  <input type="hidden" name="id" value={r.id as string} />
                  <input type="hidden" name="active" value={r.active ? "0" : "1"} />
                  <SubmitButton variant="outline" size="sm">{r.active ? "Stop" : "Resume"}</SubmitButton>
                </form>
              )}
            </li>
          ))}
        </ul>
        {billing && <RuleForm />}
      </section>

      {billing && (
        <>
          <section className="space-y-3 rounded-xl border bg-card p-5">
            <h2 className="text-base font-semibold">Issue invoices</h2>
            <p className="text-sm text-muted-foreground">Creates one invoice per flat for the month. Safe to run again; flats already billed are skipped. Unused advances are applied automatically.</p>
            <RunForm />
          </section>
          <section className="space-y-3 rounded-xl border bg-card p-5">
            <h2 className="text-base font-semibold">One-off charge</h2>
            <ChargeForm units={unitOptions} />
          </section>
        </>
      )}

      {(invoices ?? []).length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-medium text-muted-foreground">Recent invoices</h2>
          <ul className="divide-y rounded-xl border bg-card text-sm">
            {((invoices ?? []) as unknown as { id: string; number: string; period: string | null; due_date: string; total_paise: number; paid_paise: number; status: string; unit: { number: string; block: { name: string } | null } | null }[]).map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-3 p-4">
                <span>
                  <span className="font-medium">{flatLabel(i.unit)}</span> · {monthLabel(i.period)}
                  <span className="block text-xs text-muted-foreground">{i.number}</span>
                </span>
                <span className="text-end">
                  <span className="block tabular-nums">{formatRupees(i.total_paise)}</span>
                  {(() => {
                    const chip = billStatus(i.status, i.due_date, today);
                    return <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", chip.style)}>{t(`dues.status.${chip.key}`)}</span>;
                  })()}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
