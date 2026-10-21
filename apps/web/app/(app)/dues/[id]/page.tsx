import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { formatRupees, flatLabel } from "@aangan/core";
import { cn } from "@aangan/ui";
import { StatementRow, StatusChip } from "@/components/app/statement-row";
import { UpiPay } from "@/components/app/upi-pay";
import { aiPhotoEnabled } from "@/lib/complaints";
import { billName, billStatus, dateFormats, todayIst } from "@/lib/dues";
import { getLocale, getT } from "@/lib/i18n-server";
import { requireSociety } from "@/lib/society";
import { UtrForm } from "../utr-form";

export const metadata: Metadata = { title: "Bill" };

type Invoice = {
  id: string; number: string; kind: "maintenance" | "one_off"; period: string | null; due_date: string; issued_at: string;
  total_paise: number; paid_paise: number; status: string; society_id: string;
  unit: { number: string; block: { name: string } | null } | null;
  lines: { id: string; description: string; amount_paise: number }[];
};

const UTR_STYLE: Record<string, string> = {
  submitted: "bg-marigold-soft text-marigold-strong",
  confirmed: "bg-brand-soft text-brand-strong",
  rejected: "bg-destructive/10 text-destructive",
};

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [{ supabase }, t, locale] = await Promise.all([requireSociety(), getT(), getLocale()]);
  const { data } = await supabase
    .from("invoices")
    .select("id, number, kind, period, due_date, issued_at, total_paise, paid_paise, status, society_id, unit:units(number, block:blocks(name)), lines:invoice_lines(id, description, amount_paise)")
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();
  const inv = data as unknown as Invoice;
  const due = inv.total_paise - inv.paid_paise;
  const flat = flatLabel(inv.unit);
  const today = todayIst();
  const fmt = dateFormats(locale);
  const chip = billStatus(inv.status, inv.due_date, today);
  const name = billName(t, locale, { kind: inv.kind, period: inv.period, label: inv.lines.map((l) => l.description).join(" + ") });

  const [{ data: society }, { data: submissions }] = await Promise.all([
    supabase.from("societies").select("name, upi_id, upi_payee_name").eq("id", inv.society_id).single(),
    supabase.from("utr_submissions").select("id, utr, amount_paise, paid_on, status").eq("invoice_id", id).order("created_at", { ascending: false }),
  ]);
  const pendingSubmission = (submissions ?? []).some((s) => s.status === "submitted");

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <Link href="/dues" className="inline-flex min-h-11 items-center gap-1 text-sm text-primary underline-offset-4 hover:underline">
        <ArrowLeft className="size-4" aria-hidden="true" />{t("dues.back")}
      </Link>
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">{name}</h1>
          <StatusChip className={cn("px-2.5 py-1", chip.style)}>{t(`dues.status.${chip.key}`)}</StatusChip>
        </div>
        <p className="text-sm text-muted-foreground">{inv.number} · {t("shell.flat", { flat })} · {t("dues.dueOn", { date: fmt.date(inv.due_date) })}</p>
      </div>

      <section aria-label={t("pay.lines")} className="rounded-xl border bg-card">
        <ul className="divide-y text-sm">
          {inv.lines.map((l) => <StatementRow key={l.id} label={l.description} amountPaise={l.amount_paise} />)}
          <StatementRow label={t("pay.total")} amountPaise={inv.total_paise} strong />
          {inv.paid_paise > 0 && <StatementRow label={t("pay.paid")} amountPaise={-inv.paid_paise} />}
          {due > 0 && <StatementRow label={t("dues.toPay")} amountPaise={due} strong />}
        </ul>
      </section>

      {due > 0 && !society?.upi_id && (
        <p className="rounded-xl border bg-marigold-soft p-4 text-sm text-marigold-strong">{t("pay.noUpi")}</p>
      )}
      {due > 0 && society?.upi_id && (
        <UpiPay t={t} vpa={society.upi_id} payee={society.upi_payee_name || society.name} amountPaise={due} note={`${inv.number} ${flat}`} />
      )}

      {due > 0 && (
        <section className="space-y-3 rounded-xl border bg-card p-5">
          <h2 className="text-base font-semibold">{t("pay.after")}</h2>
          {pendingSubmission ? (
            <p className="text-sm text-muted-foreground">{t("pay.waiting")}</p>
          ) : (
            <UtrForm invoiceId={inv.id} defaultAmount={(due / 100).toFixed(2)} today={today} aiEnabled={aiPhotoEnabled()} />
          )}
        </section>
      )}

      {(submissions ?? []).length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-medium text-muted-foreground">{t("pay.submitted")}</h2>
          <ul className="divide-y rounded-xl border bg-card text-sm">
            {(submissions ?? []).map((s) => (
              <li key={s.id as string} className="flex items-center justify-between gap-3 p-4">
                <span>
                  <span className="font-mono">{s.utr as string}</span>
                  <span className="block text-xs text-muted-foreground">{formatRupees(Number(s.amount_paise))} · {fmt.date(s.paid_on as string)}</span>
                </span>
                <StatusChip className={UTR_STYLE[s.status as string] ?? ""}>{t(`utr.status.${s.status as "submitted"}`)}</StatusChip>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
