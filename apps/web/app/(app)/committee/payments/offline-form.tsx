"use client";

import { useActionState, useEffect, useRef } from "react";
import { Alert, Button, Input, Label, NativeSelect } from "@aangan/ui";
import { useI18n } from "@/components/app/i18n-provider";
import { recordOfflinePayment, type OfflineState } from "./actions";

export function OfflineForm({ units, today }: { units: { id: string; label: string }[]; today: string }) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<OfflineState, FormData>(recordOfflinePayment, {});
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="space-y-4 rounded-xl border bg-card p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
      <div>
        <h2 className="text-base font-semibold">{t("cm.payments.offlineFormTitle")}</h2>
        <p className="text-sm text-muted-foreground">{t("cm.payments.offlineFormIntro")}</p>
      </div>
      {state.message && <Alert variant="error">{state.message}</Alert>}
      {state.ok && <Alert variant="success">{state.ok}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5">
          <Label htmlFor="op-unit">{t("cm.payments.flat")}</Label>
          <NativeSelect id="op-unit" name="unit" required defaultValue="">
            <option value="" disabled>{t("cm.payments.chooseFlat")}</option>
            {units.map((u) => (
              <option key={u.id} value={u.id}>{u.label}</option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="op-method">{t("cm.payments.paidBy")}</Label>
          <NativeSelect id="op-method" name="method" defaultValue="cash">
            <option value="cash">{t("receipt.methods.cash")}</option>
            <option value="cheque">{t("receipt.methods.cheque")}</option>
            <option value="bank_transfer">{t("receipt.methods.bank_transfer")}</option>
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="op-amount">{t("cm.payments.amount")}</Label>
          <Input id="op-amount" name="amount" inputMode="decimal" required placeholder={t("cm.payments.offlineAmountHint")} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="op-date">{t("cm.payments.receivedOn")}</Label>
          <Input id="op-date" name="received_on" type="date" required defaultValue={today} max={today} />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="op-ref">{t("cm.payments.reference")}</Label>
          <Input id="op-ref" name="reference" maxLength={60} placeholder={t("cm.payments.referenceHint")} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="op-note">{t("cm.payments.note")}</Label>
          <Input id="op-note" name="note" maxLength={300} placeholder={t("cm.payments.noteHint")} />
        </div>
      </div>
      <Button type="submit" disabled={pending}>{pending ? t("cm.payments.saving") : t("cm.payments.recordPayment")}</Button>
    </form>
  );
}
