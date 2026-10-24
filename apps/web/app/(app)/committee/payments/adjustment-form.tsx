"use client";

import { useActionState, useEffect, useRef } from "react";
import { Alert, Button, Input, Label, NativeSelect } from "@aangan/ui";
import { useI18n } from "@/components/app/i18n-provider";
import { recordAdjustment, type AdjustmentState } from "./actions";

export function AdjustmentForm({ units }: { units: { id: string; label: string }[] }) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<AdjustmentState, FormData>(recordAdjustment, {});
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="space-y-4 rounded-xl border bg-card p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
      <div>
        <h2 className="text-base font-semibold">{t("cm.payments.adjFormTitle")}</h2>
        <p className="text-sm text-muted-foreground">{t("cm.payments.adjFormIntro")}</p>
      </div>
      {state.message && <Alert variant="error">{state.message}</Alert>}
      {state.ok && <Alert variant="success">{state.ok}</Alert>}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="adj-unit">{t("cm.payments.flat")}</Label>
          <NativeSelect id="adj-unit" name="unit" required defaultValue="">
            <option value="" disabled>{t("cm.payments.chooseFlat")}</option>
            {units.map((u) => (
              <option key={u.id} value={u.id}>{u.label}</option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="adj-direction">{t("cm.payments.shouldOwe")}</Label>
          <NativeSelect id="adj-direction" name="direction" required defaultValue="">
            <option value="" disabled>{t("cm.payments.choose")}</option>
            <option value="credit">{t("cm.payments.less")}</option>
            <option value="charge">{t("cm.payments.more")}</option>
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="adj-amount">{t("cm.payments.by")}</Label>
          <Input id="adj-amount" name="amount" inputMode="decimal" required placeholder={t("cm.payments.byHint")} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="adj-reason">{t("cm.payments.reason")}</Label>
        <Input id="adj-reason" name="reason" required minLength={3} maxLength={200} placeholder={t("cm.payments.adjReasonHint")} />
      </div>
      <Button type="submit" disabled={pending}>{pending ? t("cm.payments.saving") : t("cm.payments.recordCorrection")}</Button>
    </form>
  );
}
