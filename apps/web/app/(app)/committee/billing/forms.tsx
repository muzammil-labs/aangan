"use client";

import { useActionState } from "react";
import { Alert, Button, Input, Label, NativeSelect } from "@aangan/ui";
import { addCharge, addRule, runInvoices, saveUpi, type BillingState } from "./actions";

function Status({ state }: { state: BillingState }) {
  if (state.message) return <Alert variant="error">{state.message}</Alert>;
  if (state.ok) return <Alert variant="success">{state.ok}</Alert>;
  return null;
}

export function UpiForm({ upi, payee }: { upi: string | null; payee: string | null }) {
  const [state, action, pending] = useActionState<BillingState, FormData>(saveUpi, {});
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <div className="space-y-1.5">
        <Label htmlFor="upi_id">Society&apos;s business UPI ID</Label>
        <Input id="upi_id" name="upi_id" defaultValue={upi ?? ""} required placeholder="lakeview@okaxis" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="upi_payee_name">Name shown when paying</Label>
        <Input id="upi_payee_name" name="upi_payee_name" defaultValue={payee ?? ""} placeholder="Lakeview Residents Welfare Assn" />
      </div>
      <Button type="submit" disabled={pending}>Save</Button>
      <div className="sm:col-span-3"><Status state={state} /></div>
    </form>
  );
}

export function RuleForm() {
  const [state, action, pending] = useActionState<BillingState, FormData>(addRule, {});
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-4 sm:items-end">
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor="rule-name">Charge</Label>
        <Input id="rule-name" name="name" required placeholder="Maintenance" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="method">Charged</Label>
        <NativeSelect id="method" name="method">
          <option value="per_sqft">Per sq ft</option>
          <option value="flat">Same for every flat</option>
        </NativeSelect>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="amount">Amount (₹)</Label>
        <Input id="amount" name="amount" inputMode="decimal" required placeholder="3.00 or 2500" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="due_day">Due on day</Label>
        <Input id="due_day" name="due_day" type="number" min={1} max={28} defaultValue={10} />
      </div>
      <Button type="submit" disabled={pending} className="sm:col-span-1">Add rule</Button>
      <div className="sm:col-span-4"><Status state={state} /></div>
    </form>
  );
}

export function RunForm() {
  const [state, action, pending] = useActionState<BillingState, FormData>(runInvoices, {});
  const thisMonth = new Date().toISOString().slice(0, 7);
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <div className="space-y-1.5">
        <Label htmlFor="month">Month</Label>
        <Input id="month" name="month" type="month" required defaultValue={thisMonth} />
      </div>
      <Button type="submit" disabled={pending}>{pending ? "Issuing…" : "Issue invoices"}</Button>
      <div className="w-full"><Status state={state} /></div>
    </form>
  );
}

export function ChargeForm({ units }: { units: { id: string; label: string }[] }) {
  const [state, action, pending] = useActionState<BillingState, FormData>(addCharge, {});
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-4 sm:items-end">
      <div className="space-y-1.5">
        <Label htmlFor="charge-unit">Flat</Label>
        <NativeSelect id="charge-unit" name="unit" required>
          {units.map((u) => (<option key={u.id} value={u.id}>{u.label}</option>))}
        </NativeSelect>
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor="description">For</Label>
        <Input id="description" name="description" required minLength={2} maxLength={200} placeholder="Painting contribution" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="charge-amount">Amount (₹)</Label>
        <Input id="charge-amount" name="amount" inputMode="decimal" required />
      </div>
      <Button type="submit" disabled={pending}>Add charge</Button>
      <div className="sm:col-span-4"><Status state={state} /></div>
    </form>
  );
}
