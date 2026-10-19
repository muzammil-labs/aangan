import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { formatRupees, upiPayLink } from "@aangan/core";
import { buttonVariants, cn } from "@aangan/ui";
import { CopyButton } from "@/components/app/copy-button";
import { INVOICE_STATUS, UTR_STATUS, dateLabel, monthLabel } from "@/lib/money";
import { requireSociety } from "@/lib/society";
import { UtrForm } from "./utr-form";

export const metadata: Metadata = { title: "Invoice" };

type Invoice = {
  id: string; number: string; kind: string; period: string | null; due_date: string; issued_at: string;
  total_paise: number; paid_paise: number; status: string; society_id: string;
  unit: { number: string; block: { name: string } | null } | null;
  lines: { id: string; description: string; amount_paise: number }[];
};

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireSociety();
  const { data } = await supabase
    .from("invoices")
    .select("id, number, kind, period, due_date, issued_at, total_paise, paid_paise, status, society_id, unit:units(number, block:blocks(name)), lines:invoice_lines(id, description, amount_paise)")
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();
  const inv = data as unknown as Invoice;
  const due = inv.total_paise - inv.paid_paise;
  const flat = `${inv.unit?.block?.name}-${inv.unit?.number}`;

  const [{ data: society }, { data: submissions }] = await Promise.all([
    supabase.from("societies").select("name, upi_id, upi_payee_name").eq("id", inv.society_id).single(),
    supabase.from("utr_submissions").select("id, utr, amount_paise, paid_on, status, review_note").eq("invoice_id", id).order("created_at", { ascending: false }),
  ]);

  const canPay = due > 0 && society?.upi_id;
  const link = canPay ? upiPayLink({ vpa: society.upi_id!, payeeName: society.upi_payee_name || society.name, amountPaise: due, note: `${inv.number} ${flat}` }) : null;
  const qr = link ? await QRCode.toString(link, { type: "svg", margin: 1, width: 224 }) : null;
  const pendingSubmission = (submissions ?? []).some((s) => s.status === "submitted");

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <Link href="/dues" className="text-sm text-primary underline">← Dues</Link>
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">{monthLabel(inv.period)}</h1>
          <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", INVOICE_STATUS[inv.status]?.style)}>{INVOICE_STATUS[inv.status]?.label}</span>
        </div>
        <p className="text-sm text-muted-foreground">{inv.number} · Flat {flat} · due {dateLabel(inv.due_date)}</p>
      </div>

      <section className="rounded-xl border bg-card">
        <ul className="divide-y text-sm">
          {inv.lines.map((l) => (
            <li key={l.id} className="flex justify-between gap-4 px-5 py-3"><span>{l.description}</span><span className="tabular-nums">{formatRupees(l.amount_paise)}</span></li>
          ))}
          <li className="flex justify-between gap-4 px-5 py-3 font-semibold"><span>Total</span><span className="tabular-nums">{formatRupees(inv.total_paise)}</span></li>
          {inv.paid_paise > 0 && <li className="flex justify-between gap-4 px-5 py-3 text-brand"><span>Paid</span><span className="tabular-nums">−{formatRupees(inv.paid_paise)}</span></li>}
          {due > 0 && <li className="flex justify-between gap-4 px-5 py-3 text-base font-semibold"><span>To pay</span><span className="tabular-nums">{formatRupees(due)}</span></li>}
        </ul>
      </section>

      {due > 0 && !society?.upi_id && (
        <p className="rounded-xl border bg-marigold-soft p-4 text-sm text-marigold-strong">Your committee hasn&apos;t added the society&apos;s UPI ID yet. Pay the way you usually do, and ask the treasurer to record it.</p>
      )}

      {link && qr && (
        <section className="space-y-4 rounded-xl border bg-card p-5">
          <h2 className="text-base font-semibold">Pay {formatRupees(due)} to {society!.upi_payee_name || society!.name}</h2>
          <p className="text-sm text-muted-foreground">The money goes straight to your society&apos;s bank account. No extra fee.</p>
          <a href={link} className={cn(buttonVariants(), "h-12 w-full text-base md:hidden")}>Pay with UPI app</a>
          <div className="flex flex-col items-center gap-2">
            <div className="w-56 rounded-lg bg-white p-2" dangerouslySetInnerHTML={{ __html: qr }} role="img" aria-label={`UPI QR code to pay ${formatRupees(due)}`} />
            <p className="text-xs text-muted-foreground">Scan with any UPI app (GPay, PhonePe, Paytm, BHIM)</p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted px-3 py-2">
            <span className="font-mono text-sm">{society!.upi_id}</span>
            <CopyButton text={society!.upi_id!} label="Copy UPI ID" />
          </div>
          <p className="text-xs text-muted-foreground">Add “{inv.number}” as the note if your app asks for one.</p>
        </section>
      )}

      {due > 0 && (
        <section className="space-y-3 rounded-xl border bg-card p-5">
          <h2 className="text-base font-semibold">After paying</h2>
          {pendingSubmission ? (
            <p className="text-sm text-muted-foreground">Your payment is waiting for the treasurer to confirm it.</p>
          ) : (
            <UtrForm invoiceId={inv.id} defaultAmount={(due / 100).toFixed(2)} />
          )}
        </section>
      )}

      {(submissions ?? []).length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-medium text-muted-foreground">Payments submitted</h2>
          <ul className="divide-y rounded-xl border bg-card text-sm">
            {(submissions ?? []).map((s) => (
              <li key={s.id as string} className="flex items-center justify-between gap-3 p-4">
                <span>
                  <span className="font-mono">{s.utr as string}</span>
                  <span className="block text-xs text-muted-foreground">{formatRupees(Number(s.amount_paise))} · {dateLabel(s.paid_on as string)}</span>
                </span>
                <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", UTR_STATUS[s.status as string]?.style)}>{UTR_STATUS[s.status as string]?.label}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
