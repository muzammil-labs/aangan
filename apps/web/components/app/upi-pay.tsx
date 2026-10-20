import QRCode from "qrcode";
import { formatRupees, upiPayLink } from "@aangan/core";
import { buttonVariants, cn } from "@aangan/ui";
import { CopyButton } from "@/components/app/copy-button";
import type { Translate } from "@/lib/i18n";

/** Pay by UPI to the society: app link on phones, a QR code anywhere, and the UPI ID to copy. */
export async function UpiPay({ t, vpa, payee, amountPaise, note }: { t: Translate; vpa: string; payee: string; amountPaise: number; note: string }) {
  const link = upiPayLink({ vpa, payeeName: payee, amountPaise, note });
  const qr = await QRCode.toString(link, { type: "svg", margin: 1, width: 224 });
  const amount = formatRupees(amountPaise);
  return (
    <section className="space-y-4 rounded-xl border bg-card p-5">
      <h2 className="text-base font-semibold">{t("pay.payTo", { amount, payee })}</h2>
      <p className="text-sm text-muted-foreground">{t("pay.straight")}</p>
      <a href={link} className={cn(buttonVariants({ size: "lg" }), "h-auto min-h-11 w-full whitespace-normal py-2 md:hidden")}>{t("pay.upiApp")}</a>
      <div className="flex flex-col items-center gap-2">
        <div className="w-56 rounded-lg bg-white p-2" dangerouslySetInnerHTML={{ __html: qr }} role="img" aria-label={t("pay.qrLabel", { amount })} />
        <p className="text-xs text-muted-foreground">{t("pay.scan")}</p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted px-3 py-2">
        <span className="font-mono text-sm break-all">{vpa}</span>
        <CopyButton text={vpa} label={t("pay.copyUpi")} copiedLabel={t("pay.copied")} />
      </div>
      <p className="text-xs text-muted-foreground">{t("pay.noteHint", { note })}</p>
    </section>
  );
}
