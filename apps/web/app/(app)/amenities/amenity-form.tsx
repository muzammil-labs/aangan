"use client";

import { useActionState, useEffect, useRef } from "react";
import { Alert, Button, Input, Label, NativeSelect } from "@aangan/ui";
import { createAmenity, type AmenityState } from "./actions";

export function AmenityForm() {
  const [state, action, pending] = useActionState<AmenityState, FormData>(createAmenity, {});
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="space-y-4 rounded-xl border bg-card p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
      <div>
        <h2 className="text-base font-semibold">Add an amenity</h2>
        <p className="text-sm text-muted-foreground">Clubhouse, party hall, court or terrace. Residents book one slot at a time and two flats can never hold the same slot.</p>
      </div>
      {state.message && <Alert variant="error">{state.message}</Alert>}
      {state.ok && <Alert variant="success">{state.ok}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="am-name">Name</Label>
          <Input id="am-name" name="name" required minLength={2} maxLength={80} placeholder="Clubhouse" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="am-desc">Rules or details (optional)</Label>
          <Input id="am-desc" name="description" maxLength={500} placeholder="Capacity 60. Clean up after use." />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5">
          <Label htmlFor="am-open">Opens</Label>
          <Input id="am-open" name="open_time" type="time" required defaultValue="06:00" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="am-close">Closes</Label>
          <Input id="am-close" name="close_time" type="time" required defaultValue="22:00" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="am-slot">Slot length</Label>
          <NativeSelect id="am-slot" name="slot_minutes" defaultValue="60">
            <option value="30">30 minutes</option>
            <option value="60">1 hour</option>
            <option value="90">1.5 hours</option>
            <option value="120">2 hours</option>
            <option value="180">3 hours</option>
            <option value="240">4 hours</option>
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="am-adv">Book up to (days ahead)</Label>
          <Input id="am-adv" name="advance_days" type="number" min={1} max={60} defaultValue={14} required />
        </div>
      </div>
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Add amenity"}</Button>
    </form>
  );
}
