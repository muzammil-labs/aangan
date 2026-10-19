"use client";

import { useActionState } from "react";
import { Alert, Button, Input, Label } from "@aangan/ui";
import { submitUtr, type UtrState } from "./actions";

export function UtrForm({ invoiceId, defaultAmount }: { invoiceId: string; defaultAmount: string }) {
  const [state, action, pending] = useActionState<UtrState, FormData>(submitUtr, {});
  const today = new Date().toISOString().slice(0, 10);
  if (state.ok) {
    return <Alert variant="info">Thanks. Your treasurer will confirm the payment, and you&apos;ll get a receipt.</Alert>;
  }
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="invoice" value={invoiceId} />
      {state.message && <Alert variant="error">{state.message}</Alert>}
      <div className="space-y-1.5">
        <Label htmlFor="utr">UTR / UPI reference number</Label>
        <Input id="utr" name="utr" inputMode="numeric" autoComplete="off" required placeholder="12 digits, e.g. 4321 1234 5678" className="tracking-wider" />
        <p className="text-xs text-muted-foreground">In your UPI app, open the payment and look for “UTR”, “UPI Ref No.” or “Transaction ID” (12 digits).</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="amount">Amount paid (₹)</Label>
          <Input id="amount" name="amount" inputMode="decimal" required defaultValue={defaultAmount} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="paid_on">Paid on</Label>
          <Input id="paid_on" name="paid_on" type="date" required defaultValue={today} max={today} />
        </div>
      </div>
      <Button type="submit" disabled={pending} className="w-full">{pending ? "Sending…" : "I've paid — send to treasurer"}</Button>
    </form>
  );
}
