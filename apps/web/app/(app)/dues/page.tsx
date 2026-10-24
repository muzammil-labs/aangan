import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, IndianRupee } from "lucide-react";
import { formatRupees, statementView, type DuesStatement } from "@aangan/core";
import { Alert, buttonVariants, cn } from "@aangan/ui";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { StatementRow, StatusChip } from "@/components/app/statement-row";
import { billName, billStatus, dateFormats, getMyDues, lateText, statementFlat } from "@/lib/dues";
import type { Locale, Translate } from "@/lib/i18n";
import { getLocale, getT } from "@/lib/i18n-server";
import { requireSociety } from "@/lib/society";

export const metadata: Metadata = { title: "Dues" };

export default async function DuesPage() {
  const [{ supabase, society }, t, locale] = await Promise.all([requireSociety(), getT(), getLocale()]);
  if (!society) return <EmptyState icon={IndianRupee} title={t("dues.joinFirstTitle")} body={t("dues.joinFirstBody")} />;

  const statements = await getMyDues(supabase, society.id);
  if (statements.length === 0) return <EmptyState icon={IndianRupee} title={t("dues.noFlatTitle")} body={t("dues.noFlatBody")} />;

  const fmt = dateFormats(locale);
  const many = statements.length > 1;
  const payments = statements
    .flatMap((s) => s.payments.map((p) => ({ ...p, flat: statementFlat(s) })))
    .sort((a, b) => b.received_on.localeCompare(a.received_on));
  const paid = statements
    .flatMap((s) => s.paid_invoices.map((i) => ({ ...i, flat: statementFlat(s) })))
    .sort((a, b) => b.due_date.localeCompare(a.due_date));
  // Corrections the committee made to this flat's balance (approved by a second member), with the reason they gave.
  const corrections = statements
    .flatMap((s) => (s.corrections ?? []).map((c) => ({ ...c, flat: statementFlat(s) })))
    .sort((a, b) => b.decided_on.localeCompare(a.decided_on));

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title={t("dues.title")} description={t("dues.subtitle", { society: society.name })} />
      {statements.map((s) => <Statement key={s.unit_id} s={s} t={t} locale={locale} />)}

      <section aria-labelledby="receipts-h">
        <h2 id="receipts-h" className="mb-2 text-sm font-medium text-muted-foreground">{t("dues.receipts")}</h2>
        {payments.length === 0 ? (
          <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">{t("dues.noReceipts")}</p>
        ) : (
          <ul className="divide-y rounded-xl border bg-card">
            {payments.map((p) => (
              <StatementRow key={p.id} href={`/dues/receipts/${p.id}`} label={p.receipt_number}
                detail={[fmt.date(p.received_on), t(`receipt.methods.${p.method as "upi"}`), many ? t("shell.flat", { flat: p.flat }) : null].filter(Boolean).join(" · ")}
                amountPaise={p.amount_paise} />
            ))}
          </ul>
        )}
      </section>

      {corrections.length > 0 && (
        <section aria-labelledby="corrections-h">
          <h2 id="corrections-h" className="mb-2 text-sm font-medium text-muted-foreground">{t("dues.corrections")}</h2>
          <ul className="divide-y rounded-xl border bg-card">
            {corrections.map((c) => (
              <StatementRow key={c.id} label={c.direction === "charge" ? t("dues.correctionUp") : t("dues.correctionDown")}
                detail={[t("dues.correctionDetail", { reason: c.reason, date: fmt.date(c.decided_on) }), many ? t("shell.flat", { flat: c.flat }) : null].filter(Boolean).join(" · ")}
                amountPaise={c.direction === "charge" ? c.amount_paise : -c.amount_paise} />
            ))}
          </ul>
        </section>
      )}

      {paid.length > 0 && (
        <section aria-labelledby="paid-h">
          <h2 id="paid-h" className="mb-2 text-sm font-medium text-muted-foreground">{t("dues.paidBills")}</h2>
          <ul className="divide-y rounded-xl border bg-card">
            {paid.map((i) => (
              <StatementRow key={i.id} href={`/dues/${i.id}`} label={billName(t, locale, { kind: i.kind as "maintenance", period: i.period, label: null })}
                detail={[i.number, many ? t("shell.flat", { flat: i.flat }) : null].filter(Boolean).join(" · ")}
                badge={<StatusChip className="bg-brand-soft text-brand-strong">{t("dues.status.paid")}</StatusChip>}
                amountPaise={i.total_paise} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** One flat's statement: the lines, the one "To pay" amount they add up to, and how to pay it. */
function Statement({ s, t, locale }: { s: DuesStatement; t: Translate; locale: Locale }) {
  const fmt = dateFormats(locale);
  const v = statementView(s);
  if (!v.adds_up) console.error(`dues statement for unit ${s.unit_id} doesn't add up: lines ${v.total_paise}, balance ${s.balance_paise}`);
  const toPay = v.total_paise;
  const oldest = s.open_invoices[0];
  const onlyOldest = toPay > 0 && oldest && v.lines.length > 1 && oldest.open_paise < toPay;
  const waiting = s.pending.reduce((a, p) => a + p.amount_paise, 0);
  const lastSent = s.pending.at(-1);

  return (
    <section aria-labelledby={`st-${s.unit_id}`} data-statement data-to-pay={toPay} className="overflow-hidden rounded-xl border bg-card">
      <h2 id={`st-${s.unit_id}`} className="px-5 pt-5 text-sm font-medium text-muted-foreground">{t("dues.statementFor", { flat: statementFlat(s) })}</h2>

      {v.lines.length > 0 && (
        <ul data-lines className="mt-2 divide-y border-b">
          {v.lines.map((l) => {
            if (l.kind === "arrears") {
              return <StatementRow key="arrears" label={t("dues.arrears")} detail={l.as_of ? t("dues.arrearsAsOf", { date: fmt.date(l.as_of) }) : undefined} amountPaise={l.amount_paise} />;
            }
            if (l.kind === "advance") {
              return <StatementRow key="advance" label={t("dues.advance")} detail={t("dues.advanceNote")} amountPaise={l.amount_paise} />;
            }
            const inv = l.invoice;
            const chip = billStatus(inv.paid_paise > 0 ? "partially_paid" : "issued", inv.due_date, s.today);
            const detail = [t("dues.billMeta", { number: inv.number, date: fmt.date(inv.due_date) })];
            if (inv.paid_paise > 0) detail.push(t("dues.partPaid", { paid: formatRupees(inv.paid_paise), total: formatRupees(inv.total_paise) }));
            if (l.bill.state === "overdue") detail.push(lateText(t, l.bill.days));
            return (
              <StatementRow key={inv.id} href={`/dues/${inv.id}`} label={billName(t, locale, inv)} detail={detail.join(" · ")}
                badge={<StatusChip className={chip.style}>{t(`dues.status.${chip.key}`)}</StatusChip>} amountPaise={l.amount_paise} />
            );
          })}
        </ul>
      )}

      <div className="space-y-4 p-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-sm font-medium">{toPay > 0 ? t("dues.toPay") : t("dues.nothingToPay")}</p>
            {toPay > 0 && v.overdue && (
              <p className="mt-0.5 flex items-center gap-1 text-sm font-medium text-destructive">
                <AlertTriangle className="size-4" aria-hidden="true" />
                {t("dues.overdueSince", { date: fmt.short(v.overdue.since) })} · {lateText(t, v.overdue.days)}
              </p>
            )}
            {toPay > 0 && !v.overdue && v.next_due && (
              <p className="mt-0.5 text-sm text-muted-foreground">{v.next_due === s.today ? t("dues.dueToday") : t("dues.dueOn", { date: fmt.date(v.next_due) })}</p>
            )}
            {toPay <= 0 && <p className="mt-0.5 text-sm text-muted-foreground">{toPay < 0 ? `${t("dues.creditHeld", { amount: formatRupees(-toPay) })} · ${t("dues.advanceNote")}` : t("dues.allPaid")}</p>}
          </div>
          <p className={cn("text-3xl font-semibold tabular-nums", toPay > 0 ? "text-foreground" : "text-brand")}>{formatRupees(Math.max(toPay, 0))}</p>
        </div>

        {!v.adds_up && <Alert variant="error">{t("dues.mismatch")}</Alert>}
        {waiting > 0 && lastSent && (
          <p className="rounded-lg bg-marigold-soft px-3 py-2 text-sm text-marigold-strong">{t("dues.waiting", { amount: formatRupees(waiting), date: fmt.short(lastSent.paid_on) })}</p>
        )}

        {toPay > 0 && (
          <div className="flex flex-col gap-2 sm:flex-row">
            <Link href={`/dues/pay/${s.unit_id}`} className={cn(buttonVariants({ size: "lg" }), "h-auto min-h-11 whitespace-normal py-2 text-center")}>{t("dues.payAll", { amount: formatRupees(toPay) })}</Link>
            {onlyOldest && (
              <Link href={`/dues/${oldest.id}`} className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-auto min-h-11 whitespace-normal py-2 text-center")}>
                {t("dues.payOnly", { bill: billName(t, locale, oldest), amount: formatRupees(oldest.open_paise) })}
              </Link>
            )}
          </div>
        )}

        {s.rules.length > 0 && (
          <details className="group text-sm">
            <summary className="cursor-pointer rounded text-primary underline-offset-4 hover:underline focus-visible:outline-2">{t("dues.howWorkedOut")}</summary>
            <ul className="mt-2 space-y-1 text-muted-foreground">
              {s.rules.map((r) => (
                <li key={r.name}>
                  {r.method === "flat"
                    ? t("dues.ruleFlat", { name: r.name, amount: formatRupees(r.amount_paise) })
                    : s.area_sqft
                      ? t("dues.rulePerSqft", { name: r.name, rate: formatRupees(r.amount_paise), area: s.area_sqft.toLocaleString("en-IN"), amount: formatRupees(r.amount_paise * s.area_sqft) })
                      : t("dues.rulePerSqftNoArea", { name: r.name, rate: formatRupees(r.amount_paise) })}
                </li>
              ))}
              <li>{t("dues.ruleDueDay", { day: Math.min(...s.rules.map((r) => r.due_day)) })}</li>
            </ul>
          </details>
        )}
      </div>
    </section>
  );
}
