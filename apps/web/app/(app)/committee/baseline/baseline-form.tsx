"use client";

import { useActionState } from "react";
import { Alert, Button, Input, Label } from "@aangan/ui";
import { recordBaseline, type SetupState } from "../actions";

export type Baseline = {
  period_start: string;
  period_end: string;
  invoices_raised: number;
  paid_by_due_date: number;
  complaints_raised: number | null;
  median_days_to_fix: number | string | null;
  source: string;
};

type Labels = Record<
  "periodStart" | "periodEnd" | "invoices" | "paid" | "complaints" | "medianDays" | "source" | "sourceHint" | "save" | "saving" | "saved",
  string
>;

/** The society's starting point: a few numbers from before Aangan, so day-30 results have something to compare with. */
export function BaselineForm({ initial, defaults, labels }: { initial: Baseline | null; defaults: { start: string; end: string }; labels: Labels }) {
  const [state, action, pending] = useActionState<SetupState, FormData>(recordBaseline, {});
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-1.5">
        <Label htmlFor="period_start">{labels.periodStart}</Label>
        <Input id="period_start" name="period_start" type="date" required defaultValue={initial?.period_start ?? defaults.start} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="period_end">{labels.periodEnd}</Label>
        <Input id="period_end" name="period_end" type="date" required defaultValue={initial?.period_end ?? defaults.end} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="invoices">{labels.invoices}</Label>
        <Input id="invoices" name="invoices" inputMode="numeric" pattern="[0-9]*" required defaultValue={initial?.invoices_raised ?? ""} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="paid">{labels.paid}</Label>
        <Input id="paid" name="paid" inputMode="numeric" pattern="[0-9]*" required defaultValue={initial?.paid_by_due_date ?? ""} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="complaints">{labels.complaints}</Label>
        <Input id="complaints" name="complaints" inputMode="numeric" pattern="[0-9]*" defaultValue={initial?.complaints_raised ?? ""} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="median_days">{labels.medianDays}</Label>
        <Input id="median_days" name="median_days" inputMode="decimal" defaultValue={initial?.median_days_to_fix ?? ""} />
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor="source">{labels.source}</Label>
        <Input id="source" name="source" required minLength={3} maxLength={300} placeholder={labels.sourceHint} defaultValue={initial?.source ?? ""} />
      </div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <Button type="submit" disabled={pending}>{pending ? labels.saving : labels.save}</Button>
      </div>
      <div className="sm:col-span-2" aria-live="polite">
        {state.message && <Alert variant="error">{state.message}</Alert>}
        {state.ok && <Alert variant="success">{labels.saved}</Alert>}
      </div>
    </form>
  );
}
