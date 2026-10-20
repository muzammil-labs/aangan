"use client";

import { useActionState, useEffect, useRef } from "react";
import { Alert, Button, Input, Label, NativeSelect } from "@aangan/ui";
import { EXPENSE_CATEGORIES } from "@/lib/expenses";
import { recordExpense, type ExpenseState } from "./actions";

export function ExpenseForm({ today }: { today: string }) {
  const [state, action, pending] = useActionState<ExpenseState, FormData>(recordExpense, {});
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="space-y-4 rounded-xl border bg-card p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
      <div>
        <h2 className="text-base font-semibold">Record an expense</h2>
        <p className="text-sm text-muted-foreground">Residents see it on the transparency page once a second committee member approves it.</p>
      </div>
      {state.message && <Alert variant="error">{state.message}</Alert>}
      {state.ok && <Alert variant="success">{state.ok}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5">
          <Label htmlFor="category">Category</Label>
          <NativeSelect id="category" name="category" defaultValue="repairs">
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c.key} value={c.key}>{c.label}</option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="amount">Amount (₹)</Label>
          <Input id="amount" name="amount" inputMode="decimal" required placeholder="12,500" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="spent_on">Paid on</Label>
          <Input id="spent_on" name="spent_on" type="date" required defaultValue={today} max={today} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="vendor">Paid to (optional)</Label>
          <Input id="vendor" name="vendor" maxLength={120} placeholder="TSSPDCL" />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="description">What was it for?</Label>
        <Input id="description" name="description" required minLength={3} maxLength={200} placeholder="October power bill for lifts and lobby lights" />
      </div>
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Record expense"}</Button>
    </form>
  );
}
