"use client";

import { useActionState } from "react";
import { Button, Input } from "@aangan/ui";
import { addCharge, addRule, runInvoices, saveUpi, type BillingState } from "./actions";

function Status({ state }: { state: BillingState }) {
  if (state.message) return <p role="alert" className="text-sm text-destructive">{state.message}</p>;
  if (state.ok) return <p role="status" className="text-sm text-success">{state.ok}</p>;
  return null;
}

const select = "h-11 w-full rounded-lg border border-input bg-card px-3 text-sm";

export function UpiForm({ upi, payee }: { upi: string | null; payee: string | null }) {
  const [state, action, pending] = useActionState<BillingState, FormData>(saveUpi, {});
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <div className="space-y-1.5">
        <label htmlFor="upi_id" className="text-sm font-medium">Society&apos;s business UPI ID</label>
        <Input id="upi_id" name="upi_id" defaultValue={upi ?? ""} required placeholder="lakeview@okaxis" className="h-11" />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="upi_payee_name" className="text-sm font-medium">Name shown when paying</label>
        <Input id="upi_payee_name" name="upi_payee_name" defaultValue={payee ?? ""} placeholder="Lakeview Residents Welfare Assn" className="h-11" />
      </div>
      <Button type="submit" disabled={pending} className="h-11 text-sm">Save</Button>
      <div className="sm:col-span-3"><Status state={state} /></div>
    </form>
  );
}

export function RuleForm() {
  const [state, action, pending] = useActionState<BillingState, FormData>(addRule, {});
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-4 sm:items-end">
      <div className="space-y-1.5 sm:col-span-2">
        <label htmlFor="rule-name" className="text-sm font-medium">Charge</label>
        <Input id="rule-name" name="name" required placeholder="Maintenance" className="h-11" />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="method" className="text-sm font-medium">Charged</label>
        <select id="method" name="method" className={select}>
          <option value="per_sqft">Per sq ft</option>
          <option value="flat">Same for every flat</option>
        </select>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="amount" className="text-sm font-medium">Amount (₹)</label>
        <Input id="amount" name="amount" inputMode="decimal" required placeholder="3.00 or 2500" className="h-11" />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="due_day" className="text-sm font-medium">Due on day</label>
        <Input id="due_day" name="due_day" type="number" min={1} max={28} defaultValue={10} className="h-11" />
      </div>
      <Button type="submit" disabled={pending} className="h-11 text-sm sm:col-span-1">Add rule</Button>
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
        <label htmlFor="month" className="text-sm font-medium">Month</label>
        <Input id="month" name="month" type="month" required defaultValue={thisMonth} className="h-11" />
      </div>
      <Button type="submit" disabled={pending} className="h-11 text-sm">{pending ? "Issuing…" : "Issue invoices"}</Button>
      <div className="w-full"><Status state={state} /></div>
    </form>
  );
}

export function ChargeForm({ units }: { units: { id: string; label: string }[] }) {
  const [state, action, pending] = useActionState<BillingState, FormData>(addCharge, {});
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-4 sm:items-end">
      <div className="space-y-1.5">
        <label htmlFor="charge-unit" className="text-sm font-medium">Flat</label>
        <select id="charge-unit" name="unit" required className={select}>
          {units.map((u) => (<option key={u.id} value={u.id}>{u.label}</option>))}
        </select>
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <label htmlFor="description" className="text-sm font-medium">For</label>
        <Input id="description" name="description" required minLength={2} maxLength={200} placeholder="Painting contribution" className="h-11" />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="charge-amount" className="text-sm font-medium">Amount (₹)</label>
        <Input id="charge-amount" name="amount" inputMode="decimal" required className="h-11" />
      </div>
      <Button type="submit" disabled={pending} className="h-11 text-sm">Add charge</Button>
      <div className="sm:col-span-4"><Status state={state} /></div>
    </form>
  );
}
