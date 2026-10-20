"use client";

import { useActionState } from "react";
import { Alert, Button, Input, Label } from "@aangan/ui";
import { useI18n } from "@/components/app/i18n-provider";
import { submitUtr, type UtrState } from "./actions";

/** After paying by UPI: the 12-digit UTR goes to the treasurer. For one bill (`invoiceId`) or the whole statement (`unitId`). */
export function UtrForm({ invoiceId, unitId, defaultAmount, today }: { invoiceId?: string; unitId?: string; defaultAmount: string; today: string }) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<UtrState, FormData>(submitUtr, {});
  if (state.ok) {
    return <Alert variant="info">{t("utr.thanks")}</Alert>;
  }
  return (
    <form action={action} className="space-y-3">
      {invoiceId ? <input type="hidden" name="invoice" value={invoiceId} /> : <input type="hidden" name="unit" value={unitId} />}
      {state.error && <Alert variant="error">{t(`utr.errors.${state.error}`)}</Alert>}
      <div className="space-y-1.5">
        <Label htmlFor="utr">{t("utr.label")}</Label>
        <Input id="utr" name="utr" inputMode="numeric" autoComplete="off" required placeholder={t("utr.placeholder")} aria-describedby="utr-help" className="tracking-wider" />
        <p id="utr-help" className="text-xs text-muted-foreground">{t("utr.help")}</p>
      </div>
      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="amount">{t("utr.amount")}</Label>
          <Input id="amount" name="amount" inputMode="decimal" required defaultValue={defaultAmount} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="paid_on">{t("utr.paidOn")}</Label>
          <Input id="paid_on" name="paid_on" type="date" required defaultValue={today} max={today} />
        </div>
      </div>
      <Button type="submit" disabled={pending} className="h-auto min-h-11 w-full whitespace-normal py-2">{pending ? t("utr.sending") : t("utr.submit")}</Button>
    </form>
  );
}
