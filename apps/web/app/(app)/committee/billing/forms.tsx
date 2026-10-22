"use client";

import { useActionState } from "react";
import { Alert, Button, Input, Label, NativeSelect } from "@aangan/ui";
import { useI18n } from "@/components/app/i18n-provider";
import { addCharge, addRule, runInvoices, saveUpi, type BillingState } from "./actions";

function Status({ state }: { state: BillingState }) {
  if (state.message) return <Alert variant="error">{state.message}</Alert>;
  if (state.ok) return <Alert variant="success">{state.ok}</Alert>;
  return null;
}

export function UpiForm({ upi, payee }: { upi: string | null; payee: string | null }) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<BillingState, FormData>(saveUpi, {});
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <div className="space-y-1.5">
        <Label htmlFor="upi_id">{t("cm.billing.upiLabel")}</Label>
        <Input id="upi_id" name="upi_id" defaultValue={upi ?? ""} required placeholder={t("cm.billing.upiHint")} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="upi_payee_name">{t("cm.billing.payeeLabel")}</Label>
        <Input id="upi_payee_name" name="upi_payee_name" defaultValue={payee ?? ""} placeholder={t("cm.billing.payeeHint")} />
      </div>
      <Button type="submit" disabled={pending}>{t("cm.billing.save")}</Button>
      <div className="sm:col-span-3"><Status state={state} /></div>
    </form>
  );
}

export function RuleForm() {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<BillingState, FormData>(addRule, {});
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-4 sm:items-end">
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor="rule-name">{t("cm.billing.ruleName")}</Label>
        <Input id="rule-name" name="name" required placeholder={t("cm.billing.ruleNameHint")} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="method">{t("cm.billing.charged")}</Label>
        <NativeSelect id="method" name="method">
          <option value="per_sqft">{t("cm.billing.perSqftOption")}</option>
          <option value="flat">{t("cm.billing.flatOption")}</option>
        </NativeSelect>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="amount">{t("cm.billing.amount")}</Label>
        <Input id="amount" name="amount" inputMode="decimal" required placeholder={t("cm.billing.ruleAmountHint")} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="due_day">{t("cm.billing.dueDayLabel")}</Label>
        <Input id="due_day" name="due_day" type="number" min={1} max={28} defaultValue={10} />
      </div>
      <Button type="submit" disabled={pending} className="sm:col-span-1">{t("cm.billing.addRule")}</Button>
      <div className="sm:col-span-4"><Status state={state} /></div>
    </form>
  );
}

export function RunForm() {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<BillingState, FormData>(runInvoices, {});
  const thisMonth = new Date().toISOString().slice(0, 7);
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <div className="space-y-1.5">
        <Label htmlFor="month">{t("cm.billing.month")}</Label>
        <Input id="month" name="month" type="month" required defaultValue={thisMonth} />
      </div>
      <Button type="submit" disabled={pending}>{pending ? t("cm.billing.issuing") : t("cm.billing.issue")}</Button>
      <div className="w-full"><Status state={state} /></div>
    </form>
  );
}

export function ChargeForm({ units }: { units: { id: string; label: string }[] }) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<BillingState, FormData>(addCharge, {});
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-4 sm:items-end">
      <div className="space-y-1.5">
        <Label htmlFor="charge-unit">{t("cm.billing.flat")}</Label>
        <NativeSelect id="charge-unit" name="unit" required>
          {units.map((u) => (<option key={u.id} value={u.id}>{u.label}</option>))}
        </NativeSelect>
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor="description">{t("cm.billing.forLabel")}</Label>
        <Input id="description" name="description" required minLength={2} maxLength={200} placeholder={t("cm.billing.forHint")} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="charge-amount">{t("cm.billing.amount")}</Label>
        <Input id="charge-amount" name="amount" inputMode="decimal" required />
      </div>
      <Button type="submit" disabled={pending}>{t("cm.billing.addCharge")}</Button>
      <div className="sm:col-span-4"><Status state={state} /></div>
    </form>
  );
}
