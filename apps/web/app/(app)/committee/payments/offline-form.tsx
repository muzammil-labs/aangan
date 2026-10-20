"use client";

import { useActionState, useEffect, useRef } from "react";
import { Alert, Button, Input, Label, NativeSelect } from "@aangan/ui";
import { recordOfflinePayment, type OfflineState } from "./actions";

export function OfflineForm({ units, today }: { units: { id: string; label: string }[]; today: string }) {
  const [state, action, pending] = useActionState<OfflineState, FormData>(recordOfflinePayment, {});
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="space-y-4 rounded-xl border bg-card p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
      <div>
        <h2 className="text-base font-semibold">Record a cash, cheque or bank transfer</h2>
        <p className="text-sm text-muted-foreground">For money that didn&apos;t come through UPI. A second committee member confirms it before it counts and a receipt is issued.</p>
      </div>
      {state.message && <Alert variant="error">{state.message}</Alert>}
      {state.ok && <Alert variant="success">{state.ok}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5">
          <Label htmlFor="op-unit">Flat</Label>
          <NativeSelect id="op-unit" name="unit" required defaultValue="">
            <option value="" disabled>Choose a flat</option>
            {units.map((u) => (
              <option key={u.id} value={u.id}>{u.label}</option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="op-method">Paid by</Label>
          <NativeSelect id="op-method" name="method" defaultValue="cash">
            <option value="cash">Cash</option>
            <option value="cheque">Cheque</option>
            <option value="bank_transfer">Bank transfer</option>
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="op-amount">Amount (₹)</Label>
          <Input id="op-amount" name="amount" inputMode="decimal" required placeholder="4,125" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="op-date">Received on</Label>
          <Input id="op-date" name="received_on" type="date" required defaultValue={today} max={today} />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="op-ref">Cheque number or transfer reference</Label>
          <Input id="op-ref" name="reference" maxLength={60} placeholder="Required for cheques" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="op-note">Note (optional)</Label>
          <Input id="op-note" name="note" maxLength={300} placeholder="Paid at the clubhouse desk" />
        </div>
      </div>
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Record payment"}</Button>
    </form>
  );
}
