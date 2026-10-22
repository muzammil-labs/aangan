"use client";

import { useActionState, useEffect, useRef } from "react";
import { Alert, Button, Input, Label, NativeSelect } from "@aangan/ui";
import { recordAdjustment, type AdjustmentState } from "./actions";

export function AdjustmentForm({ units }: { units: { id: string; label: string }[] }) {
  const [state, action, pending] = useActionState<AdjustmentState, FormData>(recordAdjustment, {});
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="space-y-4 rounded-xl border bg-card p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
      <div>
        <h2 className="text-base font-semibold">Correct a flat&apos;s balance</h2>
        <p className="text-sm text-muted-foreground">
          For a wrong opening balance or a missed charge. Nothing is edited: the correction is added as a new entry with
          your reason, once another committee member approves it. The flat&apos;s residents are told, with the reason.
        </p>
      </div>
      {state.message && <Alert variant="error">{state.message}</Alert>}
      {state.ok && <Alert variant="success">{state.ok}</Alert>}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="adj-unit">Flat</Label>
          <NativeSelect id="adj-unit" name="unit" required defaultValue="">
            <option value="" disabled>Choose a flat</option>
            {units.map((u) => (
              <option key={u.id} value={u.id}>{u.label}</option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="adj-direction">The flat should owe</Label>
          <NativeSelect id="adj-direction" name="direction" required defaultValue="">
            <option value="" disabled>Choose</option>
            <option value="credit">Less (take it off)</option>
            <option value="charge">More (add it)</option>
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="adj-amount">By (₹)</Label>
          <Input id="adj-amount" name="amount" inputMode="decimal" required placeholder="1,500" />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="adj-reason">Reason (the residents see this)</Label>
        <Input id="adj-reason" name="reason" required minLength={3} maxLength={200} placeholder="Opening balance was entered as ₹4,500; the register says ₹3,000" />
      </div>
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Record correction"}</Button>
    </form>
  );
}
