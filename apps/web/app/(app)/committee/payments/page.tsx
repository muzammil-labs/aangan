import type { Metadata } from "next";
import Link from "next/link";
import { formatRupees, flatLabel } from "@aangan/core";
import { Alert, Input } from "@aangan/ui";
import { CommitteeTabs } from "@/components/app/committee-tabs";
import { EmptyRow, SectionCard } from "@/components/app/dashboard";
import { PageHeader } from "@/components/app/page-header";
import { SubmitButton } from "@/components/app/submit-button";
import { requireCommittee } from "@/lib/committee";
import { dateLabel } from "@/lib/money";
import { confirmPayment, decideAdjustment, decideOfflinePayment, rejectPayment } from "./actions";
import { AdjustmentForm } from "./adjustment-form";
import { OfflineForm } from "./offline-form";
import { StatementForm } from "./statement-form";

export const metadata: Metadata = { title: "Payments" };

type Unit = { number: string; block: { name: string } | null } | null;
type Sub = {
  id: string; utr: string; amount_paise: number; paid_on: string; created_at: string;
  unit: Unit;
  invoice: { number: string } | null;
  person: { full_name: string } | null;
};
type Offline = {
  id: string; method: string; amount_paise: number; received_on: string; reference: string | null; note: string | null; recorded_by: string;
  unit: Unit; recorder: { full_name: string } | null;
};
type Adjustment = {
  id: string; direction: "charge" | "credit"; amount_paise: number; reason: string; recorded_by: string; recorded_at: string;
  unit: Unit; recorder: { full_name: string } | null;
};
type Recent = { id: string; receipt_number: string; amount_paise: number; received_on: string; method: string; unit: Unit };

/** What the treasurer is told when an approval or confirmation didn't go through (the `err` codes come from ./actions.ts). */
const ERRORS: Record<string, string> = {
  decided: "Someone else already decided that, so nothing changed. The list below is up to date; check the result before doing anything again.",
  own: "You can't decide something you recorded yourself. Another committee member has to.",
  denied: "You don't have permission for that any more. Ask the president to check your role.",
  amount: "That isn't a valid amount in rupees, so nothing was confirmed. Leave the box empty to confirm the amount the resident submitted.",
  failed: "That didn't go through. Try again; if it keeps happening, tell Aangan support.",
};

const METHOD = { cash: "Cash", cheque: "Cheque", bank_transfer: "Bank transfer", upi: "UPI" } as Record<string, string>;

const PAGE = 20;
const MOST = 1000;

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ confirmed?: string; of?: string; err?: string; n?: string }> }) {
  const { confirmed, of, err, n } = await searchParams;
  // "Recently confirmed" shows 20 to start; "Show more" adds 20 each time (one extra row is read to know whether more exist).
  const asked = Number.parseInt(n ?? "", 10);
  const shown = Number.isFinite(asked) ? Math.min(Math.max(asked, PAGE), MOST) : PAGE;
  const { supabase, user, society, can } = await requireCommittee();
  const confirmer = can("payments.confirm");
  const canRecord = confirmer || can("billing.manage");
  const canDecideOffline = confirmer || can("payments.approve") || can("billing.manage");
  const canAdjust = can("billing.manage");
  const canDecideAdjustment = canAdjust || can("payments.approve");

  const [{ data: queue }, { data: offline }, { data: recent }, { data: unitRows }, { data: adjustments }] = await Promise.all([
    supabase.from("utr_submissions")
      .select("id, utr, amount_paise, paid_on, created_at, unit:units(number, block:blocks(name)), invoice:invoices(number), person:profiles!utr_submissions_submitted_by_fkey(full_name)")
      .eq("society_id", society.id).eq("status", "submitted").order("created_at"),
    canDecideOffline
      ? supabase.from("offline_payments")
          .select("id, method, amount_paise, received_on, reference, note, recorded_by, unit:units(number, block:blocks(name)), recorder:profiles!offline_payments_recorded_by_fkey(full_name)")
          .eq("society_id", society.id).eq("status", "pending").order("recorded_at")
      : Promise.resolve({ data: [] }),
    supabase.from("payments")
      .select("id, receipt_number, amount_paise, received_on, method, unit:units(number, block:blocks(name))")
      .eq("society_id", society.id).order("confirmed_at", { ascending: false }).limit(shown + 1),
    canRecord ? supabase.from("units").select("id, number, block:blocks(name)").eq("society_id", society.id) : Promise.resolve({ data: [] }),
    canDecideAdjustment
      ? supabase.from("money_adjustments")
          .select("id, direction, amount_paise, reason, recorded_by, recorded_at, unit:units(number, block:blocks(name)), recorder:profiles!money_adjustments_recorded_by_fkey(full_name)")
          .eq("society_id", society.id).eq("status", "pending").order("recorded_at")
      : Promise.resolve({ data: [] }),
  ]);

  const units = ((unitRows ?? []) as unknown as { id: string; number: string; block: { name: string } | null }[])
    .map((u) => ({ id: u.id, label: flatLabel(u) }))
    .sort((a, b) => a.label.localeCompare(b.label, "en", { numeric: true }));
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const subs = (queue ?? []) as unknown as Sub[];
  const offlineQueue = (offline ?? []) as unknown as Offline[];
  const hasMore = (recent ?? []).length > shown;
  const payments = ((recent ?? []) as unknown as Recent[]).slice(0, shown);
  const adjustmentQueue = (adjustments ?? []) as unknown as Adjustment[];

  return (
    <div className="space-y-8">
      <PageHeader title="Payments" description="Check each UPI payment against the bank statement, record cash and cheques, and confirm." />
      <CommitteeTabs />

      {err && (
        <Alert variant="error">
          {ERRORS[err] ?? ERRORS.failed}
        </Alert>
      )}
      {confirmed !== undefined && (
        <Alert variant={Number(confirmed) > 0 ? "success" : "warning"}>
          {Number(confirmed)} of {Number(of ?? confirmed)} payments confirmed from your bank statement. Receipts were issued and residents were told.
        </Alert>
      )}
      {confirmer && subs.length > 0 && <StatementForm />}
      {canRecord && <OfflineForm units={units} today={today} />}
      {canAdjust && <AdjustmentForm units={units} />}

      <SectionCard title={`UPI payments waiting to be confirmed (${subs.length})`}>
        {subs.length === 0 ? (
          <EmptyRow>Nothing waiting.</EmptyRow>
        ) : (
          <ul className="divide-y">
            {subs.map((s) => (
              <li key={s.id} className="space-y-3 px-5 py-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-sm font-medium">Flat {flatLabel(s.unit as never)} · <span className="tabular-nums">{formatRupees(s.amount_paise)}</span></p>
                  <p className="text-xs text-muted-foreground">{s.person?.full_name ?? "Resident"} · {s.invoice?.number ?? "Whole statement"}</p>
                </div>
                <p className="text-sm">UTR <span className="font-mono text-base tracking-wider">{s.utr}</span> · paid {dateLabel(s.paid_on)}</p>
                {confirmer && (
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <form action={confirmPayment} className="flex items-end gap-2">
                      <input type="hidden" name="submission" value={s.id} />
                      <div className="space-y-1">
                        <label htmlFor={`amt-${s.id}`} className="text-xs font-medium">Amount received (₹)</label>
                        <Input id={`amt-${s.id}`} name="amount" inputMode="decimal" defaultValue={(s.amount_paise / 100).toFixed(2)} className="w-32" />
                      </div>
                      <SubmitButton>Confirm</SubmitButton>
                    </form>
                    <form action={rejectPayment} className="flex flex-1 items-end gap-2">
                      <input type="hidden" name="submission" value={s.id} />
                      <div className="flex-1 space-y-1">
                        <label htmlFor={`why-${s.id}`} className="text-xs font-medium">Reason if not received</label>
                        <Input id={`why-${s.id}`} name="reason" placeholder="Not in bank statement" />
                      </div>
                      <SubmitButton variant="outline">Not received</SubmitButton>
                    </form>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      {canDecideOffline && (
        <SectionCard title={`Cash and cheque payments waiting for a second confirmation (${offlineQueue.length})`}>
          {offlineQueue.length === 0 ? (
            <EmptyRow>Nothing waiting. Payments you record above appear here until another committee member confirms them.</EmptyRow>
          ) : (
            <ul className="divide-y">
              {offlineQueue.map((o) => (
                <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">
                      Flat {flatLabel(o.unit as never)} · <span className="tabular-nums">{formatRupees(o.amount_paise)}</span> · {METHOD[o.method] ?? o.method}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {dateLabel(o.received_on)}{o.reference ? ` · ${o.reference}` : ""} · recorded by {o.recorder?.full_name ?? "a committee member"}
                      {o.note ? ` · ${o.note}` : ""}
                    </p>
                  </div>
                  {o.recorded_by !== user.id ? (
                    <form action={decideOfflinePayment} className="flex gap-2">
                      <input type="hidden" name="id" value={o.id} />
                      <SubmitButton name="decision" value="reject" variant="outline" size="sm">Reject</SubmitButton>
                      <SubmitButton name="decision" value="confirm" size="sm">Confirm received</SubmitButton>
                    </form>
                  ) : (
                    <span className="text-xs text-muted-foreground">Needs another committee member</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      )}

      {canDecideAdjustment && (
        <SectionCard title={`Balance corrections waiting for approval (${adjustmentQueue.length})`}>
          {adjustmentQueue.length === 0 ? (
            <EmptyRow>Nothing waiting. Corrections you record above appear here until another committee member approves them.</EmptyRow>
          ) : (
            <ul className="divide-y">
              {adjustmentQueue.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">
                      Flat {flatLabel(a.unit as never)} · owes{" "}
                      <span className="tabular-nums">{formatRupees(a.amount_paise)}</span> {a.direction === "credit" ? "less" : "more"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {a.reason} · recorded by {a.recorder?.full_name ?? "a committee member"} on {dateLabel(a.recorded_at.slice(0, 10))}
                    </p>
                  </div>
                  {a.recorded_by !== user.id ? (
                    <form action={decideAdjustment} className="flex gap-2">
                      <input type="hidden" name="id" value={a.id} />
                      <SubmitButton name="decision" value="reject" variant="outline" size="sm">Reject</SubmitButton>
                      <SubmitButton name="decision" value="approve" size="sm">Approve</SubmitButton>
                    </form>
                  ) : (
                    <span className="text-xs text-muted-foreground">Needs another committee member</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      )}

      <SectionCard title="Recently confirmed">
        {payments.length === 0 ? (
          <EmptyRow>No payments yet.</EmptyRow>
        ) : (
          <ul className="divide-y">
            {payments.map((p) => (
              <li key={p.id}>
                <Link href={`/dues/receipts/${p.id}`} className="flex items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-muted/60">
                  <span className="min-w-0 text-sm">
                    <span className="font-medium">Flat {flatLabel(p.unit as never)}</span>
                    <span className="block text-xs text-muted-foreground">{dateLabel(p.received_on)} · {METHOD[p.method] ?? p.method}</span>
                  </span>
                  <span className="shrink-0 text-end text-sm">
                    <span className="block font-semibold tabular-nums">{formatRupees(p.amount_paise)}</span>
                    <span className="block text-xs text-brand">{p.receipt_number}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {hasMore && (
          <Link href={`?n=${Math.min(shown + PAGE, MOST)}`} scroll={false} className="flex min-h-11 items-center border-t px-5 text-sm font-medium text-brand hover:underline">
            Show more payments
          </Link>
        )}
      </SectionCard>
    </div>
  );
}
