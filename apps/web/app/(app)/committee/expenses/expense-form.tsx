"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Camera, LoaderCircle, Sparkles } from "lucide-react";
import { Alert, Button, Input, Label, NativeSelect } from "@aangan/ui";
import { useI18n } from "@/components/app/i18n-provider";
import { compressPhoto } from "@/lib/compress-photo";
import { EXPENSE_CATEGORIES, expenseLabelT } from "@/lib/expenses";
import { readBill, recordExpense, type ExpenseState } from "./actions";

type BillRead = { state: "idle" | "reading" | "failed" | "not_bill" } | { state: "done"; vendor: string };

export function ExpenseForm({ today, aiEnabled }: { today: string; aiEnabled: boolean }) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<ExpenseState, FormData>(recordExpense, {});
  const formRef = useRef<HTMLFormElement>(null);
  const [bill, setBill] = useState<BillRead>({ state: "idle" });

  // Reads a bill photo and fills the form; the treasurer checks everything before recording it.
  async function onBill(file: File | undefined) {
    if (!file) return;
    setBill({ state: "reading" });
    try {
      const data = new FormData();
      data.set("photo", await compressPhoto(file, 1800));
      const r = await readBill(data);
      if (!r.ok) return setBill({ state: "failed" });
      if (!r.isBill) return setBill({ state: "not_bill" });
      const f = formRef.current!;
      const set = (name: string, value: string) => {
        const el = f.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | null;
        if (el && value) el.value = value;
      };
      set("amount", r.amount);
      set("spent_on", r.date);
      set("vendor", r.vendor.slice(0, 120));
      set("description", r.description);
      set("category", r.category);
      setBill({ state: "done", vendor: r.vendor });
    } catch {
      setBill({ state: "failed" });
    }
  }
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="space-y-4 rounded-xl border bg-card p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
      <div>
        <h2 className="text-base font-semibold">{t("cm.expenses.formTitle")}</h2>
        <p className="text-sm text-muted-foreground">{t("cm.expenses.formIntro")}</p>
      </div>
      {aiEnabled && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-brand/40 bg-brand-soft/40 p-3">
          <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg bg-card px-3 text-sm font-medium text-brand shadow-sm ring-1 ring-border hover:bg-brand-soft">
            <Camera className="size-4" aria-hidden="true" /> {t("cm.expenses.snapBill")}
            <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => onBill(e.target.files?.[0])} />
          </label>
          <p className="min-w-0 flex-1 text-sm text-muted-foreground" aria-live="polite">
            {bill.state === "idle" && t("cm.expenses.billIdle")}
            {bill.state === "reading" && (
              <span className="inline-flex items-center gap-2"><LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> {t("cm.expenses.billReading")}</span>
            )}
            {bill.state === "done" && (
              <span className="inline-flex items-center gap-2 text-brand-strong">
                <Sparkles className="size-4" aria-hidden="true" />
                {bill.vendor ? t("cm.expenses.billDoneVendor", { vendor: bill.vendor.slice(0, 40) }) : t("cm.expenses.billDone")}
              </span>
            )}
            {bill.state === "not_bill" && t("cm.expenses.billNot")}
            {bill.state === "failed" && t("cm.expenses.billFailed")}
          </p>
        </div>
      )}
      {state.message && <Alert variant="error">{state.message}</Alert>}
      {state.ok && <Alert variant="success">{state.ok}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5">
          <Label htmlFor="category">{t("cm.expenses.category")}</Label>
          <NativeSelect id="category" name="category" defaultValue="repairs">
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c.key} value={c.key}>{expenseLabelT(t, c.key)}</option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="amount">{t("cm.expenses.amount")}</Label>
          <Input id="amount" name="amount" inputMode="decimal" required placeholder={t("cm.expenses.amountHint")} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="spent_on">{t("cm.expenses.paidOn")}</Label>
          <Input id="spent_on" name="spent_on" type="date" required defaultValue={today} max={today} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="vendor">{t("cm.expenses.paidTo")}</Label>
          <Input id="vendor" name="vendor" maxLength={120} placeholder={t("cm.expenses.paidToHint")} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="description">{t("cm.expenses.purpose")}</Label>
        <Input id="description" name="description" required minLength={3} maxLength={200} placeholder={t("cm.expenses.purposeHint")} />
      </div>
      <Button type="submit" disabled={pending}>{pending ? t("cm.expenses.saving") : t("cm.expenses.record")}</Button>
    </form>
  );
}
