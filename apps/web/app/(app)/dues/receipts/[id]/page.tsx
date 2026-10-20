import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { formatRupees, flatLabel } from "@aangan/core";
import { LogoMark } from "@/components/app/logo";
import { PrintButton } from "@/components/app/print-button";
import { billName, dateFormats } from "@/lib/dues";
import { getLocale, getT } from "@/lib/i18n-server";
import { loadReceipt } from "@/lib/receipts";
import { requireSociety } from "@/lib/society";
import { ShareReceipt } from "./share-receipt";

export const metadata: Metadata = { title: "Receipt" };

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [{ supabase }, t, locale] = await Promise.all([requireSociety(), getT(), getLocale()]);
  const r = await loadReceipt(supabase, id);
  if (!r) notFound();
  const fmt = dateFormats(locale);
  const flat = flatLabel(r.unit);
  const row = "flex justify-between gap-4 py-2";

  return (
    <div className="mx-auto max-w-lg space-y-6 rounded-2xl border bg-white p-6 text-stone-900 sm:p-8 print:border-0 print:p-0">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-(--palette-teal-700)"><LogoMark tone="print" className="size-5" />{t("receipt.title")}</p>
          <h1 className="mt-1 text-xl font-semibold">{r.society?.name}</h1>
          {r.society?.address && <p className="text-xs text-stone-500">{r.society.address}</p>}
        </div>
        <div className="text-end text-sm">
          <p className="font-mono font-semibold">{r.receipt_number}</p>
          <p className="text-stone-500">{fmt.date(r.received_on)}</p>
        </div>
      </div>
      <p className="text-sm">
        {t("receipt.receivedFrom", { flat, method: t(`receipt.methods.${r.method}`) })}
        {r.utr ? ` (${t("receipt.utr", { utr: r.utr.utr })})` : ""}.
      </p>
      <ul className="divide-y divide-stone-200 border-y border-stone-200 text-sm">
        {r.arrears_paise > 0 && <li className={row}><span>{t("receipt.arrears")}</span><span className="tabular-nums">{formatRupees(r.arrears_paise)}</span></li>}
        {r.allocations.map((a, i) => (
          <li key={i} className={row}>
            <span>{a.invoice ? `${billName(t, locale, { ...a.invoice, label: null })} · ${a.invoice.number}` : ""}</span>
            <span className="tabular-nums">{formatRupees(a.amount_paise)}</span>
          </li>
        ))}
        {r.advance_paise > 0 && <li className={row}><span>{t("receipt.advance")}</span><span className="tabular-nums">{formatRupees(r.advance_paise)}</span></li>}
        <li className={`${row} text-base font-semibold`}><span>{t("receipt.total")}</span><span className="tabular-nums">{formatRupees(r.amount_paise)}</span></li>
      </ul>
      <p className="text-xs text-stone-500">{t("receipt.footer")}</p>
      <div className="flex flex-wrap gap-2 print:hidden">
        <ShareReceipt id={r.id} fileName={`${r.receipt_number}.png`} label={t("receipt.share")} />
        <PrintButton label={t("receipt.print")} />
      </div>
    </div>
  );
}
