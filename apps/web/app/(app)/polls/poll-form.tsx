"use client";

import { useActionState, useEffect, useRef } from "react";
import { Alert, Button, Input, Label, Textarea } from "@aangan/ui";
import { createPoll, type PollState } from "./actions";

export function PollForm() {
  const [state, action, pending] = useActionState<PollState, FormData>(createPoll, {});
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="space-y-4 rounded-xl border bg-card p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
      <div>
        <h2 className="text-base font-semibold">Start a poll</h2>
        <p className="text-sm text-muted-foreground">Each flat gets one vote. Votes are secret: nobody can see how a flat voted.</p>
      </div>
      {state.message && <Alert variant="error">{state.message}</Alert>}
      {state.ok && <Alert variant="success">Poll started. Everyone sees it in their inbox.</Alert>}
      <div className="space-y-1.5">
        <Label htmlFor="question">Question</Label>
        <Input id="question" name="question" required minLength={5} maxLength={200} placeholder="Repaint the clubhouse this year?" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="details">Details (optional)</Label>
        <Textarea id="details" name="details" rows={2} maxLength={1000} placeholder="Quote from the painter is ₹1.8 lakh, from the maintenance fund." />
      </div>
      <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
        <div className="space-y-1.5">
          <Label htmlFor="options">Choices (one per line, 2 to 8)</Label>
          <Textarea id="options" name="options" required rows={4} placeholder={"Yes\nNo\nNext year"} />
        </div>
        <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="days">Open for</Label>
          <select id="days" name="days" defaultValue="7" className="h-11 w-full rounded-lg border bg-card px-3 text-sm">
            <option value="1">1 day</option>
            <option value="3">3 days</option>
            <option value="7">7 days</option>
            <option value="14">14 days</option>
            <option value="30">30 days</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="quorum">Quorum</Label>
          <select id="quorum" name="quorum" defaultValue="0" className="h-11 w-full rounded-lg border bg-card px-3 text-sm">
            <option value="0">None</option>
            <option value="25">25% of flats</option>
            <option value="33">33% of flats</option>
            <option value="50">50% of flats</option>
            <option value="66">66% of flats</option>
            <option value="75">75% of flats</option>
          </select>
        </div>
        </div>
      </div>
      <Button type="submit" disabled={pending}>{pending ? "Starting…" : "Start poll"}</Button>
    </form>
  );
}
