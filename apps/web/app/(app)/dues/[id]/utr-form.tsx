"use client";

import { useActionState } from "react";
import { Button, Input } from "@aangan/ui";
import { submitUtr, type UtrState } from "./actions";

export function UtrForm({ invoiceId, defaultAmount }: { invoiceId: string; defaultAmount: string }) {
  const [state, action, pending] = useActionState<UtrState, FormData>(submitUtr, {});
  const today = new Date().toISOString().slice(0, 10);
  if (state.ok) {
    return <p role="status" className="rounded-lg bg-brand-soft p-4 text-sm text-brand-strong">Thanks. Your treasurer will confirm the payment, and you&apos;ll get a receipt.</p>;
  }
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="invoice" value={invoiceId} />
      {state.message && <p role="alert" className="text-sm text-destructive">{state.message}</p>}
      <div className="space-y-1.5">
        <label htmlFor="utr" className="text-sm font-medium">UTR / UPI reference number</label>
        <Input id="utr" name="utr" inputMode="numeric" autoComplete="off" required placeholder="12 digits, e.g. 4321 1234 5678" className="h-11 tracking-wider" />
        <p className="text-xs text-muted-foreground">In your UPI app, open the payment and look for “UTR”, “UPI Ref No.” or “Transaction ID” (12 digits).</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label htmlFor="amount" className="text-sm font-medium">Amount paid (₹)</label>
          <Input id="amount" name="amount" inputMode="decimal" required defaultValue={defaultAmount} className="h-11" />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="paid_on" className="text-sm font-medium">Paid on</label>
          <Input id="paid_on" name="paid_on" type="date" required defaultValue={today} max={today} className="h-11" />
        </div>
      </div>
      <Button type="submit" disabled={pending} className="h-11 w-full text-sm">{pending ? "Sending…" : "I've paid — send to treasurer"}</Button>
    </form>
  );
}
