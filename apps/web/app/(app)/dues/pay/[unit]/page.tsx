import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { formatRupees, statementView, type DuesStatement } from "@aangan/core";
import { StatementRow } from "@/components/app/statement-row";
import { UpiPay } from "@/components/app/upi-pay";
import { aiPhotoEnabled } from "@/lib/complaints";
import { billName, dateFormats, statementFlat } from "@/lib/dues";
import { getLocale, getT } from "@/lib/i18n-server";
import { requireSociety } from "@/lib/society";
import { UtrForm } from "../../utr-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("home.payDuesTitle") };
}

/** One UPI payment for everything on a flat's statement. The treasurer's confirmation settles arrears, then bills oldest-first. */
export default async function PayStatementPage({ params }: { params: Promise<{ unit: string }> }) {
  const { unit } = await params;
  const [{ supabase, society }, t, locale] = await Promise.all([requireSociety(), getT(), getLocale()]);
  if (!society) notFound();
  const [{ data, error }, { data: soc }] = await Promise.all([
    supabase.rpc("dues_statement", { p_unit: unit }),
    supabase.from("societies").select("name, upi_id, upi_payee_name").eq("id", society.id).single(),
  ]);
  if (error || !data) notFound();
  const s = data as DuesStatement;
  const v = statementView(s);
  const flat = statementFlat(s);
  const fmt = dateFormats(locale);
  const toPay = v.total_paise;
  const pending = s.pending.length > 0;

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <Link href="/dues" className="inline-flex min-h-11 items-center gap-1 text-sm text-primary underline-offset-4 hover:underline">
        <ArrowLeft className="size-4" aria-hidden="true" />{t("dues.back")}
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("pay.statementTitle")}</h1>
        <p className="text-sm text-muted-foreground">{t("pay.statementFor", { flat })}</p>
      </div>

      {toPay <= 0 ? (
        <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">{t("pay.nothing")}</p>
      ) : (
        <>
          <section aria-label={t("pay.lines")} className="rounded-xl border bg-card">
            <ul className="divide-y text-sm">
              {v.lines.map((l) =>
                l.kind === "arrears" ? <StatementRow key="arrears" label={t("dues.arrears")} amountPaise={l.amount_paise} />
                : l.kind === "advance" ? <StatementRow key="advance" label={t("dues.advance")} amountPaise={l.amount_paise} />
                : <StatementRow key={l.invoice.id} label={billName(t, locale, l.invoice)} detail={t("dues.billMeta", { number: l.invoice.number, date: fmt.date(l.invoice.due_date) })} amountPaise={l.amount_paise} />,
              )}
              <StatementRow label={t("dues.toPay")} amountPaise={toPay} strong />
            </ul>
          </section>

          {soc?.upi_id ? (
            <UpiPay t={t} vpa={soc.upi_id} payee={soc.upi_payee_name || soc.name} amountPaise={toPay} note={`${flat} dues`} />
          ) : (
            <p className="rounded-xl border bg-marigold-soft p-4 text-sm text-marigold-strong">{t("pay.noUpi")}</p>
          )}

          <section className="space-y-3 rounded-xl border bg-card p-5">
            <h2 className="text-base font-semibold">{t("pay.after")}</h2>
            {pending ? (
              <p className="text-sm text-muted-foreground">
                {t("dues.waiting", { amount: formatRupees(s.pending.reduce((a, p) => a + p.amount_paise, 0)), date: fmt.short(s.pending.at(-1)!.paid_on) })}
              </p>
            ) : (
              <UtrForm unitId={s.unit_id} defaultAmount={(toPay / 100).toFixed(2)} today={s.today} aiEnabled={aiPhotoEnabled()} />
            )}
          </section>
        </>
      )}
    </div>
  );
}
