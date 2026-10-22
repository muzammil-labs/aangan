"use client";

import { useActionState } from "react";
import { Alert, Button, Input, Label } from "@aangan/ui";
import { decideOpeningFundChange, proposeOpeningFundChange, recordOpeningFund, signOffOpeningFund, type SetupState } from "../actions";

type RecordLabels = Record<"amount" | "amountHint" | "asOf" | "save" | "saving" | "saved", string>;

/** Step 1: one member types in what the bank held at the start of a day. Nothing counts until a second member signs it off. */
export function RecordFundForm({ initial, today, labels }: { initial: { rupees: string; asOf: string } | null; today: string; labels: RecordLabels }) {
  const [state, action, pending] = useActionState<SetupState, FormData>(recordOpeningFund, {});
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-1.5">
        <Label htmlFor="amount">{labels.amount}</Label>
        <Input id="amount" name="amount" inputMode="decimal" required placeholder={labels.amountHint} defaultValue={initial?.rupees ?? ""} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="as_of">{labels.asOf}</Label>
        <Input id="as_of" name="as_of" type="date" required max={today} defaultValue={initial?.asOf ?? ""} />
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

type ChangeLabels = Record<"amount" | "amountHint" | "asOf" | "reason" | "reasonHint" | "save" | "saving" | "saved", string>;

/** After sign-off: propose the right figure with a reason. Nothing changes until a different member approves it. */
export function ProposeChangeForm({ initial, today, labels }: { initial: { rupees: string; asOf: string }; today: string; labels: ChangeLabels }) {
  const [state, action, pending] = useActionState<SetupState, FormData>(proposeOpeningFundChange, {});
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-1.5">
        <Label htmlFor="change_amount">{labels.amount}</Label>
        <Input id="change_amount" name="amount" inputMode="decimal" required placeholder={labels.amountHint} defaultValue={initial.rupees} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="change_as_of">{labels.asOf}</Label>
        <Input id="change_as_of" name="as_of" type="date" required max={today} defaultValue={initial.asOf} />
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor="change_reason">{labels.reason}</Label>
        <Input id="change_reason" name="reason" required minLength={3} maxLength={200} placeholder={labels.reasonHint} />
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

/** Approve or reject the waiting correction. The database refuses the member who proposed it. */
export function DecideChangeForm({ approve, reject, working }: { approve: string; reject: string; working: string }) {
  const [state, action, pending] = useActionState<SetupState, FormData>(decideOpeningFundChange, {});
  return (
    <form action={action} className="flex flex-col items-start gap-2">
      <div className="flex flex-wrap gap-2">
        <Button type="submit" name="decision" value="approve" disabled={pending}>{pending ? working : approve}</Button>
        <Button type="submit" name="decision" value="reject" variant="outline" disabled={pending}>{reject}</Button>
      </div>
      {state.message && <Alert variant="error" className="max-w-sm">{state.message}</Alert>}
    </form>
  );
}

/** Step 2: a different member confirms it against the bank statement. The database refuses the member who typed it in. */
export function SignOffFundForm({ label, pendingLabel }: { label: string; pendingLabel: string }) {
  const [state, action, pending] = useActionState<SetupState, FormData>(signOffOpeningFund, {});
  return (
    <form action={action} className="flex flex-col items-start gap-2">
      <Button type="submit" disabled={pending}>{pending ? pendingLabel : label}</Button>
      {state.message && <Alert variant="error" className="max-w-sm">{state.message}</Alert>}
    </form>
  );
}
